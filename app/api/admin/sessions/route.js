import { NextResponse } from 'next/server';
import { COOKIE, cookieOpts, getStaffSession } from '../../../../lib/admin';
import { logAudit } from '../../../../lib/audit';
import { adminDb } from '../../../../lib/admin';
import { listSessions, revokeOne, revokeOthers } from '../../../../lib/sessions';

export const dynamic = 'force-dynamic';
const err = (error, status = 400) => NextResponse.json({ error }, { status });

export async function GET() {
  const s = await getStaffSession();
  if (!s) return err('Nincs jogosultság.', 401);
  const r = await listSessions(s.username, s.sid);
  if (r.missingTable) return NextResponse.json({ missingTable: true, list: [], hasCurrent: false });
  if (r.error) return err('A munkamenetek nem tölthetők be.', 500);
  return NextResponse.json({ list: r.list, hasCurrent: r.list.some((x) => x.current) });
}

export async function POST(req) {
  const s = await getStaffSession();
  if (!s) return err('Nincs jogosultság.', 401);
  const b = await req.json().catch(() => null);
  if (!b) return err('Hibás kérés.');

  if (b.action === 'revoke') {
    const sid = String(b.sid || '');
    if (!sid || sid === s.sid) return err('Ezt a munkamenetet a Kilépés gombbal zárhatod le.');
    const r = await revokeOne(s.username, sid);
    if (r.error) return err('Nem sikerült kiléptetni.', 500);
    if (!r.count) return err('Ez a munkamenet már nem létezik.', 404);
    await logAudit(adminDb(), s.displayName, 'fiokok', 'acc_sessions', { target: s.displayName, scope: 'one' });
    return NextResponse.json({ ok: true });
  }

  if (b.action === 'revoke_others') {
    const r = await revokeOthers(s.username, s.sid, s.displayName);
    if (r.error) return err('Nem sikerült kiléptetni a többi eszközt.', 500);
    await logAudit(adminDb(), s.displayName, 'fiokok', 'acc_sessions', { target: s.displayName, scope: 'others' });
    const res = NextResponse.json({ ok: true });
    res.cookies.set(COOKIE, r.token, cookieOpts);
    return res;
  }
  return err('Ismeretlen művelet.');
}
