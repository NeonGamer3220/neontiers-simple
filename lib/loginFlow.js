import { NextResponse } from 'next/server';
import { COOKIE, cookieOpts } from './admin';
import { sessionToken } from './sessions';
import { PK_PENDING, pkCookieOpts, seal } from './passkey';
import { passkeyCredentials } from './passkey-db';
import { totpRecord } from './totp-db';

export async function afterPassword(user, req) {
  const [pk, tp] = await Promise.all([passkeyCredentials(user), totpRecord(user)]);
  if (pk.error || tp.error) return NextResponse.json({ error: 'Adatbázis hiba, próbáld újra.' }, { status: 500 });
  const hasPk = pk.list.length > 0, hasTotp = Boolean(tp.row);
  if (hasPk || hasTotp) {
    const res = NextResponse.json({ ok: true, passkey: hasPk, totp: hasTotp });
    res.cookies.set(PK_PENDING, seal({ u: user, t: 'pending' }), pkCookieOpts);
    return res;
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, await sessionToken(req, user), cookieOpts);
  return res;
}
