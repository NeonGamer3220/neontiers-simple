import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { supabaseAnonKey, supabaseUrl } from './env';
import { POINTS, isTier6 } from './tiers';

async function fetchAll(db, table, cols, orders) {
  // 3 oldal egyszerre (3000 sor / kör) a soros lapozás helyett
  const out = [];
  for (let page = 0; ; page += 3) {
    const batch = await Promise.all([0, 1, 2].map((i) => {
      let q = db.from(table).select(cols);
      for (const o of orders) q = q.order(o);
      return q.range((page + i) * 1000, (page + i) * 1000 + 999);
    }));
    for (const r of batch) { if (r.error) throw r.error; out.push(...r.data); }
    if (batch[2].data.length < 1000) break;
  }
  return out;
}

const load = unstable_cache(async () => {
  const db = createClient(supabaseUrl(), supabaseAnonKey(), { auth: { persistSession: false } });
  const [board, results, bans, testers, peaks] = await Promise.all([
    fetchAll(db, 'public_leaderboard', 'mc_name,mc_uuid,points', ['mc_name']),
    fetchAll(db, 'public_results', 'mc_name,gamemode,tier', ['mc_name', 'gamemode']),
    fetchAll(db, 'public_bans', 'mc_name', ['mc_name']).catch(() => []),
    fetchAll(db, 'public_mode_testers', 'mc_name,gamemode', ['mc_name', 'gamemode']).catch(() => []),
    fetchAll(db, 'public_peaks', 'mc_name,gamemode,tier', ['mc_name', 'gamemode']).catch(() => []), // sql/public_peaks.sql; nélküle a peak a jelenlegi tier
  ]);
  const map = new Map(board.map((p) => [p.mc_name, { name: p.mc_name, uuid: /^[0-9a-f]{32}$/i.test(String(p.mc_uuid || '').replace(/-/g, '')) ? p.mc_uuid : '', points: Number(p.points), tiers: {} }]));
  for (const r of results) {
    const p = map.get(r.mc_name);
    if (p && r.tier && r.gamemode && !isTier6(r.tier)) p.tiers[String(r.gamemode).toLowerCase()] = String(r.tier);
  }
  for (const k of peaks) {
    const p = map.get(k.mc_name);
    if (!p || !k.tier || !k.gamemode) continue;
    const gm = String(k.gamemode).toLowerCase();
    const peaks = (p.peaks ||= {});
    if (!peaks[gm] || (POINTS[k.tier] || 0) > (POINTS[peaks[gm]] || 0)) peaks[gm] = String(k.tier);
  }
  for (const b of bans) { const p = map.get(b.mc_name); if (p) p.banned = true; }
  for (const t of testers) { const p = map.get(t.mc_name); if (p && t.gamemode) (p.testerModes ||= []).push(String(t.gamemode).toLowerCase()); }
  return [...map.values()].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
}, ['public-players'], { revalidate: 5, tags: ['players'] });

export const getPlayers = cache(async () => {
  if (!supabaseUrl() || !supabaseAnonKey()) return { players: [], error: 'Hiányzik a Supabase beállítás (.env).' };
  try {
    return { players: await load(), error: null };
  } catch (e) {
    console.error(e);
    return { players: [], error: 'Nem sikerült betölteni az adatokat.' };
  }
});
