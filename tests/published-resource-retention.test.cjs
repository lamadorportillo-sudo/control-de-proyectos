const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { publishV2Assets } = require('../scripts/publish-v2-assets.cjs');

test('publishing V2 preserves documents, cost data and assets needed by existing sessions', () => {
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'qa-publish-'));
  try {
    for (const [relative, content] of [
      ['assets/formats/official.doc', 'original-template'],
      ['assets/cost-knowledge/fichas-000.json', '[{"id":"QA-reference"}]'],
      ['assets/industrial/projects.jpg', 'original-image'],
      ['assets/index-old.js', 'old-session'],
      ['frontend-v2/dist/assets/index-new.js', 'new-build'],
      ['frontend-v2/dist/assets/index-new.css', 'new-style']
    ]) {
      const file = path.join(root, relative); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, content);
    }
    publishV2Assets(root);
    assert.equal(fs.readFileSync(path.join(root, 'assets/formats/official.doc'), 'utf8'), 'original-template');
    assert.equal(fs.readFileSync(path.join(root, 'assets/cost-knowledge/fichas-000.json'), 'utf8'), '[{"id":"QA-reference"}]');
    assert.equal(fs.readFileSync(path.join(root, 'assets/industrial/projects.jpg'), 'utf8'), 'original-image');
    assert.equal(fs.readFileSync(path.join(root, 'assets/index-old.js'), 'utf8'), 'old-session');
    assert.equal(fs.readFileSync(path.join(root, 'assets/index-new.js'), 'utf8'), 'new-build');
    assert.equal(fs.readFileSync(path.join(root, 'assets/index-new.css'), 'utf8'), 'new-style');
    publishV2Assets(root);
    assert.equal(fs.readFileSync(path.join(root, 'assets/formats/official.doc'), 'utf8'), 'original-template');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test('missing build fails before changing any published resource', () => {
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'qa-publish-'));
  try {
    fs.mkdirSync(path.join(root, 'assets')); fs.writeFileSync(path.join(root, 'assets/keep.txt'), 'original');
    assert.throws(() => publishV2Assets(root), /Faltan los recursos/);
    assert.equal(fs.readFileSync(path.join(root, 'assets/keep.txt'), 'utf8'), 'original');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
