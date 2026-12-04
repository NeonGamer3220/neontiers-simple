export function roundName(round, total) {
  const left = total - round;
  if (left === 0) return 'Döntő';
  if (left === 1) return 'Elődöntő';
  if (left === 2) return 'Negyeddöntő';
  if (left === 3) return 'Nyolcaddöntő';
  return `${round}. kör`;
}

export function groupRounds(matches, total) {
  const by = new Map();
  for (const m of matches || []) {
    if (!by.has(m.round)) by.set(m.round, []);
    by.get(m.round).push(m);
  }
  return [...by.keys()].sort((a, b) => a - b).map((round) => ({
    round, name: roundName(round, total || Math.max(...by.keys())),
    matches: by.get(round).sort((a, b) => a.idx - b.idx),
  }));
}

export function sideState(match, side) {
  const name = side === 1 ? match.p1_name : match.p2_name;
  if (!name) return match.status === 'bye' || match.result_type === 'bye' ? 'bye' : 'tbd';
  if (!match.winner_name) return 'play';
  return match.winner_name === name ? 'win' : 'lose';
}
