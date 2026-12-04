import test from 'node:test';
import assert from 'node:assert/strict';
import { BULK, alertText, bulkItems, burst } from '../lib/notifyRules.js';

const T0 = Date.parse('2026-11-04T10:00:00Z');
const at = (min) => T0 + min * 60000;

test('burst: küszöb alatt nincs, fölötte van', () => {
  assert.equal(burst([at(0), at(1), at(2)], 5, BULK.windowMs), null);
  const b = burst([0, 1, 2, 3, 4].map(at), 5, BULK.windowMs);
  assert.equal(b.count, 5);
  assert.equal(b.start, at(0));
  assert.equal(b.at, at(4));
});

test('burst: a szétszórt események nem számítanak tömegesnek', () => {
  assert.equal(burst([0, 20, 40, 60, 80, 100].map(at), 3, BULK.windowMs), null);
});

test('burst: a sorrend mindegy, a legkorábbi ablak stabil, későbbi események nem mozgatják', () => {
  const a = burst([4, 0, 2, 1, 3].map(at), 5, BULK.windowMs);
  const b = burst([4, 0, 2, 1, 3, 5, 6, 7].map(at), 5, BULK.windowMs);
  assert.equal(a.start, b.start);
  assert.equal(a.at, b.at);
});

test('burst: ISO szöveg és érvénytelen érték is mehet', () => {
  assert.equal(burst(['2026-11-04T10:00:00Z', 'x', '2026-11-04T10:01:00Z'], 2, BULK.windowMs).count, 2);
});

test('bulkItems: staff tagonként külön értesítés, stabil azonosítóval', () => {
  const by = { Anna: [0, 1, 2].map(at), Bela: [0, 30, 60].map(at) };
  const items = bulkItems('ban', by, { n: 3, label: 'kitiltás módosítás' });
  assert.equal(items.length, 1);
  assert.match(items[0].text, /^Anna · 3 db 10 percen belül$/);
  assert.equal(items[0].id, bulkItems('ban', by, { n: 3, label: 'x' })[0].id);
});

test('alertText', () => {
  assert.equal(alertText('brute_ip', '1.2.3.4'), 'IP-cím: 1.2.3.4');
  assert.match(alertText('shared_account', 'anna|4'), /Anna|anna · 4 különböző IP/);
});
