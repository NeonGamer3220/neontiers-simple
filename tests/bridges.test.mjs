import test from 'node:test';
import assert from 'node:assert/strict';
import { azonosVerdict, fightBridgeOutcomes } from '../lib/bridgeRules.js';

test('azonos tierű lépés: tiergap és bridge', () => {
  assert.deepEqual(azonosVerdict('Vanilla', 'HT3', 2, 4), { proceed: false, bridge: true, tiergap: false, challengerWon: false });
  assert.equal(azonosVerdict('Vanilla', 'HT3', 3, 4).bridge, false);   // 4-3: tiergap
  assert.equal(azonosVerdict('Vanilla', 'HT3', 4, 2).proceed, true);
  assert.equal(azonosVerdict('Vanilla', 'HT3', 4, 3).proceed, false);
  assert.equal(azonosVerdict('Sword', 'HT3', 6, 10).bridge, true);
  assert.equal(azonosVerdict('Sword', 'HT3', 7, 10).bridge, false);
  assert.equal(azonosVerdict('Axe', 'HT3', 16, 20).tiergap, true);
  assert.equal(azonosVerdict('Vanilla', 'LT3', 3, 4).bridge, true);    // LT3: nincs tiergap
  assert.equal(azonosVerdict('Vanilla', 'LT3', 4, 3).proceed, true);
});

test('magas eredményből csak az azonos tierű, tiszta védő győzelem ad bridge-et', () => {
  const tiers = { def: 'HT3', hi: 'LT2', old: 'LT3' };
  const tierOf = (n) => tiers[n];
  const fights = [
    { tier: 'HT3', opp: 'def', l: 2, r: 4 },   // azonos, védő nyert tiszta: bridge
    { tier: 'LT2', opp: 'hi', l: 1, r: 4 },    // magasabb tier: nincs bridge
  ];
  const o = fightBridgeOutcomes({ gm: 'Vanilla', fights, prevTier: 'HT3', tierOf });
  assert.deepEqual(o.map((x) => x.key), ['def']);
  assert.equal(fightBridgeOutcomes({ gm: 'Vanilla', fights: [{ tier: 'HT3', opp: 'def', l: 3, r: 4 }], prevTier: 'HT3', tierOf }).length, 0);
  assert.equal(fightBridgeOutcomes({ gm: 'Vanilla', fights: [{ tier: 'HT3', opp: 'def', l: 4, r: 1 }], prevTier: 'HT3', tierOf }).length, 0);
  tiers.def = 'LT2';   // a védő közben tiert váltott
  assert.equal(fightBridgeOutcomes({ gm: 'Vanilla', fights, prevTier: 'HT3', tierOf }).length, 0);
});
