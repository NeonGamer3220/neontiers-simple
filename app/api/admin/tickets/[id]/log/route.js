import { NextResponse } from 'next/server';
import { adminDb, atLeast, closedDays, getSession } from '../../../../../../lib/admin';
import { canSeeType } from '../../../../../../lib/tickets';

export const dynamic = 'force-dynamic';

export async function GET(_req, { params }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Nincs jogosultság.' }, { status: 401 });
  const { id } = await params;
  if (!/^\d{5,25}$/.test(String(id))) return NextResponse.json({ error: 'Hibás azonosító.' }, { status: 400 });
  try {
    const db = adminDb();
    const { data: t, error: te } = await db.from('tickets').select('status,type,subject,closed_at').eq('channel_id', id).maybeSingle();
    if (te) throw te;
    if (!t || t.status !== 'closed') return NextResponse.json({ error: 'A napló csak lezárt tickethez érhető el.' }, { status: 404 });
    if (!canSeeType(session, t.type)) return NextResponse.json({ error: 'Ehhez a ticket típushoz nincs jogosultságod.' }, { status: 403 });
    const since = Date.now() - closedDays(session) * 86400000;
    if (!t.closed_at || new Date(t.closed_at).getTime() < since) return NextResponse.json({ error: 'Ez a ticket már kívül esik a megtekinthető időszakon.' }, { status: 404 });
    if (String(t.subject || '').startsWith('Staff jelentkezés') && !atLeast(session, 'admin')) {
      return NextResponse.json({ error: 'Az interjú ticketek naplóját csak manager vagy admin láthatja.' }, { status: 403 });
    }
    const { data, error } = await db.from('ticket_logs').select('messages,message_count,truncated,saved_at').eq('channel_id', id).maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: 'Ehhez a tickethez nincs mentett napló (a naplózás bevezetése előtt zárult le).' }, { status: 404 });
    return NextResponse.json({ messages: data.messages || [], count: data.message_count, truncated: data.truncated, savedAt: data.saved_at });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: 'Adatbázis hiba. Lefuttattad a 015_ticket_logs_inactivity.sql-t?' }, { status: 500 });
  }
}
