import { NextResponse } from 'next/server';
import { adminDb, atLeast, closedDays, getSession, tooMany } from '../../../../../../lib/admin';
import { canSeeType } from '../../../../../../lib/tickets';

export const dynamic = 'force-dynamic';

const badId = (id) => !/^\d{5,25}$/.test(String(id));
const MISSING = (e) => /ticket_reopen_requests|reopened_to|42P01|42703|PGRST205|PGRST204|schema cache/.test(`${e?.code || ''} ${e?.message || ''}`);

export async function POST(req, { params }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Nincs jogosultság.' }, { status: 401 });
  const { id } = await params;
  if (badId(id)) return NextResponse.json({ error: 'Hibás azonosító.' }, { status: 400 });
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  if (tooMany(`reopen:${ip}`, 20)) return NextResponse.json({ error: 'Túl sok kérés, várj egy kicsit.' }, { status: 429 });
  try {
    const db = adminDb();
    const { data: t, error: te } = await db.from('tickets').select('status,type,subject,closed_at,reopened_to').eq('channel_id', id).maybeSingle();
    if (te) throw te;
    if (!t || t.status !== 'closed') return NextResponse.json({ error: 'Csak lezárt ticket nyitható újra.' }, { status: 404 });
    if (!canSeeType(session, t.type)) return NextResponse.json({ error: 'Ehhez a ticket típushoz nincs jogosultságod.' }, { status: 403 });
    if (t.reopened_to) return NextResponse.json({ error: 'Ezt a ticketet már újranyitották.' }, { status: 409 });
    const since = Date.now() - closedDays(session) * 86400000;
    if (!t.closed_at || new Date(t.closed_at).getTime() < since) return NextResponse.json({ error: 'Ez a ticket már kívül esik a kezelhető időszakon.' }, { status: 404 });
    if (String(t.subject || '').startsWith('Staff jelentkezés') && !atLeast(session, 'admin')) {
      return NextResponse.json({ error: 'Az interjú ticketeket csak manager vagy admin nyithatja újra.' }, { status: 403 });
    }
    const { data: pend, error: pe } = await db.from('ticket_reopen_requests').select('id').eq('old_channel_id', id).is('handled_at', null).limit(1);
    if (pe) throw pe;
    if (pend?.length) return NextResponse.json({ ok: true, pending: true });
    const { error } = await db.from('ticket_reopen_requests').insert({ old_channel_id: id, requested_by_name: session.displayName || session.username || 'admin' });
    if (error) throw error;
    return NextResponse.json({ ok: true, pending: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: MISSING(e) ? 'Hiányzik az adatbázis tábla. Futtasd le a sql/ticket_reopen.sql-t (bot: 016_ticket_reopen.sql).' : 'Adatbázis hiba.' }, { status: 500 });
  }
}

export async function GET(_req, { params }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Nincs jogosultság.' }, { status: 401 });
  const { id } = await params;
  if (badId(id)) return NextResponse.json({ error: 'Hibás azonosító.' }, { status: 400 });
  try {
    const { data, error } = await adminDb().from('ticket_reopen_requests').select('handled_at,new_channel_id,error').eq('old_channel_id', id).order('id', { ascending: false }).limit(1);
    if (error) throw error;
    const r = data?.[0];
    if (!r) return NextResponse.json({ state: 'none' });
    if (!r.handled_at) return NextResponse.json({ state: 'pending' });
    return NextResponse.json(r.error ? { state: 'error', error: r.error } : { state: 'done', channelId: r.new_channel_id });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: 'Adatbázis hiba.' }, { status: 500 });
  }
}
