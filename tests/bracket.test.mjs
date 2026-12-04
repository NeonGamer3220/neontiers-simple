import test from 'node:test';
import assert from 'node:assert/strict';
import { groupRounds, roundName, sideState } from '../lib/bracket.js';

test('körnevek a döntőtől visszafelé', () => {
  assert.equal(roundName(3, 3), 'Döntő');
  assert.equal(roundName(2, 3), 'Elődöntő');
  assert.equal(roundName(1, 3), 'Negyeddöntő');
  assert.equal(roundName(1, 5), '1. kör');
});

test('a meccsek körönként és sorrendben csoportosulnak', () => {
  const g = groupRounds([{ round: 2, idx: 0 }, { round: 1, idx: 1 }, { round: 1, idx: 0 }], 2);
  assert.deepEqual(g.map((r) => [r.round, r.name, r.matches.map((m) => m.idx)]), [[1, 'Elődöntő', [0, 1]], [2, 'Döntő', [0]]]);
});

test('játékos állapot: nyertes, vesztes, szabad kör, még nincs meg', () => {
  const m = { p1_name: 'A', p2_name: 'B', winner_name: 'A', status: 'closed' };
  assert.equal(sideState(m, 1), 'win');
  assert.equal(sideState(m, 2), 'lose');
  assert.equal(sideState({ p1_name: 'A', p2_name: null, status: 'bye', result_type: 'bye', winner_name: 'A' }, 2), 'bye');
  assert.equal(sideState({ p1_name: null, p2_name: null, status: 'pending' }, 1), 'tbd');
  assert.equal(sideState({ p1_name: 'A', p2_name: 'B', status: 'open' }, 1), 'play');
});
