import { NextResponse } from 'next/server';
import { adminConfigured, adminDb, loginBlock, tooMany } from '../../../../../lib/admin';
import { DEV_COOKIE, DEV_REQ, REQ_TTL_MIN, consumeApproved, deviceHash, validToken } from '../../../../../lib/devices';
import { afterPassword } from '../../../../../lib/loginFlow';
import { clientIp } from '../../../../../lib/security';
import { unseal } from '../../../../../lib/passkey';

export const dynamic = 'force-dynamic';
const bad = (m, s = 401, extra = {}) => { const r = NextResponse.json({ error: m, ...extra }, { status: s }); r.cookies.set(DEV_REQ, '', { path: '/', maxAge: 0 }); return r; };

export async function GET(req) {
  if (!adminConfigured() || tooMany(`dev:${clientIp(req)}`, 120)) return NextResponse.json({ error: 'Túl sok próbálkozás, várj egy kicsit.' }, { status: 429 });
  const pending = unseal(req.cookies.get(DEV_REQ)?.value);
  const token = req.cookies.get(DEV_COOKIE)?.value;
  if (!pending || pending.t !== 'devreq' || !validToken(token)) return bad('A kérés lejárt, jelentkezz be újra.');
  const h = deviceHash(token);
  const db = adminDb();
  const { data: r, error } = await db.from('admin_device_requests').select('id,username,device_hash,status,code,created_at,notified_at,notified_via,notify_error').eq('id', pending.id).maybeSingle();
  if (error) return NextResponse.json({ error: 'Adatbázis hiba, próbáld újra.' }, { status: 500 });
  if (!r || r.username !== pending.u || r.device_hash !== h) return bad('A kérés lejárt, jelentkezz be újra.');

  if (r.status === 'denied') return bad('Az új eszközt elutasították a Discordon, a belépés megszakadt.', 403, { denied: true });
  if (r.status === 'used') return bad('Ez a kérés már fel lett használva, jelentkezz be újra.');
  const expired = r.status === 'expired' || (r.status === 'pending' && Date.now() - Date.parse(r.created_at) > REQ_TTL_MIN * 60000);
  if (expired) {
    if (r.status === 'pending') await db.from('admin_device_requests').update({ status: 'expired' }).eq('id', r.id).eq('status', 'pending');
    return bad('A jóváhagyás ideje lejárt, jelentkezz be újra.', 410, { expired: true });
  }
  if (r.status === 'pending') {
    return NextResponse.json({ status: 'pending', code: r.code, notified: Boolean(r.notified_at), via: r.notified_via, notifyError: r.notify_error || null });
  }

  const blocked = await loginBlock(r.username);
  if (blocked) return bad(blocked, 503);
  if (!(await consumeApproved(db, r.id, r.username, h, req))) return bad('Ez a kérés már fel lett használva, jelentkezz be újra.');
  const res = await afterPassword(r.username, req);
  res.cookies.set(DEV_REQ, '', { path: '/', maxAge: 0 });
  return res;
}
