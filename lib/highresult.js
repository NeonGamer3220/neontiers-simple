import { LADDER, isHighLadder, tierBelow } from './tiers';

export const MODE_FT = {
  Vanilla: [4, 3], DiaSMP: [4, 3], OGVanilla: [4, 2], NethPot: [4, 2], Mace: [4, 2], SpearMace: [4, 2], SMP: [4, 3], Cart: [4, 3],
  Sword: [10, 6], UHC: [10, 6], Pot: [10, 6], ShieldlessUHC: [10, 6], Axe: [20, 10],
  // NeonTiers extra módok – ellenőrizd a szabályzat szerint
  Creeper: [4, 3], SpearElytra: [4, 3], Trident: [4, 3], StickFight: [4, 3],
  // Legacy szabályzat: [LT3 felett, LT3 alatt]
  Boxing: [4, 2], Combo: [4, 2], FireballFight: [4, 2], Soup: [4, 2], OP: [4, 2], NoDebuff: [4, 2], Bridge: [10, 5],
};
export const ftFor = (gmLabel) => (MODE_FT[gmLabel] || [4, 3])[0];

export const FIGHT_MAX_PER_TIER = 5;
export const FIGHT_NOTE_MAX = 80;
export const NOTE_ONLY_MAX = 200;
export const NOTE_MAX_PER_TIER = 3;
export const REASON_MIN = 10;
export const REASON_MAX = 300;
export const OPP_RE = /^[A-Za-z0-9_]{3,16}$/;

export const highTiers = () => LADDER.filter(isHighLadder);
export const FIGHT_FROM = 'LT3';
export const fightTiers = (tier) => { const i = LADDER.indexOf(tier); return i < 0 ? [] : LADDER.slice(LADDER.indexOf(FIGHT_FROM), i + 1); };
export const savedTier = (tier, success) => (success ? tier : tierBelow(tier));

export const scoresFor = (ft) => [
  ...Array.from({ length: ft }, (_, i) => [ft, i]),
  ...Array.from({ length: ft }, (_, i) => [ft - 1 - i, ft]),
];
export const validScore = (l, r, ft) => Number.isInteger(l) && Number.isInteger(r) && Math.max(l, r) === ft && Math.min(l, r) >= 0 && Math.min(l, r) < ft;

// Van legalább egy rögzített fight, és mindegyiket a tesztelt (bal oldali) játékos nyerte.
const scoredFights = (fights) => (Array.isArray(fights) ? fights : []).filter((f) => f && f.opp && Number.isFinite(Number(f.l)) && Number.isFinite(Number(f.r)) && f.l != null && f.r != null);
export const wonAllFights = (fights) => { const s = scoredFights(fights); return s.length > 0 && s.every((f) => Number(f.l) > Number(f.r)); };
export const lostAllFights = (fights) => { const s = scoredFights(fights); return s.length > 0 && s.every((f) => Number(f.l) < Number(f.r)); };
// Az eredmény ellentmond a fightoknak: mindent nyert, de sikertelen, vagy mindent vesztett, de sikeres.
// Ha van önálló megjegyzés sor (pl. „eval pass"), az egy korábbi szint teljesítését jelzi, ezért a csak vesztett fightok mellett is lehet sikeres az eredmény.
const hasNoteRow = (fights) => (Array.isArray(fights) ? fights : []).some((f) => f && !String(f.opp || '').trim() && String(f.note || '').trim() && (f.l == null || f.l === '' || !Number.isFinite(Number(f.l))));
export const resultMismatch = (success, fights) => (success ? lostAllFights(fights) && !hasNoteRow(fights) : wonAllFights(fights));

export function validateHigh(b, playerName, gmLabel) {
  const tier = String(b?.tested || '');
  if (!LADDER.includes(tier) || !isHighLadder(tier)) return { error: 'A magas eredményhez HT3 vagy afeletti tier kell.' };
  if (typeof b.success !== 'boolean') return { error: 'Add meg, hogy sikeres volt-e a teszt.' };
  const allowed = fightTiers(tier);
  const fights = Array.isArray(b.fights) ? b.fights : [];
  if (!fights.length) return { error: 'Legalább egy fight vagy megjegyzés sort meg kell adni.' };
  const out = [];
  const counts = {}, noteCounts = {};
  for (const f of fights) {
    const ft = String(f?.tier || '');
    if (!allowed.includes(ft)) return { error: `Fight csak ${FIGHT_FROM} és ${tier} között vehető fel.` };
    const note = String(f?.note || '').replace(/\s+/g, ' ').trim();
    const noOpp = !String(f?.opp || '').trim();
    const noScore = !(Number.isFinite(Number(f?.l)) && Number.isFinite(Number(f?.r)) && f?.l !== '' && f?.r !== '' && f?.l != null && f?.r != null);
    if (noOpp && noScore) {
      if (!note) return { error: 'Üres sor: adj meg fightot (ellenfél + eredmény) vagy egy megjegyzést.' };
      if (note.length > NOTE_ONLY_MAX) return { error: `Az önálló megjegyzés legfeljebb ${NOTE_ONLY_MAX} karakter lehet.` };
      noteCounts[ft] = (noteCounts[ft] || 0) + 1;
      if (noteCounts[ft] > NOTE_MAX_PER_TIER) return { error: `Egy tierhez legfeljebb ${NOTE_MAX_PER_TIER} önálló megjegyzés adható.` };
      out.push({ tier: ft, opp: null, l: null, r: null, note });
      continue;
    }
    counts[ft] = (counts[ft] || 0) + 1;
    if (counts[ft] > FIGHT_MAX_PER_TIER) return { error: `Egy tierhez legfeljebb ${FIGHT_MAX_PER_TIER} fight adható meg.` };
    const opp = String(f?.opp || '').trim();
    if (!OPP_RE.test(opp)) return { error: 'Az ellenfél neve érvénytelen (3–16 karakter: betű, szám, alsóvonal).' };
    if (playerName && opp.toLowerCase() === String(playerName).toLowerCase()) return { error: 'Az ellenfél nem lehet maga a tesztelt játékos.' };
    const l = Number(f?.l), r = Number(f?.r);
    const ft4 = ftFor(gmLabel);
    if (!validScore(l, r, ft4)) return { error: `Hibás eredmény (${ft} fight, FT${ft4}): az egyik oldal pontosan ${ft4} kört nyer, a másik legfeljebb ${ft4 - 1}-et.` };
    if (note.length > FIGHT_NOTE_MAX) return { error: `A megjegyzés legfeljebb ${FIGHT_NOTE_MAX} karakter lehet.` };
    out.push({ tier: ft, opp, l, r, note });
  }
  out.sort((a, b2) => allowed.indexOf(a.tier) - allowed.indexOf(b2.tier));
  const value = { tested: tier, success: b.success, fights: out };
  // Ha az eredmény ellentmond a fightoknak (mindent nyert, de sikertelen / mindent vesztett, de sikeres), csak külön indokkal menthető.
  if (resultMismatch(b.success, out)) {
    const reason = String(b?.reason || '').replace(/\s+/g, ' ').trim();
    const what = b.success ? 'minden fightot elvesztett, ezért sikeres' : 'minden fightot megnyert, ezért sikertelen';
    if (reason.length < REASON_MIN) return { error: `A tesztelt játékos ${what} eredményt csak külön indokkal lehet rögzíteni (legalább ${REASON_MIN} karakter).` };
    if (reason.length > REASON_MAX) return { error: `Az indok legfeljebb ${REASON_MAX} karakter lehet.` };
    value.reason = reason;
  }
  return { value };
}
