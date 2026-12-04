// Bridge / tiergap szabályok (tiszta függvények, import nélkül, tesztelve: tests/bridges.test.mjs). Ugyanaz, mint a botban: core/tiergap.py.
const MODE_FT = { Vanilla: 4, DiaSMP: 4, OGVanilla: 4, NethPot: 4, Mace: 4, SpearMace: 4, SMP: 4, Cart: 4, Sword: 10, UHC: 10, Pot: 10, ShieldlessUHC: 10, Axe: 20,
  Creeper: 4, SpearElytra: 4, Trident: 4, StickFight: 4, Bridge: 10, FireballFight: 4, Boxing: 4, Combo: 4, NoDebuff: 4, OP: 4, Soup: 4 }; // = lib/highresult.js MODE_FT
const ftFor = (gm) => MODE_FT[gm] || 4;
// ── Automatikus bridge a magas eredmény fightjaiból (ugyanaz a szabály, mint a botban: core/tiergap.py) ──
// Tiergap: a vesztes eléri a körök 75%-át (FT4: 3, FT10: 7, FT20: 16). LT3-nál nincs tiergap, ott a győzelem elég.
export const GAP_SCORE = { 4: 3, 10: 7, 20: 16 };
export const gapScore = (gmLabel) => GAP_SCORE[ftFor(gmLabel)];

// l = a kihívó, r = a védő köre. bridge: a védő nyert és a kihívó nem érte el a tiergapet.
export function azonosVerdict(gmLabel, tier, l, r) {
  const challengerWon = l > r;
  const loser = challengerWon ? r : l;
  const gap = tier !== 'LT3' && loser >= gapScore(gmLabel);
  return { proceed: challengerWon && !gap, bridge: !challengerWon && !gap, tiergap: gap, challengerWon };
}

// A kihívóval AZONOS tierű fightokból (f.tier === a teszt előtti tier) a bridge-re jogosult védők. tierOf(kisbetűs név) = a védő mostani tierje.
export function fightBridgeOutcomes({ gm, fights, prevTier, tierOf }) {
  const out = new Map();
  if (!prevTier || !/^(LT3|HT3|LT2|HT2|LT1|HT1)$/.test(prevTier)) return [];
  for (const f of Array.isArray(fights) ? fights : []) {
    if (!f?.opp || f.tier !== prevTier || f.l == null || f.r == null) continue;
    const l = Number(f.l), r = Number(f.r);
    if (!Number.isFinite(l) || !Number.isFinite(r) || l === r) continue;
    const key = String(f.opp).toLowerCase();
    if (tierOf(key) !== prevTier) continue;
    if (azonosVerdict(gm, prevTier, l, r).bridge && !out.has(key)) out.set(key, { opp: f.opp, key, tier: prevTier, score: `${l}-${r}` });
  }
  return [...out.values()];
}
