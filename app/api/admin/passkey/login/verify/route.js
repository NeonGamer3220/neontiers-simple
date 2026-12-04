import { NextResponse } from 'next/server';
import { COOKIE, adminDb, adminConfigured, cookieOpts, loginBlock, tooMany } from '../../../../../../lib/admin';
import { sessionToken } from '../../../../../../lib/sessions';
import { PK_CHALLENGE, PK_PENDING, rpInfo, unseal, verifyAssertion } from '../../../../../../lib/passkey';
import { recordLogin } from '../../../../../../lib/security';
import { passkeyCredentials } from '../../../../../../lib/passkey-db';

export const dynamic = 'force-dynamic';
const bad = (m, s = 401) => NextResponse.json({ error: m }, { status: s });

export async function POST(req) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'ip';
  if (!adminConfigured() || tooMany(`pk:${ip}`, 30)) return bad('Túl sok próbálkozás, várj egy kicsit.', 429);
  const pending = unseal(req.cookies.get(PK_PENDING)?.value);
  const chal = unseal(req.cookies.get(PK_CHALLENGE)?.value);
  if (!pending || pending.t !== 'pending' || !chal || chal.t !== 'get' || chal.u !== pending.u) return bad('A munkamenet lejárt, jelentkezz be újra a jelszavaddal.');

  const b = await req.json().catch(() => null);
  const r = b?.response;
  if (!b || !r || typeof b.id !== 'string') return bad('Hibás kérés.', 400);
  const pk = await passkeyCredentials(pending.u);
  if (pk.error) return bad('Adatbázis hiba, próbáld újra.', 500);
  const cred = pk.list.find((c) => c.credential_id === b.id);
  if (!cred) return bad('Ez a passkey nincs hozzárendelve a fiókodhoz.');

  let out;
  try {
    out = verifyAssertion(
      { clientDataJSON: r.clientDataJSON, authenticatorData: r.authenticatorData, signature: r.signature },
      cred, { challenge: chal.ch, ...rpInfo(req) });
  } catch (e) {
    console.warn('passkey belépés elutasítva:', e.message);
    await recordLogin(req, { username: pending.u, ok: false, method: 'passkey' });
    return bad('A passkey ellenőrzése nem sikerült.');
  }
  await adminDb().from('admin_passkeys').update({ counter: out.newCounter, last_used_at: new Date().toISOString() }).eq('id', cred.id);

  const blocked = await loginBlock(pending.u);
  if (blocked) return bad(blocked, 503);

  await recordLogin(req, { username: pending.u, ok: true, method: 'passkey' });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, await sessionToken(req, pending.u), cookieOpts);
  for (const n of [PK_PENDING, PK_CHALLENGE]) res.cookies.set(n, '', { path: '/', maxAge: 0 });
  return res;
}
