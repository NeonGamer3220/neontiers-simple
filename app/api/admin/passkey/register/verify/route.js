import { NextResponse } from 'next/server';
import { COOKIE, adminDb, getSessionRaw, clearSessionCache, cookieOpts, loginBlock } from '../../../../../../lib/admin';
import { sessionToken } from '../../../../../../lib/sessions';
import { logAudit } from '../../../../../../lib/audit';
import { recordLogin } from '../../../../../../lib/security';
import { passkeyCredentials } from '../../../../../../lib/passkey-db';
import { PK_CHALLENGE, PK_PENDING, rpInfo, unseal, verifyRegistration } from '../../../../../../lib/passkey';

export const dynamic = 'force-dynamic';
const MAX_PASSKEYS = 5;
const err = (m, s = 400) => NextResponse.json({ error: m }, { status: s });

export async function POST(req) {
  try { return await handlePOST(req); } finally { clearSessionCache(); }
}

async function handlePOST(req) {
  const chal = unseal(req.cookies.get(PK_CHALLENGE)?.value);
  if (!chal || chal.t !== 'create') return err('A regisztráció lejárt, próbáld újra.');

  let username, actor, fromLogin = false;
  const s = await getSessionRaw();
  if (s) { username = s.username; actor = s.displayName; }
  else {
    const pending = unseal(req.cookies.get(PK_PENDING)?.value);
    if (!pending || pending.t !== 'pending') return err('A munkamenet lejárt, jelentkezz be újra a jelszavaddal.', 401);
    username = pending.u; actor = pending.u; fromLogin = true;
  }
  if (chal.u !== username) return err('A regisztráció lejárt, próbáld újra.');

  const have = await passkeyCredentials(username);
  if (have.error) return err('Adatbázis hiba.', 500);
  if (!have.missingTable && have.list.length >= MAX_PASSKEYS) return err(`Legfeljebb ${MAX_PASSKEYS} passkey lehet a fiókodon.`, 409);
  const b = await req.json().catch(() => null);
  const r = b?.response;
  if (!b || !r || typeof b.id !== 'string') return err('Hibás kérés.');

  let info;
  try {
    info = verifyRegistration(
      { id: b.id, clientDataJSON: r.clientDataJSON, authenticatorData: r.authenticatorData, publicKey: r.publicKey, alg: Number(r.publicKeyAlgorithm) },
      { challenge: chal.ch, ...rpInfo(req) });
  } catch (e) {
    console.warn('passkey regisztráció elutasítva:', e.message);
    return err('A passkey regisztrációja nem sikerült.');
  }
  const name = String(b.name ?? '').replace(/[^\p{L}\p{N} ._()-]/gu, '').trim().slice(0, 40) || 'Passkey';
  const transports = (Array.isArray(b.transports) ? b.transports : []).map(String).filter((t) => /^[a-z-]{3,20}$/.test(t)).slice(0, 8);
  const { error } = await adminDb().from('admin_passkeys').insert({
    username, credential_id: info.credentialId, public_key: info.publicKey, alg: info.alg, counter: info.counter, transports, name,
  });
  if (error) {
    if (String(error.code) === '23505') return err('Ez a passkey már regisztrálva van.', 409);
    console.error(error); return err('Nem sikerült menteni a passkey-t.', 500);
  }
  await logAudit(adminDb(), actor, 'fiokok', 'acc_passkey_add', { target: fromLogin ? `${actor} (új eszköz belépéskor: ${name})` : `${actor} (${name})` });

  const res = NextResponse.json({ ok: true, synced: info.backupEligible, loggedIn: fromLogin });
  res.cookies.set(PK_CHALLENGE, '', { path: '/', maxAge: 0 });
  if (fromLogin) {
    const blocked = await loginBlock(username);
    if (blocked) return err(blocked, 503);
    await recordLogin(req, { username, ok: true, method: 'passkey' });
    res.cookies.set(COOKIE, await sessionToken(req, username), cookieOpts);
    res.cookies.set(PK_PENDING, '', { path: '/', maxAge: 0 });
  }
  return res;
}
