import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRenderQueue } from '../src/render-queue.js';

// These tests exercise the scheduler itself, without a simulated React/DOM.
test('layout yields to a new task before it starts', async () => {
  const events = [];
  const enqueue = createRenderQueue();
  const task = enqueue('diagram', async () => { events.push('layout'); return '<svg/>'; });
  events.push('click returned');
  await Promise.resolve();
  events.push('microtasks drained');
  assert.deepEqual(events, ['click returned', 'microtasks drained']);
  await task;
  assert.deepEqual(events, ['click returned', 'microtasks drained', 'layout']);
});

test('layout stays serial and repeated expansion reuses cached SVG', async () => {
  const enqueue = createRenderQueue();
  let active = 0;
  let maximum = 0;
  let count = 0;
  const layout = async () => {
    count++;
    active++;
    maximum = Math.max(maximum, active);
    await new Promise(resolve => setTimeout(resolve, 1));
    active--;
    return '<svg/>';
  };
  const result = await Promise.all([enqueue('same', layout), enqueue('same', layout), enqueue('other', layout)]);
  assert.deepEqual(result, ['<svg/>', '<svg/>', '<svg/>']);
  assert.equal(maximum, 1);
  assert.equal(count, 2);
});

test('a cancelled pending expansion does not run or poison the next one', async () => {
  const enqueue = createRenderQueue();
  let ran = false;
  const old = enqueue('old', () => { ran = true; return 'old'; }, () => false);
  const next = enqueue('new', () => 'new');
  await assert.rejects(old, { name: 'AbortError' });
  assert.equal(await next, 'new');
  assert.equal(ran, false);
});

test('a render failure can be retried and does not block other messages', async () => {
  const enqueue = createRenderQueue();
  await assert.rejects(enqueue('broken', () => { throw new Error('invalid diagram'); }), /invalid diagram/);
  assert.equal(await enqueue('broken', () => 'fixed'), 'fixed');
  assert.equal(await enqueue('other', () => 'other'), 'other');
});

test('SVG cache evicts old entries and does not retain oversized diagrams', async () => {
  const enqueue = createRenderQueue({ maxEntries: 1, maxCharacters: 12 });
  let runs = 0;
  const render = () => { runs++; return 'svg'; };
  await enqueue('a', render);
  await enqueue('b', render);
  await enqueue('a', render);
  assert.equal(runs, 3);
  const huge = () => { runs++; return 'x'.repeat(20); };
  await enqueue('huge', huge);
  await enqueue('huge', huge);
  assert.equal(runs, 5);
});
