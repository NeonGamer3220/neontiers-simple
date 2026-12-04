import { NextResponse } from 'next/server';
import { adminDb, atLeast, getSession } from '../../../../lib/admin';
import { logAudit } from '../../../../lib/audit';
import { BRIDGE_NOTE_MAX, bridgeTierOk, gmByLabel, loadBridges, resolvePlayer } from '../../../../lib/bridges';

export const dynamic = 'force-dynamic';

const err = (error, status = 400) => NextResponse.json({ error }, { status });
const MISSING = ['PGRST205', '42P01'];
const MISSING_MSG = 'A Bridgek táblája hiányzik: futtasd le az sql/bridges.sql fájlt a Supabase SQL Editorban.';
const dbFail = (e) => { console.error('bridges:', e?.message || e); return err(MISSING.includes(String(e?.code)) ? MISSING_MSG : 'Adatbázis hiba.', 500); };

export async function GET() {
  const s = await getSession();
  if (!s) return err('Nincs jogosultság.', 401);
  if (!atLeast(s, 'regulator')) return err('A Bridgek oldalt csak regulátor vagy magasabb szerepkör láthatja.', 403);
  try {
    return NextResponse.json(await loadBridges(adminDb()));
  } catch (e) {
    return dbFail(e);
  }
}

export async function POST(req) {
  const s = await getSession();
  if (!s) return err('Nincs jogosultság.', 401);
  if (!atLeast(s, 'regulator')) return err('Bridge-et csak regulátor vagy magasabb szerepkör kezelhet.', 403);
  const b = await req.json().catch(() => null);
  if (!b) return err('Hibás kérés.');
  const db = adminDb();
  const me = s.displayName;

  if (b.action === 'add') {
    const gm = gmByLabel(String(b.gamemode));
    if (!gm) return err('Ismeretlen játékmód.');
    const p = await resolvePlayer(db, b.player);
    if (p.error) return err(p.error);
    if (p.discord_id === s.discordId) return err('Saját magadnak nem adhatsz bridge-et.', 403);
    const { data: res, error: re } = await db.from('results').select('tier').eq('discord_id', p.discord_id).eq('gamemode', gm.label).maybeSingle();
    if (re) return dbFail(re);
    if (!res) return err(`A játékosnak nincs tierje ebben a játékmódban (${gm.label}).`);
    if (!bridgeTierOk(res.tier)) return err(`Bridge csak LT3-tól adható, a játékos tierje itt ${res.tier}.`);
    const note = String(b.note || '').trim().slice(0, BRIDGE_NOTE_MAX);
    const { error } = await db.from('bridges').insert({ discord_id: p.discord_id, gamemode: gm.label, tier: res.tier, source: 'manual', note: note || null, created_by: me });
    if (error) {
      if (String(error.code) === '23505') return err('Ennek a játékosnak már van aktív bridge-e ebben a játékmódban.');
      return dbFail(error);
    }
    await logAudit(db, me, 'bridgek', 'bridge_add', { discord_id: p.discord_id, name: p.name, gamemode: gm.label, tier: res.tier, note, manual: true });
    return NextResponse.json({ ok: true });
  }

  if (b.action === 'revoke') {
    const id = Number(b.id);
    if (!Number.isInteger(id) || id < 1) return err('Hibás azonosító.');
    const { data: rec, error: re } = await db.from('bridges').select('*').eq('id', id).maybeSingle();
    if (re) return dbFail(re);
    if (!rec) return err('Ez a bridge már nem létezik.', 404);
    if (rec.status !== 'active') return err('Csak aktív bridge vonható vissza.');
    const { data: upd, error } = await db.from('bridges').update({ status: 'revoked', ended_by: me }).eq('id', id).eq('status', 'active').select('id');
    if (error) return dbFail(error);
    if (!upd?.length) return err('Ezt a bridge-et közben felhasználták vagy visszavonták.');
    const { data: p } = await db.from('players').select('mc_name').eq('discord_id', rec.discord_id).maybeSingle();
    await logAudit(db, me, 'bridgek', 'bridge_revoke', { discord_id: rec.discord_id, name: p?.mc_name || 'Ismeretlen játékos', gamemode: rec.gamemode, tier: rec.tier, note: rec.note || '' });
    return NextResponse.json({ ok: true });
  }

  return err('Ismeretlen művelet.');
}
