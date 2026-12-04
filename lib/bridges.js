import { GAMEMODES } from './tiers';
import { isSnow, resolvePlayer } from './defenses';
import { fightBridgeOutcomes } from './bridgeRules';
import { logAudit } from './audit';

// Bridge: az azonos tierű védő kapja, ha legyőzi a kihívót tiergap nélkül (LT3-nál elég a győzelem). Egyszeri, játékmódonként egy aktív.
// A bot adja ki automatikusan (cogs/tiers/stages.py); itt a regulátorok látják és kézzel is kezelhetik (sql/bridges.sql).
export const BRIDGE_NOTE_MAX = 200;
export const BRIDGE_STATUS = { active: 'Aktív', used: 'Felhasználva', revoked: 'Visszavonva' };
export { resolvePlayer, isSnow };
export { azonosVerdict, fightBridgeOutcomes, gapScore, GAP_SCORE } from './bridgeRules';
export const gmByLabel = (l) => GAMEMODES.find((g) => g.label === l);
export const bridgeTierOk = (t) => /^(LT3|HT3|LT2|HT2|LT1|HT1)$/.test(String(t || '').replace(/^R/, ''));

async function pageAll(build) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build().range(from, from + 999);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < 1000) return out;
  }
}

const chunk = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };

// A bridge-ek a játékos nevével és a jelenlegi tierjével (ha a tier megváltozott, az aktív bridge nem használható fel).
export async function loadBridges(db) {
  const rows = await pageAll(() => db.from('bridges').select('*').order('id', { ascending: false }));
  if (!rows.length) return { rows: [] };
  const ids = [...new Set(rows.map((r) => r.discord_id))];
  const players = new Map();
  const tiers = new Map();
  for (const part of chunk(ids, 100)) {
    const [pl, res] = await Promise.all([
      pageAll(() => db.from('players').select('discord_id,mc_name,mc_uuid').in('discord_id', part).order('discord_id')),
      pageAll(() => db.from('results').select('discord_id,gamemode,tier').in('discord_id', part).order('discord_id').order('gamemode')),
    ]);
    for (const p of pl) players.set(p.discord_id, p);
    for (const r of res) tiers.set(`${r.discord_id}|${r.gamemode}`, r.tier);
  }
  return {
    rows: rows.map((r) => {
      const p = players.get(r.discord_id);
      const cur = tiers.get(`${r.discord_id}|${r.gamemode}`) || null;
      return { ...r, name: p?.mc_name || 'Ismeretlen játékos', uuid: p?.mc_uuid || null, currentTier: cur, stale: r.status === 'active' && cur !== r.tier };
    }),
  };
}

// Bridge kiadása a magas eredmény fightjai alapján. Játékmódonként egy aktív bridge lehet (a második nem jön létre). Sosem dob hibát.
export async function applyFightBridges(db, { gm, fights, prevTier, challenger, actor, ref }) {
  try {
    const names = [...new Set((fights || []).filter((f) => f?.opp).map((f) => String(f.opp).toLowerCase()))];
    if (!names.length || !prevTier) return [];
    const pl = await db.from('players').select('discord_id,mc_name,mc_name_lower').in('mc_name_lower', names);
    const byName = new Map((pl.data || []).map((p) => [p.mc_name_lower, p]));
    if (!byName.size) return [];
    const rs = await db.from('results').select('discord_id,tier').eq('gamemode', gm).in('discord_id', [...byName.values()].map((p) => p.discord_id));
    const tierById = new Map((rs.data || []).map((r) => [r.discord_id, r.tier]));
    const out = [];
    for (const o of fightBridgeOutcomes({ gm, fights, prevTier, tierOf: (n) => tierById.get(byName.get(n)?.discord_id) })) {
      const p = byName.get(o.key);
      if (p.discord_id === challenger?.discord_id) continue;
      const { error } = await db.from('bridges').insert({ discord_id: p.discord_id, gamemode: gm, tier: o.tier, source: 'auto', ref, challenger_id: challenger?.discord_id || null, challenger_name: challenger?.name || null, score: o.score, created_by: actor });
      if (error) { if (String(error.code) !== '23505' && !['PGRST205', '42P01'].includes(String(error.code))) console.error('bridge:', error.message); continue; }
      await logAudit(db, actor, 'bridgek', 'bridge_add', { discord_id: p.discord_id, name: p.mc_name, gamemode: gm, tier: o.tier, challenger: challenger?.name, score: o.score });
      out.push({ name: p.mc_name, tier: o.tier });
    }
    return out;
  } catch (e) {
    console.error('applyFightBridges:', e?.message || e);
    return [];
  }
}
