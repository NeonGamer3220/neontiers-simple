import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// A lib fájlok kiterjesztés nélkül importálnak (Next), ezért a teszt egy átírt másolatot tölt be.
const dir = mkdtempSync(join(tmpdir(), 'quests-'));
const load = async (f) => {
  const src = readFileSync(new URL(`../lib/${f}`, import.meta.url), 'utf8').replace(/from '\.\/(\w+)'/g, "from './$1.mjs'");
  const out = join(dir, f.replace('.js', '.mjs'));
  writeFileSync(out, src);
  return import(pathToFileURL(out).href);
};
const q = await load('quests.js');
const r = await load('questRewards.js');

test('a szerepkör-szín és az ajándék előfizetés nincs a boltban, de a régi vásárlás neve megmarad', () => {
  const ids = q.QUEST_ITEMS.map((i) => i.id);
  assert.ok(!ids.includes('role-color-7d') && !ids.includes('gift-sub'));
  assert.equal(q.itemName('gift-sub'), 'Ajándék előfizetés');
  assert.equal(q.itemName('role-color-7d'), 'Egyedi szerepkör-szín (7 nap)');
});

test('a jutalmak csökkentek', () => {
  const by = Object.fromEntries(q.QUEST_DEFS.map((d) => [d.id, d.reward]));
  assert.deepEqual(by, { weekly: 8, clean: 10, streak: 20 });
});

test('ár / készlet felülírás', () => {
  const items = q.applyShop({ 'profile-title': { price: 7, stock: 3 }, 'warn-remove': { price: 0, stock: -1 } });
  assert.equal(items.find((i) => i.id === 'profile-title').price, 7);
  assert.equal(items.find((i) => i.id === 'profile-title').stock, 3);
  assert.equal(items.find((i) => i.id === 'warn-remove').price, 150);
});

test('streak: egymást követő hetek', () => {
  const now = new Date(Date.UTC(2026, 10, 19));
  const w = (n) => r.isoWeek(r.weekAgo(now, n));
  assert.equal(r.streakRun(new Set([w(0), w(1), w(2)]), now), 3);
  assert.equal(r.streakRun(new Set([w(1), w(2)]), now), 2);
  assert.equal(r.streakRun(new Set([w(0), w(2)]), now), 1);
  assert.equal(r.streakRun(new Set(), now), 0);
});
