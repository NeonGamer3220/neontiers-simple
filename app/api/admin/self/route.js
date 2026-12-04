import { NextResponse } from 'next/server';
import { COOKIE, adminDb, clearSessionCache, cookieOpts, getStaffSession } from '../../../../lib/admin';
import { clearAccountsCache } from '../../../../lib/accountsList';
import { logAudit } from '../../../../lib/audit';
import { syncDiscordRoles } from '../../../../lib/discordSync';
import { clearReauth, verifyReauth } from '../../../../lib/reauth';
import { allRoles } from '../../../../lib/roles';
import { revokeOthers } from '../../../../lib/sessions';
import { recordStaffChange } from '../../../../lib/staffChanges';

export const dynamic = 'force-dynamic';
const err = (error, status = 400) => NextResponse.json({ error }, { status });
const PW_MIN = 16;
const pwOk = (p) => typeof p === 'string' && p.length >= PW_MIN && p.length <= 100;

// A bejelentkezett staff tag saját fiókjának érzékeny műveletei. Mindegyikhez passkey VAGY 6 jegyű kód megerősítés kell.
export async function POST(req) {
  try { return await handle(req); } finally { clearSessionCache(); clearAccountsCache(); }
}

async function handle(req) {
  const s = await getStaffSession();
  if (!s) return err('Nincs jogosultság.', 401);
  const b = await req.json().catch(() => null);
  if (!b) return err('Hibás kérés.');
  const db = adminDb();

  // 1. a bemenet ellenőrzése (még nem használunk fel megerősítő kódot)
  if (b.action === 'password') {
    if (!pwOk(b.password)) return err(`A jelszó legalább ${PW_MIN}, legfeljebb 100 karakter legyen.`);
  } else if (b.action === 'unlink') {
    if (!s.discordId) return err('Nincs Discord ID a fiókodhoz rendelve.');
  } else if (b.action === 'delete') {
    if (String(b.name || '').trim().toLowerCase() !== s.username) return err('A megerősítéshez a fiók nevét kell pontosan beírnod.');
    const q = await db.from('admins').select('username,role,extra_roles').neq('username', s.username);
    const rows = q.error ? (await db.from('admins').select('username,role').neq('username', s.username)).data || [] : q.data || [];
    if (allRoles(s.role, s.roles).includes('manager') && !rows.some((a) => allRoles(a.role, a.extra_roles).includes('manager'))) {
      return err('Te vagy az utolsó manager, ezért a fiókod nem törölhető. Előbb adj másnak manager rangot.');
    }
  } else return err('Ismeretlen művelet.');

  // 2. megerősítés
  const v = await verifyReauth(req, s, b.confirm);
  if (!v.ok) return err(v.error, v.status);

  // 3. művelet
  let res;
  if (b.action === 'password') {
    const { data, error } = await db.rpc('admin_set_password', { p_username: s.username, p_password: b.password });
    if (error) { console.error(error); return err('Nem sikerült megváltoztatni a jelszót.', 500); }
    if (data === false) return err('Nincs ilyen fiók.', 404);
    await logAudit(db, s.displayName, 'fiokok', 'acc_password', { target: s.displayName, self: true });
    const r = await revokeOthers(s.username, s.sid, s.displayName);
    res = NextResponse.json({ ok: true, othersSignedOut: !r.error });
    if (r.token) res.cookies.set(COOKIE, r.token, cookieOpts);
  } else if (b.action === 'unlink') {
    const { data: pl } = await db.from('players').select('mc_name,mc_uuid').eq('discord_id', s.discordId).maybeSingle();
    if (!pl) return err('Nincs összekötött Minecraft fiókod.', 404);
    const { error } = await db.from('players').delete().eq('discord_id', s.discordId);
    if (error) { console.error(error); return err('Nem sikerült bontani az összekötést.', 500); }
    await logAudit(db, s.displayName, 'fiokok', 'acc_unlink', { target: s.displayName, mc_name: pl.mc_name, discord_id: s.discordId });
    res = NextResponse.json({ ok: true });
  } else {
    const roles = allRoles(s.role, s.roles);
    const { error } = await db.from('admins').delete().eq('username', s.username);
    if (error) { console.error(error); return err('Nem sikerült törölni a fiókot.', 500); }
    await logAudit(db, s.displayName, 'fiokok', 'acc_self_delete', { target: s.displayName, role: s.role, discord_id: s.discordId || null });
    await recordStaffChange(db, { kind: 'removal', target: { display: s.displayName, discordId: s.discordId }, before: roles, after: [], actor: s });
    const sync = await syncDiscordRoles({ discordId: s.discordId, before: roles, after: [], by: s.displayName });
    res = NextResponse.json({ ok: true, discordNote: sync.note });
    res.cookies.set(COOKIE, '', { path: '/', maxAge: 0 });
  }
  if (v.clear) clearReauth(res);
  return res;
}
