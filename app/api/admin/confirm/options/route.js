import { NextResponse } from 'next/server';
import { getStaffSession, tooMany } from '../../../../../lib/admin';
import { newChallenge, pkCookieOpts, rpInfo, seal } from '../../../../../lib/passkey';
import { passkeyCredentials } from '../../../../../lib/passkey-db';
import { RE_COOKIE } from '../../../../../lib/reauth';

export const dynamic = 'force-dynamic';
const bad = (m, s = 400) => NextResponse.json({ error: m }, { status: s });

// Passkey kihívás a megerősítéshez (a bejelentkezett felhasználó saját passkey-eire).
export async function POST(req) {
  const s = await getStaffSession();
  if (!s) return bad('Nincs jogosultság.', 401);
  if (tooMany(`pkcf:${s.username}`, 20)) return bad('Túl sok próbálkozás, várj egy kicsit.', 429);
  const pk = await passkeyCredentials(s.username);
  if (pk.error) return bad('Nem sikerült betölteni a passkey-eket.', 500);
  if (!pk.list.length) return bad('Nincs passkey-ed.');
  const challenge = newChallenge();
  const { rpId } = rpInfo(req);
  const res = NextResponse.json({
    challenge, rpId, timeout: 60000, userVerification: 'required',
    allowCredentials: pk.list.map((c) => ({ type: 'public-key', id: c.credential_id })),
  });
  res.cookies.set(RE_COOKIE, seal({ u: s.username, ch: challenge, t: 'confirm' }), pkCookieOpts);
  return res;
}
