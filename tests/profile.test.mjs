import test from 'node:test';
import assert from 'node:assert/strict';
import { buildProfile, findPlayer, ladderLevel } from '../lib/profile.js';

const P = (name, points, tiers, extra = {}) => ({ name, uuid: `u-${name}`, points, tiers, ...extra });
const players = [
  P('Alfa', 90, { mace: 'HT1', sword: 'HT2' }),
  P('Beta', 60, { mace: 'HT1', sword: 'LT3', vanilla: 'HT3' }, { testerModes: ['mace'] }),
  P('Gamma', 40, { mace: 'LT1', vanilla: 'LT3' }),
  P('Delta', 16, { mace: 'LT2' }, { banned: true }),
  P('Retired', 120, { mace: 'RHT1' }),
  P('Nincs', 0, {}),
].sort((a, b) => b.points - a.points);

test('a ranglista helyezés a látható játékosok között számol (nincs tier és teljesen visszavonult nem szerepel)', () => {
  const { visible } = findPlayer(players, 'beta');
  assert.deepEqual(visible.map((p) => p.name), ['Alfa', 'Beta', 'Gamma', 'Delta']);
  const b = buildProfile(players, 'BETA');
  assert.equal(b.rank, 2);
  assert.equal(b.ranked, 4);
  assert.equal(b.topPct, 50);
});

test('játékmódonkénti helyezés: holtverseny azonos hely, üres módnál nincs helyezés', () => {
  const b = buildProfile(players, 'Beta');
  const mace = b.modes.find((m) => m.slug === 'mace');
  // Mace-ben HT1: Alfa és Beta (azonos pont) + a visszavonult RHT1 is 60 pont: mind 1. hely
  assert.equal(mace.rank, 1);
  assert.equal(mace.total, 5);
  const sword = b.modes.find((m) => m.slug === 'sword');
  assert.equal(sword.rank, 2);
  assert.equal(sword.total, 2);
  const uhc = b.modes.find((m) => m.slug === 'uhc');
  assert.equal(uhc.tier, null);
  assert.equal(uhc.rank, null);
});

test('pontok eloszlása pont szerint csökkenő, a százalékok 100-ra jönnek ki; legjobb mód a legtöbb pontos', () => {
  const b = buildProfile(players, 'Beta');
  assert.deepEqual(b.share.map((s) => s.slug), ['mace', 'vanilla', 'sword']);
  assert.ok(Math.abs(b.share.reduce((n, s) => n + s.pct, 0) - 100) < 1e-9);
  assert.equal(b.best.slug, 'mace');
  assert.equal(b.owned, 3);
});

test('szomszédok: a felette és az alatta lévő játékos pontkülönbséggel', () => {
  const b = buildProfile(players, 'Beta');
  assert.deepEqual(b.above, { name: 'Alfa', uuid: 'u-Alfa', points: 90, diff: 30 });
  assert.deepEqual(b.below, { name: 'Gamma', uuid: 'u-Gamma', points: 40, diff: 20 });
  assert.equal(buildProfile(players, 'Alfa').above, null);
  assert.equal(buildProfile(players, 'Delta').below, null);
});

test('rangsoron kívüli (teljesen visszavonult) játékosnak nincs helyezése és szomszédja, de a profilja létezik', () => {
  const r = buildProfile(players, 'Retired');
  assert.equal(r.rank, null);
  assert.equal(r.topPct, null);
  assert.equal(r.above, null);
  assert.equal(r.below, null);
  assert.equal(r.modes.find((m) => m.slug === 'mace').level, 10);
});

test('radar szint: létra szerinti 1-10, a visszavonult ugyanott áll, ismeretlen 0', () => {
  assert.equal(ladderLevel('LT5'), 1);
  assert.equal(ladderLevel('HT1'), 10);
  assert.equal(ladderLevel('RHT2'), 8);
  assert.equal(ladderLevel(null), 0);
  assert.equal(ladderLevel('LT6'), 0);
});

test('ismeretlen név: nincs profil', () => {
  assert.equal(buildProfile(players, 'Senki'), null);
  assert.equal(buildProfile(players, ''), null);
});
