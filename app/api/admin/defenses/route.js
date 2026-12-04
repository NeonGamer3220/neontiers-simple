import { NextResponse } from 'next/server';
import { adminDb, atLeast, getSession } from '../../../../lib/admin';
import { logAudit } from '../../../../lib/audit';
import { DEF_NOTE_MAX, defenseTierFor, gmByLabel, loadDefenses, resolvePlayer } from '../../../../lib/defenses';

export const dynamic = 'force-dynamic';

const err = (error, status = 400) => NextResponse.json({ error }, { status });
const MISSING = ['PGRST205', '42P01'];
const MISSING_MSG = 'A Defensek táblája hiányzik: futtasd le az sql/update_docs_defenses.sql fájlt a Supabase SQL Editorban.';
const dbFail = (e) => { console.error('defenses:', e?.message || e); return err(MISSING.includes(String(e?.code)) ? MISSING_MSG : 'Adatbázis hiba.', 500); };

export async function GET() {
  const s = await getSession();
  if (!s) return err('Nincs jogosultság.', 401);
  try {
    return NextResponse.json(await loadDefenses(adminDb()));
  } catch (e) {
    return dbFail(e);
  }
}

async function nameOf(db, id) {
  const { data } = await db.from('players').select('mc_name').eq('discord_id', id).maybeSingle();
  return data?.mc_name || 'Ismeretlen játékos';
}

export async function POST(req) {
  const s = await getSession();
  if (!s) return err('Nincs jogosultság.', 401);
  if (!atLeast(s, 'admin')) return err('Defense-t csak a vezetőség (manager vagy admin) kezelhet.', 403);
  const b = await req.json().catch(() => null);
  if (!b) return err('Hibás kérés.');
  const db = adminDb();
  const me = s.displayName;

  if (b.action === 'add') {
    const gm = gmByLabel(String(b.gamemode));
    if (!gm) return err('Ismeretlen játékmód.');
    const p = await resolvePlayer(db, b.player);
    if (p.error) return err(p.error);
    const t = await defenseTierFor(db, p.discord_id, gm.label);
    if (t.error) return err(t.error);
    const note = String(b.note || '').trim().slice(0, DEF_NOTE_MAX);
    const { error } = await db.from('defenses').insert({ discord_id: p.discord_id, gamemode: gm.label, tier: t.tier, note: note || null, created_by: me });
    if (error) return dbFail(error);
    await logAudit(db, me, 'defensek', 'def_add', { discord_id: p.discord_id, name: p.name, gamemode: gm.label, tier: t.tier, note });
    return NextResponse.json({ ok: true });
  }

  const id = Number(b.id);
  if (!['delete', 'move'].includes(b.action)) return err('Ismeretlen művelet.');
  if (!Number.isInteger(id) || id < 1) return err('Hibás azonosító.');
  const { data: rec, error: re } = await db.from('defenses').select('*').eq('id', id).maybeSingle();
  if (re) return dbFail(re);
  if (!rec) return err('Ez a defense már nem létezik.', 404);
  const from = { discord_id: rec.discord_id, name: await nameOf(db, rec.discord_id), gamemode: rec.gamemode, tier: rec.tier };

  if (b.action === 'delete') {
    const { error } = await db.from('defenses').delete().eq('id', id);
    if (error) return dbFail(error);
    await logAudit(db, me, 'defensek', 'def_delete', { ...from, note: rec.note || '' });
    return NextResponse.json({ ok: true });
  }

  const gm = b.gamemode ? gmByLabel(String(b.gamemode)) : gmByLabel(rec.gamemode);
  if (!gm) return err('Ismeretlen játékmód.');
  let to = { discord_id: rec.discord_id, name: from.name };
  if (String(b.player || '').trim()) {
    const p = await resolvePlayer(db, b.player);
    if (p.error) return err(p.error);
    to = p;
  }
  if (to.discord_id === rec.discord_id && gm.label === rec.gamemode) return err('Nincs változás: válassz másik játékost vagy játékmódot.');
  const t = await defenseTierFor(db, to.discord_id, gm.label);
  if (t.error) return err(t.error);
  const { error } = await db.from('defenses').update({ discord_id: to.discord_id, gamemode: gm.label, tier: t.tier, created_at: new Date().toISOString() }).eq('id', id);
  if (error) return dbFail(error);
  await logAudit(db, me, 'defensek', 'def_move', { from, to: { discord_id: to.discord_id, name: to.name, gamemode: gm.label, tier: t.tier }, note: rec.note || '' });
  return NextResponse.json({ ok: true });
}
