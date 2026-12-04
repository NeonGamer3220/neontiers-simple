import { NextResponse } from 'next/server';
import { COOKIE, getSessionRaw } from '../../../../lib/admin';
import { PK_CHALLENGE, PK_PENDING } from '../../../../lib/passkey';
import { DEV_REQ } from '../../../../lib/devices';
import { endSession } from '../../../../lib/sessions';

export async function POST() {
  try {
    const s = await getSessionRaw();
    if (s?.sid) await endSession(s.username, s.sid);
  } catch (e) { console.error('logout:', e?.message || e); }
  const res = NextResponse.json({ ok: true });
  for (const n of [COOKIE, PK_PENDING, PK_CHALLENGE, DEV_REQ, 'lt_totp_setup', 'lt_pkcf']) res.cookies.set(n, '', { path: '/', maxAge: 0 });
  return res;
}
