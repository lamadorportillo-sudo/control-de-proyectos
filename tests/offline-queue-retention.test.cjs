const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

test('reconnection preserves pending records and last confirmed sync time without server acknowledgement', () => {
  const pending = [{ id: 'qa-visit', type: 'VISIT', payload: { id: 'qa-visit', photos: ['qa-photo'] }, timestamp: '2026-12-06T00:00:00Z' }];
  const values = new Map([
    ['cc_municipal_sync_queue', JSON.stringify(pending)],
    ['cc_municipal_supabase_config', JSON.stringify({ connected: true, lastSyncTimestamp: 'last-confirmed' })],
    ['unrelated-device-data', 'keep']
  ]);
  const listeners = {};
  const context = {
    exports: {}, console: { log() {}, warn() {} }, navigator: { onLine: false },
    window: { addEventListener(name, callback) { listeners[name] = callback; } },
    localStorage: { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) },
    require: () => new Proxy({}, { get: () => [] })
  };
  const source = fs.readFileSync('frontend-v2/src/services/storageService.ts', 'utf8');
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, context);
  listeners.online();
  assert.deepEqual(JSON.parse(values.get('cc_municipal_sync_queue')), pending);
  assert.equal(context.exports.appStore.getNetworkStatus().pendingCount, 1);
  assert.equal(context.exports.appStore.getNetworkStatus().syncStatusLabel, 'PENDIENTE_SYNC');
  assert.equal(JSON.parse(values.get('cc_municipal_supabase_config')).lastSyncTimestamp, 'last-confirmed');
  assert.equal(values.get('unrelated-device-data'), 'keep');
});
