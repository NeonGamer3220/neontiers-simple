// Tier visszaállítás dátumtól dátumig (manager).
// Az "igazság": a `results` tábla (jelenlegi tier) és a `result_history` (minden tier módosítás időrendben).
// Egy (játékos, játékmód) párnál a cél a `from` előtti utolsó előzmény-tier. Ha nincs ilyen, a pár "nincs korábbi" státuszt kap.
import { GAMEMODES } from './tiers';

export const ROLLBACK_SOURCE = 'rollback';
export const MAX_APPLY = 1500;
const PAGE = 1000;
const CHUNK = 100;

async function pageAll(build) {
  const out = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build().range(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < PAGE) break;
  }
  return out;
}
const chunks = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));
const key = (id, gm) => `${id}|${gm}`;
const MISSING = ['PGRST205', '42P01'];
// A tier törlés (removeTier) nem ír result_history sort, csak result_announcements-t (tier = null, old_tier = a törölt tier).
const safeAnn = (p) => p.catch((e) => { if (MISSING.includes(String(e?.code))) return []; throw e; });

export function parseRange(b) {
  const from = new Date(b?.from), to = new Date(b?.to);
  if (!Number.isFinite(+from) || !Number.isFinite(+to)) return { error: 'Add meg a kezdő és a záró dátumot.' };
  if (from >= to) return { error: 'A kezdő dátum a záró dátum előtt legyen.' };
  if (+to > Date.now() + 60000) return { error: 'A záró dátum nem lehet a jövőben.' };
  const gamemode = b?.gamemode ? GAMEMODES.find((g) => g.label === String(b.gamemode))?.label : null;
  if (b?.gamemode && !gamemode) return { error: 'Ismeretlen játékmód.' };
  return { from: from.toISOString(), to: to.toISOString(), gamemode: gamemode || null, includeFirst: Boolean(b?.includeFirst) };
}

