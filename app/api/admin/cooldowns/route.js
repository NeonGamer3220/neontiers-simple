import { NextResponse } from 'next/server';
import { adminDb, atLeast, getSession } from '../../../../lib/admin';
import { logAudit } from '../../../../lib/audit';
import { parseDiscordId } from '../../../../lib/bans';
import { GAMEMODES } from '../../../../lib/tiers';

export const dynamic = 'force-dynamic';

const err = (error, status = 400) => NextResponse.json({ error }, { status });
const MAX_DAYS = 365;
const MISSING = ['PGRST205', '42P01'];

async function guard() {
  const s = await getSession();
  if (!s) return { res: err('Nincs jogosultság.', 401) };
  if (!atLeast(s, 'admin')) return { res: err('A cooldownt csak manager vagy admin kezelheti.', 403) };
  return { session: s };
}

const gmOf = (v) => GAMEMODES.find((g) => g.slug === String(v || '').toLowerCase() || g.label === v);

export async function GET(req) {
  const g = await guard();
  if (g.res) return g.res;
  const db = adminDb();
  const raw = new URL(req.url).searchParams.get('discord_id');
  const nowIso = new Date().toISOString();
  let q = db.from('cooldowns').select('discord_id,gamemode,available_at').gt('available_at', nowIso).order('available_at').limit(300);
  if (raw) {
    const id = parseDiscordId(raw);
    if (!id) return err('Hibás Discord ID.');
    q = q.eq('discord_id', id);
  }
  const { data, error } = await q;
  if (error) return err(MISSING.includes(String(error.code)) ? 'A cooldowns tábla nem érhető el.' : 'Adatbázis hiba.', 500);
  const ids = [...new Set(data.map((c) => c.discord_id))];
  const names = {};
  if (ids.length) {
    const pl = await db.from('players').select('discord_id,mc_name,mc_uuid').in('discord_id', ids);
    for (const p of pl.data || []) names[p.discord_id] = p;
  }
  return NextResponse.json({ cooldowns: data.map((c) => ({ ...c, mc_name: names[c.discord_id]?.mc_name || null, mc_uuid: names[c.discord_id]?.mc_uuid || null })) });
}

export async function POST(req) {
  const g = await guard();
  if (g.res) return g.res;
  const b = await req.json().catch(() => null);
  const id = parseDiscordId(b?.discord_id);
  if (!b || !id) return err('Hibás kérés: érvénytelen Discord ID.');
  const all = b.gamemode === 'all';
  const gm = all ? null : gmOf(b.gamemode);
  if (!all && !gm) return err('Ismeretlen játékmód.');
  const labels = all ? GAMEMODES.map((x) => x.label) : [gm.label];
  const db = adminDb();
  const who = g.session.displayName || g.session.username;
  const gmText = all ? 'Minden játékmód' : gm.label;
  const pl = await db.from('players').select('mc_name').eq('discord_id', id).maybeSingle();
  const mcName = pl.data?.mc_name || null;

  if (b.action === 'reset') {
    const nowIso = new Date().toISOString();
    let pq = db.from('cooldowns').select('available_at').eq('discord_id', id).gt('available_at', nowIso).order('available_at', { ascending: false }).limit(1);
    if (!all) pq = pq.eq('gamemode', gm.label);
    const prevUntil = (await pq).data?.[0]?.available_at || null;
    let q = db.from('cooldowns').delete().eq('discord_id', id);
    q = all ? q : q.eq('gamemode', gm.label);
    const { error } = await q;
    if (error) { console.error(error); return err('Nem sikerült a cooldown törlése.', 500); }
    console.log(`cooldown reset: ${who} -> ${id} (${all ? 'mind' : gm.label})`);
    await logAudit(db, who, 'cooldownok', 'cd_reset', { discord_id: id, mc_name: mcName, gamemode: gmText, prevUntil });
    return NextResponse.json({ ok: true });
  }

  if (b.action === 'set') {
    let at;
    if (b.until) {
      const t = Date.parse(String(b.until));
      if (!Number.isFinite(t)) return err('Érvénytelen időpont.');
      at = t;
    } else {
      const days = Number(b.days);
      if (!Number.isFinite(days) || days <= 0) return err('Add meg a napok számát (pozitív szám).');
      if (days > MAX_DAYS) return err(`Legfeljebb ${MAX_DAYS} napos cooldown állítható be.`);
      at = Date.now() + days * 86400000;
    }
    if (at <= Date.now()) return err('A cooldown lejárata nem lehet múltbeli időpont (törléshez használd a resetet).');
    if (at > Date.now() + MAX_DAYS * 86400000) return err(`Legfeljebb ${MAX_DAYS} napos cooldown állítható be.`);
    const rows = labels.map((gamemode) => ({ discord_id: id, gamemode, available_at: new Date(at).toISOString(), notified_at: null }));
    const { error } = await db.from('cooldowns').upsert(rows, { onConflict: 'discord_id,gamemode' });
    if (error) { console.error(error); return err('Nem sikerült a cooldown mentése.', 500); }
    console.log(`cooldown set: ${who} -> ${id} (${all ? 'mind' : gm.label}) until ${new Date(at).toISOString()}`);
    await logAudit(db, who, 'cooldownok', 'cd_set', { discord_id: id, mc_name: mcName, gamemode: gmText, until: new Date(at).toISOString(), days: b.until ? Math.max(1, Math.round((at - Date.now()) / 86400000)) : Number(b.days) });
    return NextResponse.json({ ok: true, available_at: new Date(at).toISOString() });
  }
  return err('Ismeretlen művelet.');
}
