import test from 'node:test';
import assert from 'node:assert/strict';
import { fightStrikeOutcomes, validateConfig, mergeConfig, configDefaults, isStrikeTier } from '../lib/strikes.js';

const run = (o) => fightStrikeOutcomes({ prevTier: 'LT3', tierOf: () => 'HT2', ...o });

test('alapértékek: 24 óránkénti ping, 3. alkalom, 6 hónap, 3 strike', () => {
  assert.deepEqual(configDefaults(), { remind_hours: 24, remind_limit: 3, expire_months: 6, threshold: 3 });
});
test('strike LT3-tól jár, HT1-en és LT3 alatt nem', () => {
  for (const t of ['LT3', 'HT3', 'LT2', 'HT2', 'LT1']) assert.ok(isStrikeTier(t), t);
  for (const t of ['HT4', 'HT1', 'LT4', 'RHT2']) assert.ok(!isStrikeTier(t), t);
});
test('vereség alacsonyabb tierből induló kihívó ellen = strike', () => {
  assert.deepEqual(run({ fights: [{ opp: 'A', l: 4, r: 3 }] }).map((x) => x.outcome), ['strike']);
});
test('győzelem alacsonyabb tierből induló kihívó ellen = védés (strike levétel)', () => {
  assert.deepEqual(run({ fights: [{ opp: 'A', l: 1, r: 4 }] }).map((x) => x.outcome), ['defense']);
});
test('azonos vagy magasabb tierű kihívó ellen nincs hatás', () => {
  assert.equal(run({ prevTier: 'HT2', fights: [{ opp: 'A', l: 4, r: 0 }, { opp: 'B', l: 0, r: 4 }] }).length, 0);
  assert.equal(run({ prevTier: 'LT1', fights: [{ opp: 'A', l: 4, r: 0 }] }).length, 0);
});
test('csak strike-es tieren lévő védő számít', () => {
  assert.equal(run({ tierOf: () => 'HT1', fights: [{ opp: 'A', l: 4, r: 0 }] }).length, 0);
  assert.equal(run({ tierOf: () => 'HT4', prevTier: 'LT4', fights: [{ opp: 'A', l: 4, r: 0 }] }).length, 0);
  assert.equal(run({ tierOf: () => 'LT3', prevTier: 'HT4', fights: [{ opp: 'A', l: 4, r: 0 }] }).length, 1);
});
test('védőnként egy kimenetel, a vereség felülírja a győzelmet', () => {
  const r = run({ fights: [{ opp: 'A', l: 0, r: 4 }, { opp: 'a', l: 4, r: 2 }] });
  assert.equal(r.length, 1);
  assert.equal(r[0].outcome, 'strike');
});
test('beállítások ellenőrzése', () => {
  assert.ok(validateConfig({ remind_hours: 24, remind_limit: 3, expire_months: 6, threshold: 3 }).value);
  assert.ok(validateConfig({ remind_hours: 0, remind_limit: 3, expire_months: 6, threshold: 3 }).error);
  assert.ok(validateConfig({ remind_hours: 24, remind_limit: 3, expire_months: 6, threshold: 2.5 }).error);
  assert.equal(mergeConfig([{ key: 'threshold', value: 4 }]).threshold, 4);
});
