import { adminDb, tooMany } from './admin';
import { passkeyCredentials } from './passkey-db';
import { rpInfo, unseal, verifyAssertion } from './passkey';
import { decryptSecret, verifyTotp } from './totp';
import { totpRecord } from './totp-db';

// Érzékeny műveletek (jelszócsere, összekötés bontása, fióktörlés) megerősítése: passkey VAGY a hitelesítő app 6 jegyű kódja.
export const RE_COOKIE = 'lt_pkcf';

export async function reauthMethods(username) {
  const [pk, tp] = await Promise.all([passkeyCredentials(username), totpRecord(username)]);
  return { passkey: pk.list.length > 0, totp: Boolean(tp.row), error: Boolean(pk.error || tp.error) };
}

const fail = (error, status = 403) => ({ ok: false, error, status });

export async function verifyReauth(req, session, c) {
  if (!c || typeof c !== 'object') return fail('A művelethez meg kell erősítened a személyedet.');
  if (tooMany(`reauth:${session.username}`, 12)) return fail('Túl sok próbálkozás, várj egy kicsit.', 429);

  if (c.type === 'totp') {
    const t = await totpRecord(session.username);
    if (t.error) return fail('Adatbázis hiba, próbáld újra.', 500);
    if (!t.row) return fail('Nincs beállítva 6 jegyű kód ehhez a fiókhoz.', 400);
    let step = null;
    try { step = verifyTotp(decryptSecret(t.row.secret), c.code, { after: t.row.last_step }); } catch (e) { console.error('totp:', e.message); }
    if (step === null) return fail('Hibás vagy már felhasznált kód.');
    const { data: upd, error } = await adminDb().from('admin_totp').update({ last_step: step, last_used_at: new Date().toISOString() }).eq('username', session.username).lt('last_step', step).select('username');
    if (error) { console.error(error); return fail('Adatbázis hiba, próbáld újra.', 500); }
    if (!upd?.length) return fail('Hibás vagy már felhasznált kód.');
    return { ok: true };
  }

  if (c.type === 'passkey') {
    const chal = unseal(req.cookies.get(RE_COOKIE)?.value);
    if (!chal || chal.t !== 'confirm' || chal.u !== session.username) return fail('A megerősítés lejárt, próbáld újra.');
    const r = c.response;
    if (!r || typeof c.id !== 'string') return fail('Hibás kérés.', 400);
    const pk = await passkeyCredentials(session.username);
    if (pk.error) return fail('Adatbázis hiba, próbáld újra.', 500);
    const cred = pk.list.find((x) => x.credential_id === c.id);
    if (!cred) return fail('Ez a passkey nincs hozzárendelve a fiókodhoz.');
    let out;
    try {
      out = verifyAssertion({ clientDataJSON: r.clientDataJSON, authenticatorData: r.authenticatorData, signature: r.signature }, cred, { challenge: chal.ch, ...rpInfo(req) });
    } catch (e) {
      console.warn('passkey megerősítés elutasítva:', e.message);
      return fail('A passkey ellenőrzése nem sikerült.');
    }
    await adminDb().from('admin_passkeys').update({ counter: out.newCounter, last_used_at: new Date().toISOString() }).eq('id', cred.id);
    return { ok: true, clear: true };
  }
  return fail('Ismeretlen megerősítési mód.', 400);
}

export const clearReauth = (res) => { res.cookies.set(RE_COOKIE, '', { path: '/', maxAge: 0 }); return res; };
