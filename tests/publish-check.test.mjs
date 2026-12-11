import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkVersion } from '../scripts/publish-check.mjs';
const pkg = { name: 'dsh-mermaid-preview', version: '0.1.2' };

test('only a registry 404 permits a new publish', async () => {
  assert.equal(await checkVersion(pkg, async () => ({ status: 404 })), true);
  assert.equal(await checkVersion(pkg, async () => ({ status: 200, json: async () => pkg })), false);
  for (const status of [401, 403, 429, 500]) {
    await assert.rejects(checkVersion(pkg, async () => ({ status })), new RegExp(`HTTP ${status}`));
  }
});

test('registry transport failures and unexpected metadata fail closed', async () => {
  await assert.rejects(checkVersion(pkg, async () => { throw new Error('offline'); }), /offline/);
  await assert.rejects(checkVersion(pkg, async () => ({ status: 200, json: async () => ({ name: pkg.name, version: '9.9.9' }) })), /unexpected package metadata/);
});
