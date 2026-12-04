import { NextResponse } from 'next/server';
import { adminDb, clearSessionCache, getSessionRaw, tooMany } from '../../../../lib/admin';
import { logAudit } from '../../../../lib/audit';
import { pkCookieOpts, seal, unseal } from '../../../../lib/passkey';
import { decryptSecret, encryptSecret, newSecret, otpauthUri, prettySecret, verifyTotp } from '../../../../lib/totp';
import { totpRecord } from '../../../../lib/totp-db';

export const dynamic = 'force-dynamic';
const SETUP = 'lt_totp_setup';
const err = (m, s = 400) => NextResponse.json({ error: m }, { status: s });
const NO_TABLE = 'A 6 jegyű kód táblája még nincs létrehozva: futtasd le az sql/admin_totp.sql fájlt a Supabase SQL Editorban.';

export async function GET() {
  const s = await getSessionRaw();
  if (!s) return err('Nincs jogosultság.', 401);
  const t = await totpRecord(s.username);
  if (t.missingTable) return NextResponse.json({ enabled: false, missingTable: true });
  if (t.error) return err('Adatbázis hiba.', 500);
  return NextResponse.json({ enabled: Boolean(t.row), createdAt: t.row?.created_at || null, lastUsedAt: t.row?.last_used_at || null });
}

export async function POST(req) {
  try { return await handlePOST(req); } finally { clearSessionCache(); }
}

async function handlePOST(req) {
  const s = await getSessionRaw();
  if (!s) return err('Nincs jogosultság.', 401);
  if (tooMany(`totpset:${s.username}`, 15)) return err('Túl sok próbálkozás, várj egy kicsit.', 429);
  const b = await req.json().catch(() => ({}));
  const have = await totpRecord(s.username);
  if (have.missingTable) return err(NO_TABLE, 500);
  if (have.error) return err('Adatbázis hiba.', 500);

  if (b.action === 'start') {
    if (have.row) return err('Már be van állítva 6 jegyű kód. Töröld, ha újat szeretnél.', 409);
    const secret = newSecret();
    const res = NextResponse.json({ secret: prettySecret(secret), uri: otpauthUri(s.username, secret) });
    res.cookies.set(SETUP, seal({ u: s.username, e: encryptSecret(secret), t: 'totpsetup' }, 10 * 60), { ...pkCookieOpts, maxAge: 10 * 60 });
    return res;
  }

  if (b.action === 'confirm') {
    if (have.row) return err('Már be van állítva 6 jegyű kód.', 409);
    const p = unseal(req.cookies.get(SETUP)?.value);
    if (!p || p.t !== 'totpsetup' || p.u !== s.username) return err('A beállítás lejárt, kezdd újra.');
    let secret;
    try { secret = decryptSecret(p.e); } catch { return err('A beállítás lejárt, kezdd újra.'); }
    const step = verifyTotp(secret, b.code);
    if (step === null) return err('Hibás kód. Ellenőrizd, hogy a telefonod ideje pontos-e, és add meg az app aktuális 6 jegyű kódját.');
    const { error } = await adminDb().from('admin_totp').insert({ username: s.username, secret: encryptSecret(secret), last_step: step, last_used_at: new Date().toISOString() });
    if (error) {
      if (String(error.code) === '23505') return err('Már be van állítva 6 jegyű kód.', 409);
      console.error(error); return err('Nem sikerült menteni.', 500);
    }
    await logAudit(adminDb(), s.displayName, 'fiokok', 'acc_totp_add', { target: s.displayName });
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SETUP, '', { path: '/', maxAge: 0 });
    return res;
  }
  return err('Hibás kérés.');
}

export async function DELETE() {
  try {
    const s = await getSessionRaw();
    if (!s) return err('Nincs jogosultság.', 401);
    const { data, error } = await adminDb().from('admin_totp').delete().eq('username', s.username).select('username');
    if (error) { console.error(error); return err('Nem sikerült törölni.', 500); }
    if (data?.length) await logAudit(adminDb(), s.displayName, 'fiokok', 'acc_totp_remove', { target: s.displayName });
    return NextResponse.json({ ok: true });
  } finally { clearSessionCache(); }
}
