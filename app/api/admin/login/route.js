import { NextResponse } from 'next/server';
import { checkLogin, loginBlock, tooMany } from '../../../../lib/admin';
import { clientIp, lockedOut, recordLogin } from '../../../../lib/security';
import { DEV_COOKIE, DEV_REQ, checkDevice, devCookieOpts, reqCookieOpts } from '../../../../lib/devices';
import { afterPassword } from '../../../../lib/loginFlow';
import { seal } from '../../../../lib/passkey';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  const ip = clientIp(req);
  if (tooMany(ip)) return NextResponse.json({ error: 'Túl sok próbálkozás, várj egy kicsit.' }, { status: 429 });
  const { username, password } = await req.json().catch(() => ({}));
  const typed = String(username || '').trim().toLowerCase();
  if (await lockedOut(ip, typed)) return NextResponse.json({ error: 'Túl sok sikertelen próbálkozás, próbáld újra 15 perc múlva.' }, { status: 429 });
  const user = await checkLogin(username, password);
  await recordLogin(req, { username: typed, ok: Boolean(user), method: 'password' });
  if (!user) return NextResponse.json({ error: 'Hibás név vagy jelszó.' }, { status: 401 });

  const blocked = await loginBlock(user);
  if (blocked) return NextResponse.json({ error: blocked }, { status: 503 });

  const dev = await checkDevice(req, user);
  if (dev.state === 'error') return NextResponse.json({ error: dev.error }, { status: 500 });
  if (dev.state === 'pending') {
    const res = NextResponse.json({ ok: true, device: true, code: dev.code });
    res.cookies.set(DEV_COOKIE, dev.token, devCookieOpts);
    res.cookies.set(DEV_REQ, seal({ u: user, id: dev.requestId, t: 'devreq' }, 10 * 60), reqCookieOpts);
    return res;
  }

  const res = await afterPassword(user, req);
  if (dev.token) res.cookies.set(DEV_COOKIE, dev.token, devCookieOpts);
  return res;
}