// status: change (visszaállítható) | first (nem volt korábbi eredmény, csak includeFirst-tel) | conflict (a tartomány után is módosult) | same (már a célon áll)
export async function planRollback(db, { from, to, gamemode, includeFirst }) {
  const inRange = await pageAll(() => {
    let q = db.from('result_history').select('id,discord_id,gamemode,tier,created_at').gte('created_at', from).lte('created_at', to);
    if (gamemode) q = q.eq('gamemode', gamemode);
    return q.order('id');
  });
  const annRange = await safeAnn(pageAll(() => {
    let q = db.from('result_announcements').select('id,discord_id,gamemode,tier,old_tier,created_at').gte('created_at', from).lte('created_at', to);
    if (gamemode) q = q.eq('gamemode', gamemode);
    return q.order('id');
  }));
  const firstAnn = new Map(); // a tartomány első kiírásának "régi tierje" = az állapot a módosítás előtt
  for (const a of annRange) { const k = key(a.discord_id, a.gamemode); if (!firstAnn.has(k)) firstAnn.set(k, a.old_tier || null); }
  const pairs = new Map();
  for (const h of [...inRange, ...annRange]) {
    const k = key(h.discord_id, h.gamemode);
    const p = pairs.get(k) || { discord_id: h.discord_id, gamemode: h.gamemode, changes: 0 };
    p.changes += 1;
    pairs.set(k, p);
  }
  const ids = [...new Set([...pairs.values()].map((p) => p.discord_id))];
  const before = new Map(), later = new Set(), current = new Map(), names = new Map();

  await Promise.all(chunks(ids, CHUNK).map(async (part) => {
    const [b, a, r, pl, a2] = await Promise.all([
      pageAll(() => { let q = db.from('result_history').select('id,discord_id,gamemode,tier').in('discord_id', part).lt('created_at', from); if (gamemode) q = q.eq('gamemode', gamemode); return q.order('id'); }),
      pageAll(() => { let q = db.from('result_history').select('id,discord_id,gamemode').in('discord_id', part).gt('created_at', to); if (gamemode) q = q.eq('gamemode', gamemode); return q.order('id'); }),
      pageAll(() => { let q = db.from('results').select('discord_id,gamemode,tier').in('discord_id', part); if (gamemode) q = q.eq('gamemode', gamemode); return q.order('discord_id'); }),
      pageAll(() => db.from('players').select('discord_id,mc_name').in('discord_id', part).order('discord_id')),
      safeAnn(pageAll(() => { let q = db.from('result_announcements').select('id,discord_id,gamemode').in('discord_id', part).gt('created_at', to); if (gamemode) q = q.eq('gamemode', gamemode); return q.order('id'); })),
    ]);
    for (const x of a2) later.add(key(x.discord_id, x.gamemode));
    for (const x of b) before.set(key(x.discord_id, x.gamemode), x.tier); // id szerint növekvő: az utolsó marad
    for (const x of a) later.add(key(x.discord_id, x.gamemode));
    for (const x of r) current.set(key(x.discord_id, x.gamemode), x.tier);
    for (const x of pl) names.set(x.discord_id, x.mc_name);
  }));

  const order = (l) => GAMEMODES.findIndex((g) => g.label === l);
  const rows = [...pairs.entries()].map(([k, p]) => {
    const cur = current.get(k) || null;
    const annPrev = firstAnn.get(k) || null;
    const has = before.has(k) || Boolean(annPrev);
    const target = before.has(k) ? before.get(k) : annPrev;
    let status;
    if (later.has(k)) status = 'conflict';
    else if (cur === target) status = 'same';
    else if (!has) status = 'first';
    else status = 'change';
    return { ...p, name: names.get(p.discord_id) || 'Ismeretlen játékos', current: cur, target, status, apply: status === 'change' || (status === 'first' && includeFirst) };
  }).sort((a, b) => order(a.gamemode) - order(b.gamemode) || a.name.localeCompare(b.name, 'hu'));

  const count = (s) => rows.filter((r) => r.status === s).length;
  return {
    rows,
    summary: { events: inRange.length + annRange.length, pairs: rows.length, change: count('change'), first: count('first'), conflict: count('conflict'), same: count('same'), willApply: rows.filter((r) => r.apply).length },
  };
}

export async function applyRollback(db, plan, who) {
  const todo = plan.rows.filter((r) => r.apply);
  if (todo.length > MAX_APPLY) return { error: `Egyszerre legfeljebb ${MAX_APPLY} tier állítható vissza, szűkítsd a dátumot vagy válassz játékmódot.` };
  const now = new Date().toISOString();
  const sets = todo.filter((r) => r.target), removes = todo.filter((r) => !r.target);
  let done = 0, failed = 0;

  for (const part of chunks(sets, 200)) {
    const { error } = await db.from('results').upsert(part.map((r) => ({ discord_id: r.discord_id, gamemode: r.gamemode, tier: r.target, tester_id: who, updated_at: now })), { onConflict: 'discord_id,gamemode' });
    if (error) { console.error('rollback upsert:', error.message); failed += part.length; continue; }
    done += part.length;
    // History sor: a későbbi számítások (Defensek, következő visszaállítás) így a helyes állapotot látják. A pontokba nem számít bele (lásd lib/stats.js).
    const h = await db.from('result_history').insert(part.map((r) => ({ discord_id: r.discord_id, gamemode: r.gamemode, tier: r.target, tester_id: who, source: ROLLBACK_SOURCE })));
    if (h.error) console.error('rollback history (a result_history.source tiltja? futtasd az sql/update_tier_rollback.sql fájlt):', h.error.message);
  }
  for (const part of chunks(removes, 20)) {
    await Promise.all(part.map(async (r) => {
      const { error } = await db.from('results').delete().eq('discord_id', r.discord_id).eq('gamemode', r.gamemode);
      if (error) { console.error('rollback delete:', error.message); failed += 1; } else done += 1;
    }));
  }
  return { done, failed, removed: removes.length };
}
