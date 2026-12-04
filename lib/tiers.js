export const GAMEMODES = [
  ['vanilla', 'Vanilla'], ['uhc', 'UHC'], ['pot', 'Pot'], ['nethpot', 'NethPot'],
  ['smp', 'SMP'], ['sword', 'Sword'], ['axe', 'Axe'], ['mace', 'Mace'], ['spearmace', 'SpearMace'],
  ['cart', 'Cart'], ['diasmp', 'DiaSMP'], ['ogvanilla', 'OGVanilla'], ['shieldlessuhc', 'ShieldlessUHC'],
  ['creeper', 'Creeper'], ['spearelytra', 'SpearElytra'], ['trident', 'Trident'], ['stickfight', 'StickFight'],
  ['boxing', 'Boxing'], ['combo', 'Combo'], ['bridge', 'Bridge'], ['nodebuff', 'NoDebuff'], ['op', 'OP'], ['soup', 'Soup'], ['fireballfight', 'FireballFight'],
].map(([slug, label]) => ({ slug, label }));

// Rövidített név ott, ahol a teljes nem fér ki (teljes profil).
const SHORT = { shieldlessuhc: 'SUHC', spearelytra: 'SpearEly', fireballfight: 'Fireball' };
export const gmShort = (slug, label) => SHORT[slug] || label;

export const gmBySlug = (s) => GAMEMODES.find((g) => g.slug === s);

export const POINTS = {
  LT6: 0.1, HT6: 0.5, LT5: 1, HT5: 2, LT4: 3, HT4: 4, LT3: 6, HT3: 10,
  LT2: 16, HT2: 28, LT1: 40, HT1: 60, RLT2: 16, RHT2: 28, RLT1: 40, RHT1: 60,
};

const COLORS = {
  HT1: '#ffd86b', LT1: '#d5b355', HT2: '#a4b3c7', LT2: '#888d95', HT3: '#dd8849', LT3: '#b36830',
  HT4: '#b7aadf', LT4: '#8d7fb0', HT5: '#7f7399', LT5: '#6a6080', HT6: '#5c566b', LT6: '#4d4a57',
};
export const tierColor = (t) => (t.startsWith('R') ? '#8f7cff' : COLORS[t] || '#888888');
export const isTier6 = (t) => /^R?[LH]T6$/.test(String(t));
export const fmtPoints = (v) => (Math.round(v * 10) / 10).toString().replace('.', ',');
export const TITLES = [
  { min: 400, name: 'Combat Grandmaster', color: '#ffcf4a', icon: '/titles/grandmaster.png' },
  { min: 250, name: 'Combat Master', color: '#ffcf4a', icon: '/titles/master.png' },
  { min: 100, name: 'Combat Ace', color: '#ff5c86', icon: '/titles/ace.png' },
  { min: 50, name: 'Combat Specialist', color: '#a77bff', icon: '/titles/specialist.png' },
  { min: 20, name: 'Combat Cadet', color: '#5c8dff', icon: '/titles/cadet.png' },
  { min: 10, name: 'Combat Novice', color: '#7fb5ff', icon: '/titles/novice.png' },
  { min: 0, name: 'Rookie', color: '#8a93a3', icon: '/titles/rookie.png' },
];
const round1 = (points) => Math.round(Number(points) * 10) / 10;
export const titleOf = (points) => { const v = round1(points); return TITLES.find((t) => v >= t.min) || TITLES[TITLES.length - 1]; };
export function nextTitle(points) {
  const v = round1(points);
  const cur = titleOf(v);
  const i = TITLES.indexOf(cur);
  const next = i > 0 ? TITLES[i - 1] : null;
  if (!next) return { cur, next: null, need: 0, pct: 100 };
  const span = next.min - cur.min;
  return { cur, next, need: Math.round((next.min - v) * 10) / 10, pct: Math.max(0, Math.min(100, Math.round(((v - cur.min) / span) * 100))) };
}

export const isFullRetired = (tiers) => {
  const v = Object.values(tiers);
  return v.length > 0 && v.every((t) => t.startsWith('R'));
};

const LOW = new Set(['LT5', 'HT5', 'LT4', 'HT4', 'LT3']);
export const isHighTier = (t) => Boolean(t) && !LOW.has(t);

export const LADDER = ['LT5', 'HT5', 'LT4', 'HT4', 'LT3', 'HT3', 'LT2', 'HT2', 'LT1', 'HT1'];
export const isHighLadder = (t) => LADDER.indexOf(t) >= LADDER.indexOf('HT3');
export const tierBelow = (t) => LADDER[LADDER.indexOf(t) - 1] || null;
