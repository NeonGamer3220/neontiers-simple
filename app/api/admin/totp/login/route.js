import { NextResponse } from 'next/server';
import { COOKIE, adminConfigured, adminDb, cookieOpts, loginBlock, tooMany } from '../../../../../lib/admin';
import { sessionToken } from '../../../../../lib/sessions';
import { PK_CHALLENGE, PK_PENDING, unseal } from '../../../../../lib/passkey';
import { clientIp, lockedOut, recordLogin } from '../../../../../lib/security';
import { decryptSecret, verifyTotp } from '../../../../../lib/totp';
import { totpRecord } from '../../../../../lib/totp-db';

export const dynamic = 'force-dynamic';
const bad = (m, s = 401) => NextResponse.json({ error: m }, { status: s });

export async function POST(req) {
  const ip = clientIp(req);
  if (!adminConfigured() || tooMany(`totp:${ip}`, 30)) return bad('Túl sok próbálkozás, várj egy kicsit.', 429);
  const pending = unseal(req.cookies.get(PK_PENDING)?.value);
  if (!pending || pending.t !== 'pending') return bad('A munkamenet lejárt, jelentkezz be újra a jelszavaddal.');
  if (tooMany(`totpu:${pending.u}`, 10)) return bad('Túl sok próbálkozás, várj egy kicsit.', 429);
  if (await lockedOut(ip, pending.u)) return bad('Túl sok sikertelen próbálkozás, próbáld újra 15 perc múlva.', 429);

  const { code } = await req.json().catch(() => ({}));
  const t = await totpRecord(pending.u);
  if (t.error) return bad('Adatbázis hiba, próbáld újra.', 500);
  if (!t.row) return bad('Ehhez a fiókhoz nincs 6 jegyű kód beállítva.', 400);

  let step = null;
  try { step = verifyTotp(decryptSecret(t.row.secret), code, { after: t.row.last_step }); } catch (e) { console.error('totp:', e.message); }
  if (step === null) {
    await recordLogin(req, { username: pending.u, ok: false, method: 'totp' });
    return bad('Hibás vagy már felhasznált kód.');
  }
  // Egy kód csak egyszer használható (a feltételes frissítés a versenyhelyzetet is kizárja).
  const { data: upd, error } = await adminDb().from('admin_totp').update({ last_step: step, last_used_at: new Date().toISOString() }).eq('username', pending.u).lt('last_step', step).select('username');
  if (error) { console.error(error); return bad('Adatbázis hiba, próbáld újra.', 500); }
  if (!upd?.length) {
    await recordLogin(req, { username: pending.u, ok: false, method: 'totp' });
    return bad('Hibás vagy már felhasznált kód.');
  }

  const blocked = await loginBlock(pending.u);
  if (blocked) return bad(blocked, 503);

  await recordLogin(req, { username: pending.u, ok: true, method: 'totp' });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, await sessionToken(req, pending.u), cookieOpts);
  for (const n of [PK_PENDING, PK_CHALLENGE]) res.cookies.set(n, '', { path: '/', maxAge: 0 });
  return res;
}
