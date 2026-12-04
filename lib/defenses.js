import { GAMEMODES, LADDER } from './tiers';

export const DEF_NOTE_MAX = 200;
export const baseTier = (t) => String(t || '').replace(/^R/, '');
export const defenseEligible = (t) => LADDER.indexOf(baseTier(t)) >= LADDER.indexOf('LT2');
const SNOW = /^\d{5,25}$/;
export const isSnow = (s) => SNOW.test(String(s));
export const gmByLabel = (l) => GAMEMODES.find((g) => g.label === l);

export function lastTierChange(hist, currentBase) {
  let since = null, prev = null;
  for (const h of hist || []) {
    const b = baseTier(h.tier);
    if (b !== prev) { since = Date.parse(h.at); prev = b; }
  }
  return prev === currentBase && Number.isFinite(since) ? since : null;
}

export function computeDefenses({ records, results, history, players }) {
  const groups = new Map();
  let expired = 0;
  for (const r of records) {
    const key = `${r.discord_id}|${r.gamemode}`;
    const cur = results.get(key);
    let ok = Boolean(cur) && defenseEligible(cur) && baseTier(cur) === baseTier(r.tier);
    if (ok) { const since = lastTierChange(history.get(key), baseTier(cur)); if (since !== null && Date.parse(r.created_at) < since) ok = false; }
    if (!ok) { expired++; continue; }
    let g = groups.get(key);
    if (!g) {
      const p = players.get(r.discord_id);
      g = { discord_id: r.discord_id, name: p?.mc_name || 'Ismeretlen játékos', uuid: p?.mc_uuid || null, gamemode: r.gamemode, tier: cur, count: 0, last: null, records: [] };
      groups.set(key, g);
    }
    g.count += 1;
    g.records.push({ id: r.id, at: r.created_at, by: r.created_by, note: r.note || null });
    if (!g.last || Date.parse(r.created_at) > Date.parse(g.last)) g.last = r.created_at;
  }
  const order = (l) => GAMEMODES.findIndex((g) => g.label === l);
  const rows = [...groups.values()].map((g) => ({ ...g, records: g.records.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)) }))
    .sort((a, b) => order(a.gamemode) - order(b.gamemode) || b.count - a.count || a.name.localeCompare(b.name, 'hu'));
  return { rows, expired };
}

const chunk = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
async function pageAll(build) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build().range(from, from + 999);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < 1000) return out;
  }
}

export async function loadDefenses(db) {
  const records = await pageAll(() => db.from('defenses').select('id,discord_id,gamemode,tier,note,created_by,created_at').order('id'));
  if (!records.length) return { rows: [], expired: 0 };
  const ids = [...new Set(records.map((r) => r.discord_id))];
  const results = new Map(), history = new Map(), players = new Map();
  for (const part of chunk(ids, 100)) {
    const [res, his, pl] = await Promise.all([
      pageAll(() => db.from('results').select('discord_id,gamemode,tier').in('discord_id', part).order('discord_id').order('gamemode')),
      pageAll(() => db.from('result_history').select('id,discord_id,gamemode,tier,created_at').in('discord_id', part).order('id')),
      pageAll(() => db.from('players').select('discord_id,mc_name,mc_uuid').in('discord_id', part).order('discord_id')),
    ]);
    for (const r of res) results.set(`${r.discord_id}|${r.gamemode}`, r.tier);
    for (const h of his) { const k = `${h.discord_id}|${h.gamemode}`; if (!history.has(k)) history.set(k, []); history.get(k).push({ tier: h.tier, at: h.created_at }); }
    for (const p of pl) players.set(p.discord_id, p);
  }
  for (const list of history.values()) list.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return computeDefenses({ records, results, history, players });
}

export async function resolvePlayer(db, input) {
  const s = String(input ?? '').trim().replace(/^<@!?(\d+)>$/, '$1');
  if (!s) return { error: 'Add meg a játékost (Minecraft név vagy Discord ID).' };
  const q = isSnow(s)
    ? await db.from('players').select('discord_id,mc_name,mc_uuid').eq('discord_id', s).maybeSingle()
    : await db.from('players').select('discord_id,mc_name,mc_uuid').eq('mc_name_lower', s.toLowerCase()).maybeSingle();
  if (q.error) { console.error('resolvePlayer:', q.error.message); return { error: 'Adatbázis hiba.' }; }
  if (q.data) return { discord_id: q.data.discord_id, name: q.data.mc_name, uuid: q.data.mc_uuid };
  if (isSnow(s)) return { discord_id: s, name: 'Ismeretlen játékos', uuid: null };
  return { error: 'Nincs ilyen játékos (Minecraft név vagy Discord ID).' };
}

export async function defenseTierFor(db, discordId, gamemode) {
  const { data, error } = await db.from('results').select('tier').eq('discord_id', discordId).eq('gamemode', gamemode).maybeSingle();
  if (error) { console.error('defenseTierFor:', error.message); return { error: 'Adatbázis hiba.' }; }
  if (!data) return { error: `A játékosnak nincs tierje ebben a játékmódban (${gamemode}).` };
  if (!defenseEligible(data.tier)) return { error: `Defense csak LT2-től adható, a játékos tierje itt ${data.tier}.` };
  return { tier: baseTier(data.tier) };
}
