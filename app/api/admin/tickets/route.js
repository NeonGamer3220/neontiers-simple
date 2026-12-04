import { NextResponse } from 'next/server';
import { adminDb, canControl, getStaffSession } from '../../../../lib/admin';
import { logAudit } from '../../../../lib/audit';
import { listTickets } from '../../../../lib/tickets';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getStaffSession();
  if (!session) return NextResponse.json({ error: 'Nincs jogosultság.' }, { status: 401 });
  try {
    return NextResponse.json(await listTickets(session));
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: 'Adatbázis hiba.' }, { status: 500 });
  }
}

// Ticket törlése az adatbázisból (csak manager): a már nem létező Discord csatornájú ticketek eltüntetésére.
export async function DELETE(req) {
  const session = await getStaffSession();
  if (!session) return NextResponse.json({ error: 'Nincs jogosultság.' }, { status: 401 });
  if (!canControl(session)) return NextResponse.json({ error: 'Ticketet csak a manager törölhet.' }, { status: 403 });
  const b = await req.json().catch(() => null);
  const id = String(b?.id || '');
  if (!/^\d{5,25}$/.test(id)) return NextResponse.json({ error: 'Hibás azonosító.' }, { status: 400 });
  try {
    const db = adminDb();
    const { data: t, error: te } = await db.from('tickets').select('channel_id,type,mc_name,player_name,subject,status').eq('channel_id', id).maybeSingle();
    if (te) throw te;
    if (!t) return NextResponse.json({ error: 'A ticket nem található (lehet, hogy már törölték).' }, { status: 404 });
    const { error } = await db.from('tickets').delete().eq('channel_id', id);
    if (error) throw error;
    await logAudit(db, session.displayName, 'ticketek', 'ticket_delete', { channel_id: id, type: t.type, name: t.mc_name || t.player_name || null, subject: t.subject || null, status: t.status });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: 'A ticket törlése nem sikerült (adatbázis hiba).' }, { status: 500 });
  }
}
