import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';
import { rendererDocument } from '../src/frame-renderer.js';

test('rendering bootstrap cannot terminate its HTML script element', () => {
  const document = rendererDocument('const end = "</ScRiPt><script>";', 'test-token');
  const scripts = document.match(/<script>/g);
  const closes = document.match(/<\/script>/g);
  assert.equal(scripts.length, 2); // one inert literal inside the JS string, one real opening
  assert.equal(closes.length, 1);
  const bootstrap = document.slice(document.indexOf('<script>') + 8, document.lastIndexOf('</script>'));
  assert.doesNotThrow(() => new Script(bootstrap));
});

test('rendering document blocks network and includes no user-authored diagram', () => {
  const document = rendererDocument('window.postMessage("ready")', 'test-token');
  assert.ok(document.includes("connect-src 'none'"));
  assert.ok(document.includes("default-src 'none'"));
  assert.ok(document.includes('window.__DSH_MERMAID_TOKEN__="test-token"'));
  assert.ok(!document.includes('allow-same-origin'));
});
