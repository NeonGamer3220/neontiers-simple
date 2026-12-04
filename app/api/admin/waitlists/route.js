import { NextResponse } from 'next/server';
import { adminDb, getSession } from '../../../../lib/admin';
import { GAMEMODES } from '../../../../lib/tiers';

export const dynamic = 'force-dynamic';

// Csak a nyitott várólisták (a bot `queues.active = true` sorai) és a bennük várakozók, belépési sorrendben.
export async function GET() {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: 'Nincs jogosultság.' }, { status: 401 });
  const db = adminDb();
  const qs = await db.from('queues').select('channel_id,gamemode,opened_by,opens_at').eq('active', true);
  if (qs.error) { console.error(qs.error); return NextResponse.json({ error: 'A várólisták nem tölthetők be.' }, { status: 500 }); }
  const nowIso = new Date().toISOString();
  const queues = (qs.data || []).filter((q) => !q.opens_at || q.opens_at <= nowIso); // csak a már megnyitott (nyitott) várólisták
  const ids = queues.map((q) => q.channel_id);
  const en = ids.length ? await db.from('queue_entries').select('channel_id,discord_id,joined_at').in('channel_id', ids).order('joined_at').order('id') : { data: [] };
  if (en.error) { console.error(en.error); return NextResponse.json({ error: 'A várólisták nem tölthetők be.' }, { status: 500 }); }
  const entries = en.data || [];
  const dids = [...new Set([...entries.map((e) => e.discord_id), ...queues.map((q) => q.opened_by).filter(Boolean)])];
  const gms = [...new Set(queues.map((q) => q.gamemode))];
  const [pl, st, rs] = dids.length
    ? await Promise.all([
      db.from('players').select('discord_id,mc_name,mc_uuid').in('discord_id', dids),
      db.from('staff').select('discord_id,name').in('discord_id', dids),
      // a várakozók jelenlegi tierje abban a játékmódban, amelynek a várólistáján állnak (a tesztelő ebből látja, kit mivel teszteljen)
      db.from('results').select('discord_id,gamemode,tier').in('discord_id', dids).in('gamemode', gms),
    ])
    : [{ data: [] }, { data: [] }, { data: [] }];
  const tiers = new Map((rs.data || []).map((r) => [`${r.discord_id}|${r.gamemode}`, r.tier]));
  const players = Object.fromEntries((pl.data || []).map((p) => [p.discord_id, p]));
  const staff = Object.fromEntries((st.data || []).map((x) => [x.discord_id, x.name]));
  const order = (g) => GAMEMODES.findIndex((x) => x.label === g);
  const lists = queues.map((q) => {
    const gm = GAMEMODES.find((g) => g.label === q.gamemode);
    return {
      slug: gm?.slug || String(q.gamemode).toLowerCase(), label: q.gamemode,
      openedBy: q.opened_by ? staff[q.opened_by] || players[q.opened_by]?.mc_name || 'Ismeretlen' : null,
      opensAt: q.opens_at,
      entries: entries.filter((e) => e.channel_id === q.channel_id).map((e) => ({ id: e.discord_id, name: players[e.discord_id]?.mc_name || null, uuid: players[e.discord_id]?.mc_uuid || null, tier: tiers.get(`${e.discord_id}|${q.gamemode}`) || null, joinedAt: e.joined_at })),
    };
  }).sort((a, b) => order(a.label) - order(b.label));
  return NextResponse.json({ lists });
}
