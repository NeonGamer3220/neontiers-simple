import { NextResponse } from 'next/server';
import { adminDb, canControl, getSession } from '../../../../lib/admin';
import { logAudit } from '../../../../lib/audit';
import { collect } from '../../../../lib/system';

export const dynamic = 'force-dynamic';
const err = (error, status = 400) => NextResponse.json({ error }, { status });

async function guard() {
  const s = await getSession();
  if (!s) return { res: err('Nincs jogosultság.', 401) };
  if (!canControl(s)) return { res: err('A Rendszer oldalt csak a manager használhatja.', 403) };
  return { s };
}

export async function GET(req) {
  const g = await guard();
  if (g.res) return g.res;
  try {
    return NextResponse.json(await collect({ host: req.headers.get('host') }), { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('system:', e?.message || e);
    return err('A rendszer adatai nem tölthetők be.', 500);
  }
}

export async function POST(req) {
  const g = await guard();
  if (g.res) return g.res;
  const b = await req.json().catch(() => null);
  if (b?.action !== 'resolve' || !Number.isInteger(b.id)) return err('Ismeretlen művelet.');
  const db = adminDb();
  const { data, error } = await db.from('system_incidents').update({ resolved_at: new Date().toISOString(), resolved_by: g.s.displayName }).eq('id', b.id).is('resolved_at', null).select('id,kind,title').maybeSingle();
  if (error) return err('Nem sikerült lezárni.', 500);
  if (!data) return err('Ez az üzemzavar már le van zárva.', 409);
  await logAudit(db, g.s.displayName, 'rendszer', 'incident_resolve', { id: data.id, kind: data.kind, title: data.title });
  return NextResponse.json({ ok: true });
}
