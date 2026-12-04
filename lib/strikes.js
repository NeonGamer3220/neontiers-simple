import { LADDER } from './tiers.js';

// Strike rendszer (LT3-tól, játékmódonként). HT1-en nincs strike.
//  • A kipörgetett védőt a bot 24 óránként pingeli, ha nem válaszol a ticketben; a 3. alkalommal automatikus újrapörgetés és +1 strike.
//  • Strike jár akkor is, ha alacsonyabb tierből induló kihívó ellen kikap.
//  • Minden strike a megszerzésétől 6 hónap után lejár. Sikeres védés (győzelem alacsonyabb tierből induló kihívó ellen) levesz 1 aktív strike-ot.
//  • 3 aktív strike = demote egy tierrel (a bot végzi), utána a 3 strike elhasználódik. A játékos minden változásról DM-et kap.
export const STRIKE_TIERS = ['LT3', 'HT3', 'LT2', 'HT2', 'LT1'];
export const isStrikeTier = (t) => STRIKE_TIERS.includes(t);
export const tierRank = (t) => LADDER.indexOf(t);

export const CONFIG_DEFS = [
  { key: 'remind_hours', label: 'Emlékeztető (ping) gyakorisága a ticketben (óra)', def: 24, min: 1, max: 168 },
  { key: 'remind_limit', label: 'Ennyiedik alkalommal jár a strike és az újrapörgetés', def: 3, min: 2, max: 10 },
  { key: 'expire_months', label: 'Strike lejárata (hónap)', def: 6, min: 1, max: 36 },
  { key: 'threshold', label: 'Aktív strike-ok száma a demotehoz', def: 3, min: 1, max: 10 },
];
export const configDefaults = () => Object.fromEntries(CONFIG_DEFS.map((d) => [d.key, d.def]));
export function mergeConfig(rows) {
  const out = configDefaults();
  for (const r of rows || []) if (r?.key in out && Number.isInteger(Number(r.value)) && Number(r.value) > 0) out[r.key] = Number(r.value);
  return out;
}
export function validateConfig(input) {
  if (!input || typeof input !== 'object') return { error: 'Hibás kérés.' };
  const value = {};
  for (const d of CONFIG_DEFS) {
    const n = Number(String(input[d.key]).replace(',', '.'));
    if (!Number.isInteger(n) || n < d.min || n > d.max) return { error: `${d.label}: ${d.min} és ${d.max} közötti egész szám kell.` };
    value[d.key] = n;
  }
  return { value };
}

export const REASONS = { no_reply: 'Nem válaszolt a ticketben (3. emlékeztető után újrapörgetve)', lost_lower: 'Vereség alacsonyabb tierből induló kihívó ellen', manual: 'Kézi (staff)' };
export const STATUSES = { active: 'Aktív', expired: 'Lejárt', removed: 'Levéve', used: 'Elhasználva (demote)' };

// Magas eredmény fightjaiból a védők (ellenfelek) kimenetele. fights: { opp, l, r } (l a kihívó, r a védő köre).
// Csak akkor számít, ha a kihívó a teszt előtti tierje alacsonyabb a védőénél. Védőnként egyszer: a vereség a győzelmet felülírja.
export function fightStrikeOutcomes({ fights, prevTier, tierOf }) {
  const chal = tierRank(prevTier);
  const out = new Map();
  for (const f of Array.isArray(fights) ? fights : []) {
    if (!f?.opp || f.l == null || f.r == null) continue;
    const l = Number(f.l), r = Number(f.r);
    if (!Number.isFinite(l) || !Number.isFinite(r) || l === r) continue;
    const key = String(f.opp).toLowerCase();
    const tier = tierOf(key);
    if (!isStrikeTier(tier) || !(chal < tierRank(tier))) continue;
    const outcome = l > r ? 'strike' : 'defense';
    const cur = out.get(key);
    if (!cur || outcome === 'strike') out.set(key, { opp: f.opp, key, tier, outcome });
  }
  return [...out.values()];
}

const MISSING = ['PGRST205', '42P01', 'PGRST202', '42883'];
export const isMissing = (e) => Boolean(e) && MISSING.includes(String(e.code));

// A magas eredmény fightjai alapján strike / védés. A demotet és a DM-eket a bot végzi a strike_notices sorból.
// Sosem dob hibát (az eredmény mentését nem akadályozza).
export async function applyFightStrikes(db, { gm, fights, prevTier, actor, ref }) {
  try {
    const names = [...new Set((fights || []).filter((f) => f?.opp).map((f) => String(f.opp).toLowerCase()))];
    if (!names.length) return [];
    const pl = await db.from('players').select('discord_id,mc_name,mc_name_lower').in('mc_name_lower', names);
    const byName = new Map((pl.data || []).map((p) => [p.mc_name_lower, p]));
    if (!byName.size) return [];
    const rs = await db.from('results').select('discord_id,tier').eq('gamemode', gm).in('discord_id', [...byName.values()].map((p) => p.discord_id));
    const tierById = new Map((rs.data || []).map((r) => [r.discord_id, r.tier]));
    const outcomes = fightStrikeOutcomes({ fights, prevTier, tierOf: (n) => tierById.get(byName.get(n)?.discord_id) });
    const out = [];
    for (const o of outcomes) {
      const p = byName.get(o.key);
      const res = o.outcome === 'strike'
        ? await db.rpc('strike_add', { p_discord_id: p.discord_id, p_gamemode: gm, p_reason: 'lost_lower', p_note: 'Vereség alacsonyabb tierből induló kihívó ellen', p_ref: ref, p_actor: actor })
        : await db.rpc('strike_defense', { p_discord_id: p.discord_id, p_gamemode: gm, p_ref: ref, p_actor: actor });
      if (res.error) { if (!isMissing(res.error)) console.error('strike:', res.error.message); continue; }
      if (res.data == null) continue;
      out.push({ name: p.mc_name, outcome: o.outcome, result: res.data });
    }
    return out;
  } catch (e) {
    console.error('applyFightStrikes:', e?.message || e);
    return [];
  }
}
