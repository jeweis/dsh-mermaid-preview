import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
const base = new URL('../', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('package.json', base), 'utf8'));

test('bundle resources and bilingual UI dictionaries are complete', async () => {
  for (const file of ['index.js', 'dist/client.js', 'cordis.patch.yml', 'icon.svg', 'THIRD_PARTY_LICENSES.txt']) await access(new URL(file, base));
  const en = JSON.parse(await readFile(new URL('locale/en.json', base), 'utf8'));
  const zh = JSON.parse(await readFile(new URL('locale/zh.json', base), 'utf8'));
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort());
  for (const locale of [en, zh]) {
    assert.ok(locale.meta.title && locale.meta.description);
    for (const [key, value] of Object.entries(locale)) if (key !== 'meta') assert.equal(typeof value, 'string');
  }
  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml');
  assert.equal(manifest.exports['./client'], './dist/client.js');
});

test('client artifact uses the DSH lazy module wrapper and only React is external', async () => {
  const source = await readFile(new URL('dist/client.js', base), 'utf8');
  assert.ok(source.startsWith(`window.__ModuleLoader__.load({id:${JSON.stringify(manifest.name)}`));
  const requires = [...source.matchAll(/(?<![.\w$])require\(["']([^"']+)["']\)/g)].map(m => m[1]);
  assert.ok(requires.length >= 1);
  assert.deepEqual([...new Set(requires)], ['react']);
  assert.ok(!source.includes('https://cdn.jsdelivr.net/'));
});

test('plugin only registers the Mermaid fence and uses host theme tokens', async () => {
  const source = await readFile(new URL('src/client.jsx', base), 'utf8');
  assert.ok(source.includes("key: 'mermaid'"));
  assert.ok(!source.includes("from '@deepseek-ai/dsh-client"));
  const style = await readFile(new URL('src/style.css', base), 'utf8');
  assert.ok(!/#[\da-f]{3,8}\b|rgba?\(/i.test(style));
  assert.ok(style.includes('--dsw-alias-bg-layer-1'));
});
