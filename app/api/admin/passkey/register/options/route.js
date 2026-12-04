import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getSessionRaw, tooMany } from '../../../../../../lib/admin';
import { PK_ALGS, PK_CHALLENGE, PK_PENDING, RP_NAME, b64u, newChallenge, pkCookieOpts, rpInfo, seal, unseal } from '../../../../../../lib/passkey';
import { passkeyCredentials } from '../../../../../../lib/passkey-db';

export const dynamic = 'force-dynamic';
const MAX_PASSKEYS = 5;

export async function POST(req) {
  let username, displayName, fromLogin = false;
  const s = await getSessionRaw();
  if (s) { username = s.username; displayName = s.displayName; }
  else {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'ip';
    if (tooMany(`pk:${ip}`, 30)) return NextResponse.json({ error: 'Túl sok próbálkozás, várj egy kicsit.' }, { status: 429 });
    const pending = unseal(req.cookies.get(PK_PENDING)?.value);
    if (!pending || pending.t !== 'pending') return NextResponse.json({ error: 'A munkamenet lejárt, jelentkezz be újra a jelszavaddal.' }, { status: 401 });
    username = pending.u; displayName = pending.u; fromLogin = true;
  }
  const body = await req.json().catch(() => ({}));
  const platform = body?.platform === true;

  const pk = await passkeyCredentials(username);
  if (pk.missingTable) return NextResponse.json({ error: 'A passkey tábla még nincs létrehozva: futtasd le az sql/full_setup.sql fájlt a Supabase SQL Editorban.' }, { status: 500 });
  if (pk.error) return NextResponse.json({ error: 'Adatbázis hiba.' }, { status: 500 });
  if (pk.list.length >= MAX_PASSKEYS) return NextResponse.json({ error: `Legfeljebb ${MAX_PASSKEYS} passkey lehet a fiókodon. Törölj egyet a Fiókom oldalon.` }, { status: 409 });

  const challenge = newChallenge();
  const { rpId } = rpInfo(req);
  const res = NextResponse.json({
    challenge, timeout: 60000, attestation: 'none',
    rp: { id: rpId, name: RP_NAME },
    user: { id: b64u(crypto.createHash('sha256').update(`neontiers-admin:${username}`).digest()), name: username, displayName },
    pubKeyCredParams: PK_ALGS.map((alg) => ({ type: 'public-key', alg })),
    excludeCredentials: pk.list.map((c) => ({ type: 'public-key', id: c.credential_id })),
    authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required', ...(platform ? { authenticatorAttachment: 'platform' } : {}) },
    platform,
  });
  res.cookies.set(PK_CHALLENGE, seal({ u: username, ch: challenge, t: 'create', l: fromLogin }), pkCookieOpts);
  return res;
}
