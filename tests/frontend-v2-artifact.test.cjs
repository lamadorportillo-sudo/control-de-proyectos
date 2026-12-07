const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
test('the active V2 artifact has one module entry and every local resource exists', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const modules = [...html.matchAll(/<script\b[^>]*type="module"[^>]*src="([^"]+)"/g)];
  assert.equal(modules.length, 1);
  assert.match(modules[0][1], /^\.\/assets\//);
  assert.doesNotMatch(html, /type="application\/x-cc-auth"/);
  for (const [, resource] of html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)) assert.ok(fs.existsSync(path.resolve(resource)), resource);
  assert.match(fs.readFileSync('legacy.html','utf8'), /data-cc-auth-plan/);
});
