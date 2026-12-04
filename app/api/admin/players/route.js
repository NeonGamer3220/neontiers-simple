import { NextResponse } from 'next/server';
import { adminDb, isAdmin } from '../../../../lib/admin';
import { BAN_BUCKET, parseDiscordId } from '../../../../lib/bans';
import { dc, discordConfigured, guildId } from '../../../../lib/discord';

export const dynamic = 'force-dynamic';

const avatarUrl = (u) => (u?.avatar
  ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=64`
  : `https://cdn.discordapp.com/embed/avatars/${u?.id ? Number((BigInt(u.id) >> BigInt(22)) % BigInt(6)) : 0}.png`);

async function discordLookup(q) {
  const id = parseDiscordId(q);
  const out = new Map();
  if (!discordConfigured()) { if (id) out.set(id, { name: null, avatar: null }); return { members: out, configured: false }; }
  try {
    if (id) {
      const r = await dc('GET', `/guilds/${guildId()}/members/${id}`);
      const u = r.status === 200 ? r.data?.user : null;
      out.set(id, { name: u ? r.data.nick || u.global_name || u.username : null, avatar: u ? avatarUrl(u) : null });
    } else {
      const r = await dc('GET', `/guilds/${guildId()}/members/search?query=${encodeURIComponent(q)}&limit=10`);
      if (r.status === 200 && Array.isArray(r.data)) for (const m of r.data) if (m.user && !m.user.bot) out.set(String(m.user.id), { name: m.nick || m.user.global_name || m.user.username, avatar: avatarUrl(m.user) });
    }
  } catch (e) { console.error('discord lookup:', e?.message); }
  return { members: out, configured: true };
}

export async function GET(req) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Nincs jogosultság.' }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const m = sp.get('mode');
  const mode = m === 'discord' ? 'discord' : m === 'all' ? 'all' : 'mc';
  const q = (sp.get('q') || '').trim().replace(/[%_,()]/g, '').slice(0, 40);
  const db = adminDb();

  const byId = new Map();
  let members = new Map();

  if (mode === 'mc' || mode === 'all') {
    let pq = db.from('players').select('discord_id,mc_name,mc_uuid,linked_at').order('linked_at', { ascending: false }).limit(30);
    if (q) pq = pq.ilike('mc_name', `%${q}%`);
    const r = await pq;
    if (r.error) return NextResponse.json({ error: 'Adatbázis hiba.' }, { status: 500 });
    for (const p of r.data) byId.set(p.discord_id, p);
  }
  if (mode === 'discord' || mode === 'all') {
    if (!q) return NextResponse.json({ players: [], bansReady: true });
    const found = await discordLookup(q);
    if (!found.configured && mode === 'discord') return NextResponse.json({ error: 'A Discord név szerinti kereséshez a DISCORD_BOT_TOKEN és a DISCORD_GUILD_ID szükséges. Addig Discord ID-val tudsz keresni.' }, { status: 503 });
    members = found.members;
    const ids = [...members.keys()].filter((id) => !byId.has(id));
    if (ids.length) {
      const r = await db.from('players').select('discord_id,mc_name,mc_uuid,linked_at').in('discord_id', ids);
      if (r.error) return NextResponse.json({ error: 'Adatbázis hiba.' }, { status: 500 });
      for (const p of r.data) byId.set(p.discord_id, p);
    }
  }
  const players = [...byId.values()];

  const linked = new Set(players.map((p) => p.discord_id));
  const rows = [
    ...players.map((p) => ({ ...p, linked: true })),
    ...[...members.keys()].filter((id) => !linked.has(id)).map((id) => ({ discord_id: id, mc_name: null, mc_uuid: null, linked: false })),
  ];
  const ids = rows.map((p) => p.discord_id);

  const BAN_COLS = 'discord_id,reason,duration_key,expires_at,banned_by,created_at';
  const fetchBans = async () => {
    const sel = (cols) => db.from('bans').select(cols).in('discord_id', ids).eq('active', true).order('created_at', { ascending: false });
    const withImages = await sel(`${BAN_COLS},images`);
    return withImages.error ? sel(BAN_COLS) : withImages;
  };
  const [{ data: results }, bansRes] = ids.length
    ? await Promise.all([db.from('results').select('discord_id,gamemode,tier').in('discord_id', ids), fetchBans()])
    : [{ data: [] }, { data: [] }];

  const bansReady = !bansRes.error;
  const nowIso = new Date().toISOString();
  const bans = new Map();
  for (const b of bansRes.data || []) if ((!b.expires_at || b.expires_at > nowIso) && !bans.has(b.discord_id)) {
    bans.set(b.discord_id, { ...b, image_paths: b.images || [], images: (b.images || []).map((p) => db.storage.from(BAN_BUCKET).getPublicUrl(p).data.publicUrl) });
  }

  const out = rows.map((p) => ({
    ...p,
    discord_name: members.get(p.discord_id)?.name || null,
    discord_avatar: members.get(p.discord_id)?.avatar || null,
    tiers: Object.fromEntries((results || []).filter((r) => r.discord_id === p.discord_id).map((r) => [r.gamemode, r.tier])),
    ban: bans.get(p.discord_id) || null,
  }));
  return NextResponse.json({ players: out, bansReady });
}
