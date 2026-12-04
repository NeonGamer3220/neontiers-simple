import test from 'node:test';
import assert from 'node:assert/strict';
import { predictTiers, selectableTiers, TIER_BY_WINS } from '../lib/tierPredict.js';

const t = { total_rounds: 3, winner_id: 'A' };
const ent = (id, extra = {}) => ({ discord_id: id, mc_name: `P${id}`, eliminated_round: null, disqualified: false, ...extra });
const m = (p1, p2, winner, result_type = 'normal') => ({ p1, p2, winner, result_type });
// 8 fős egyenes kieséses: A nyer (3 győzelem), B döntős (2), C/D elődöntős (1), E-H az első körben esik ki (0)
const entries = [ent('A'), ent('B', { eliminated_round: 3 }), ent('C', { eliminated_round: 2 }), ent('D', { eliminated_round: 2 }), ent('E', { eliminated_round: 1 })];
const matches = [m('A', 'E', 'A'), m('B', 'F', 'B'), m('C', 'G', 'C'), m('D', 'H', 'D'), m('A', 'C', 'A'), m('B', 'D', 'B'), m('A', 'B', 'A')];

test('a javaslat a megnyert meccsek számából jön, LT3-nál megáll', () => {
  assert.deepEqual(selectableTiers().at(-1), 'LT3');
  const rows = Object.fromEntries(predictTiers({ tournament: t, entries, matches }).map((r) => [r.discord_id, r]));
  assert.equal(rows.A.suggested, TIER_BY_WINS[3]);
  assert.equal(rows.B.suggested, TIER_BY_WINS[2]);
  assert.equal(rows.C.suggested, TIER_BY_WINS[1]);
  assert.equal(rows.E.suggested, TIER_BY_WINS[0]);
  assert.equal(rows.A.placement, 'Győztes');
  assert.equal(rows.B.placement, 'Kiesett: Döntő');
});

test('sok győzelem sem lép LT3 fölé, és jelzi a magas eredmény űrlapot', () => {
  const big = Array.from({ length: 7 }, (_, i) => m('A', `X${i}`, 'A'));
  const [r] = predictTiers({ tournament: { total_rounds: 7, winner_id: 'A' }, entries: [ent('A')], matches: big });
  assert.equal(r.suggested, 'LT3');
  assert.match(r.note, /magas eredmény/);
});

test('walkover, DQ és bye nem számít teljesítménynek, a DQ-zott nem kap javaslatot', () => {
  const rows = predictTiers({
    tournament: t,
    entries: [ent('A'), ent('B'), ent('C', { disqualified: true })],
    matches: [m('A', 'B', 'A', 'walkover'), m('A', 'C', 'A', 'dq'), m('A', null, 'A', 'bye')],
  });
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r) => r.suggested === null && r.selected === false));
});

test('meglévő tier: csak emelés van előre kijelölve, csökkentés soha', () => {
  const cur = { A: 'LT4', B: 'HT4', C: 'HT5', D: 'LT5', E: 'RLT2' };
  const rows = Object.fromEntries(predictTiers({ tournament: t, entries, matches, current: cur }).map((r) => [r.discord_id, r]));
  assert.equal(rows.A.change, 'up');
  assert.equal(rows.A.selected, true);
  assert.equal(rows.B.change, 'lower');
  assert.equal(rows.B.selected, false);
  assert.equal(rows.C.change, 'same');
  assert.equal(rows.D.change, 'up');
  assert.equal(rows.E.change, 'skip');
  assert.equal(rows.E.selected, false);
});

test('nagy (32+ fős) tournament győztese LT2 javaslatot kap, de a rögzíthető tier LT3 marad', async () => {
  const { BIG_TOURNAMENT_MIN } = await import('../lib/tierPredict.js');
  const ents = Array.from({ length: BIG_TOURNAMENT_MIN }, (_, i) => ent(i === 0 ? 'A' : `Z${i}`));
  const wins = Array.from({ length: 5 }, (_, i) => m('A', `Z${i + 1}`, 'A'));
  const rows = Object.fromEntries(predictTiers({ tournament: { total_rounds: 5, winner_id: 'A' }, entries: ents, matches: wins }).map((r) => [r.discord_id, r]));
  assert.equal(rows.A.high, 'LT2');
  assert.equal(rows.A.suggested, 'LT3');
  assert.match(rows.A.note, /LT2/);
  assert.ok(!selectableTiers().includes('LT2'));
  // kis tournamenten nincs LT2 javaslat
  const [small] = predictTiers({ tournament: { total_rounds: 5, winner_id: 'A' }, entries: [ent('A')], matches: wins });
  assert.equal(small.high, null);
});
