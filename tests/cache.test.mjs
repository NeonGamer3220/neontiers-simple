import test from 'node:test';
import assert from 'node:assert/strict';
import { invalidate, remember } from '../lib/cache.js';

test('a TTL alatt nem fut újra a lekérdezés', async () => {
  invalidate();
  let n = 0;
  const load = async () => ++n;
  assert.equal(await remember('t1', 1000, load), 1);
  assert.equal(await remember('t1', 1000, load), 1);
  assert.equal(n, 1);
});

test('az egyidejű kérések egy lekérdezésre vonódnak össze', async () => {
  invalidate();
  let n = 0;
  const load = async () => { n++; await new Promise((r) => setTimeout(r, 20)); return 'x'; };
  const out = await Promise.all([remember('t2', 1000, load), remember('t2', 1000, load), remember('t2', 1000, load)]);
  assert.deepEqual(out, ['x', 'x', 'x']);
  assert.equal(n, 1);
});

test('az invalidate azonnal újratölt', async () => {
  invalidate();
  let n = 0;
  const load = async () => ++n;
  await remember('logs:a', 1000, load);
  invalidate('logs:');
  assert.equal(await remember('logs:a', 1000, load), 2);
});

test('hibánál az utolsó jó érték marad, hibás eredmény nem kerül be', async () => {
  invalidate();
  await remember('t4', 0, async () => 'jó');
  assert.equal(await remember('t4', 0, async () => { throw new Error('db'); }), 'jó');
  await assert.rejects(remember('t5', 1000, async () => { throw new Error('db'); }));
  assert.equal(await remember('t5', 1000, async () => 'újra'), 'újra');
});
