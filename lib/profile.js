// A nyilvános játékos profil (teljes oldal és pop-up) közös adatrétege. Tiszta függvény: a getPlayers() listájából számolja ki
// a profilhoz kellő származtatott adatokat (rangsor játékmódonként, pontok eloszlása, radar, szomszédok), így tesztelhető és gyorsítótárazható.
import { GAMEMODES, LADDER, POINTS, gmBySlug, isFullRetired, titleOf } from './tiers.js';

const lower = (s) => String(s || '').toLowerCase();
const pts = (tier) => POINTS[tier] || 0;
// A "R" előtag a visszavonult tiert jelöli (RLT2 stb.): a létrán ugyanott áll, mint az alapja.
export const ladderLevel = (tier) => LADDER.indexOf(String(tier || '').replace(/^R/, '')) + 1; // 0 = nincs (vagy nem létrán lévő) tier, 1 = LT5 ... 10 = HT1

// Peak tier csak akkor jelenik meg, ha LT2 vagy magasabb ÉS a jelenlegi tier alatta van (pl. HT3-ra esett vissza).
export const PEAK_MIN_LEVEL = LADDER.indexOf('LT2') + 1;

// Ranglista sorrend: aktívak pontsorrendben, alattuk a kitiltottak névsorban. A főoldal és a profil is ezt használja.
export const boardOrder = (list) => [
  ...list.filter((p) => !p.banned),
  ...list.filter((p) => p.banned).sort((a, b) => a.name.localeCompare(b.name, 'hu', { sensitivity: 'base' })),
];

export function findPlayer(players, name) {
  const n = lower(name);
  const visible = boardOrder(players.filter((p) => Object.keys(p.tiers).length > 0 && !isFullRetired(p.tiers)));
  const idx = visible.findIndex((p) => lower(p.name) === n);
  const p = idx >= 0 ? visible[idx] : players.find((x) => lower(x.name) === n);
  return { p: p || null, visible, idx };
}

const near = (x, base) => (x ? { name: x.name, uuid: x.uuid, points: x.points, diff: Math.round(Math.abs(x.points - base) * 10) / 10 } : null);

const peakOf = (cur, hist) => (hist && pts(hist) > pts(cur) && ladderLevel(hist) >= PEAK_MIN_LEVEL ? hist : null);

export function buildProfile(players, name) {
  const { p, visible, idx } = findPlayer(players, name);
  if (!p) return null;
  const rank = idx >= 0 ? idx + 1 : null;

  // játékmódonkénti helyezés: ugyanabban a módban a nálam magasabb pontértékű tierrel rendelkezők száma + 1 (holtverseny = azonos hely)
  const modes = GAMEMODES.map((g) => {
    const tier = p.tiers[g.slug] || null;
    if (!tier) return { slug: g.slug, label: g.label, tier: null, points: 0, rank: null, total: null, top: null, level: 0, tester: Boolean(p.testerModes?.includes(g.slug)), peak: null };
    const mine = pts(tier);
    let total = 0, higher = 0;
    for (const x of players) {
      const t = x.tiers[g.slug];
      if (!t) continue;
      total += 1;
      if (pts(t) > mine) higher += 1;
    }
    const r = higher + 1;
    return { slug: g.slug, label: g.label, tier, points: mine, rank: r, total, top: Math.max(1, Math.round((r / total) * 100)), level: ladderLevel(tier), tester: Boolean(p.testerModes?.includes(g.slug)), peak: peakOf(tier, p.peaks?.[g.slug]) };
  });

  const owned = modes.filter((m) => m.tier);
  const sorted = [...owned].sort((a, b) => b.points - a.points || a.label.localeCompare(b.label));
  const sum = owned.reduce((n, m) => n + m.points, 0);
  const share = sorted.map((m) => ({ slug: m.slug, label: m.label, tier: m.tier, points: m.points, pct: sum ? (m.points / sum) * 100 : 0 }));

  return {
    name: p.name, uuid: p.uuid, points: p.points, banned: Boolean(p.banned), tiers: p.tiers, testerModes: p.testerModes || [],
    title: titleOf(p.points), rank, ranked: visible.length, topPct: rank ? Math.max(1, Math.round((rank / visible.length) * 100)) : null,
    modes, owned: owned.length, total: GAMEMODES.length, best: sorted[0] || null, share,
    above: idx > 0 ? near(visible[idx - 1], p.points) : null,
    below: idx >= 0 && idx < visible.length - 1 ? near(visible[idx + 1], p.points) : null,
  };
}

// A staff fiók oldal (admin/fiok) saját eredményeihez: a `results` sorokból (gamemode, tier) összesítés.
export function profileStats(rows) {
  const list = [];
  for (const r of rows || []) {
    const gm = gmBySlug(lower(r.gamemode));
    if (!gm || !r.tier) continue;
    list.push({ gm, tier: r.tier, points: pts(r.tier) });
  }
  list.sort((a, b) => b.points - a.points || a.gm.label.localeCompare(b.gm.label));
  return { list, count: list.length, total: list.reduce((n, x) => n + x.points, 0), best: list[0]?.tier || null };
}
