import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import mermaid from 'mermaid';
import DOMPurify from 'dompurify';
const requiresBrowser = typeof DOMPurify.sanitize !== 'function' ? 'Mermaid label parsing requires a browser DOM; no DOM emulation is used.' : false;
import { clampZoom, pngSize } from '../src/export.js';

// Execute Mermaid's real parser without manufacturing a browser/DOM.
mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', htmlLabels: false });

test('the generic Mermaid Live fixture round-trips to the architecture diagram', async () => {
  const pako = await readFile(new URL('./fixtures/reference.pako', import.meta.url), 'utf8');
  const state = JSON.parse(inflateSync(Buffer.from(pako.trim(), 'base64url')).toString());
  assert.equal(state.code, await readFile(new URL('./fixtures/reference.mmd', import.meta.url), 'utf8'));
  assert.equal(mermaid.detectType(state.code), 'flowchart-v2');
  assert.ok(state.code.includes('Example Server'));
});

test('the supplied diagram parses with browser label sanitization', { skip: requiresBrowser }, async () => {
  const source = await readFile(new URL('./fixtures/reference.mmd', import.meta.url), 'utf8');
  assert.equal((await mermaid.parse(source)).diagramType, 'flowchart-v2');
});

for (const [name, source, type] of [
  ['flowchart', 'flowchart LR\n  A[Input] --> B[Render]', 'flowchart-v2'],
  ['sequence', 'sequenceDiagram\n  Alice->>Bob: Hello\n  Bob-->>Alice: Hi', 'sequence'],
  ['class', 'classDiagram\n  Animal <|-- Duck', 'class'],
  ['state', 'stateDiagram-v2\n  [*] --> Ready\n  Ready --> Done', 'stateDiagram'],
  ['gantt', 'gantt\n  dateFormat YYYY-MM-DD\n  section Work\n  Build :2026-12-10, 2d', 'gantt'],
]) {
  test(`official Mermaid parser accepts ${name}`, { skip: ['flowchart', 'class', 'state'].includes(name) && requiresBrowser }, async () => {
    const parsed = await mermaid.parse(source);
    assert.equal(parsed.diagramType, type);
  });
}

test('invalid diagrams fail explicitly', async () => {
  await assert.rejects(mermaid.parse('not-a-mermaid-diagram'));
});

test('PNG export bounds huge diagrams without changing aspect ratio materially', () => {
  for (const [w, h] of [[800, 400], [100000, 500], [4000, 4000], [1, 100000]]) {
    const size = pngSize(w, h);
    assert.ok(size.width <= 8192 && size.height <= 8192);
    assert.ok(size.width * size.height <= 16_000_000);
    assert.ok(size.width >= 1 && size.height >= 1);
  }
  assert.deepEqual(pngSize(800, 400), { width: 1600, height: 800 });
  assert.throws(() => pngSize(0, 100));
  assert.throws(() => pngSize(Infinity, 100));
});

test('zoom is bounded', () => {
  assert.equal(clampZoom(0.01), 0.25);
  assert.equal(clampZoom(99), 8);
  assert.equal(clampZoom(1.25), 1.25);
});
