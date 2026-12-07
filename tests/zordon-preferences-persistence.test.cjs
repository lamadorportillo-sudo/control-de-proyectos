const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function load(seed = {}) {
  const values = new Map(Object.entries(seed));
  const events = [];
  const context = {
    exports: {},
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
    Event: class { constructor(type) { this.type = type; } },
    window: {
      localStorage: { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) },
      dispatchEvent: event => events.push(event)
    }
  };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('frontend-v2/src/services/zordonPreferences.ts', 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, context);
  return { api: context.exports, values, events };
}
test('explicit preferences persist and notify listeners while preserving the saved position', () => {
  const { api, events } = load();
  api.saveZordonPosition({ left: 100, top: 200 });
  api.saveZordonPreferences({ ...api.readZordonPreferences(), autonomousMovement: true, deskMode: true, avoidControls: true });
  for (const key of ['autonomousMovement','deskMode','avoidControls']) assert.equal(api.readZordonPreferences()[key], true);
  assert.equal(api.readZordonPosition().left, 100);
  assert.equal(api.readZordonPosition().top, 200);
  assert.equal(events.at(-1).detail.autonomousMovement, true);
  api.saveZordonPreferences({ ...api.readZordonPreferences(), autonomousMovement: false });
  assert.equal(api.readZordonPreferences().autonomousMovement, false);
});
test('fresh or malformed preferences keep manual mode and reject truthy non-booleans', () => {
  const { api } = load();
  const prefs = api.normalizeZordonPreferences({ autonomousMovement: 'true', deskMode: 1, avoidControls: {} });
  assert.equal(prefs.autonomousMovement, false);
  assert.equal(prefs.deskMode, false);
  assert.equal(prefs.avoidControls, false);
});
test('legacy migration keeps position and unrelated data while retaining the safe manual default', () => {
  const { api, values } = load({
    'halu.zordon.v2': JSON.stringify({ version: 2, preferences: { autonomousMovement: true, figureSize: 'amplio' }, position: { left: 50, top: 80 } }),
    'cc_municipal_sync_queue': '[{"id":"qa-pending"}]'
  });
  assert.equal(api.readZordonPreferences().autonomousMovement, false);
  assert.equal(api.readZordonPreferences().figureSize, 'amplio');
  assert.equal(api.readZordonPosition().left, 50);
  assert.equal(values.get('cc_municipal_sync_queue'), '[{"id":"qa-pending"}]');
});
