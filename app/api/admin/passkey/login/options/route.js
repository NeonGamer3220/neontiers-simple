import { NextResponse } from 'next/server';
import { adminConfigured, tooMany } from '../../../../../../lib/admin';
import { PK_CHALLENGE, PK_PENDING, newChallenge, pkCookieOpts, rpInfo, seal, unseal } from '../../../../../../lib/passkey';
import { passkeyCredentials } from '../../../../../../lib/passkey-db';

export const dynamic = 'force-dynamic';
const bad = (m, s = 400) => NextResponse.json({ error: m }, { status: s });

export async function POST(req) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'ip';
  if (!adminConfigured() || tooMany(`pk:${ip}`, 30)) return bad('Túl sok próbálkozás, várj egy kicsit.', 429);
  const pending = unseal(req.cookies.get(PK_PENDING)?.value);
  if (!pending || pending.t !== 'pending') return bad('A munkamenet lejárt, jelentkezz be újra a jelszavaddal.', 401);
  const pk = await passkeyCredentials(pending.u);
  if (pk.error || !pk.list.length) return bad('Nem sikerült betölteni a passkey-eket.', 500);

  const challenge = newChallenge();
  const { rpId } = rpInfo(req);
  const res = NextResponse.json({
    challenge, rpId, timeout: 60000, userVerification: 'required',
    allowCredentials: pk.list.map((c) => ({ type: 'public-key', id: c.credential_id })),
  });
  res.cookies.set(PK_CHALLENGE, seal({ u: pending.u, ch: challenge, t: 'get' }), pkCookieOpts);
  return res;
}
