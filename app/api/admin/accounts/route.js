import { NextResponse } from 'next/server';
import { clearAccountsCache, fullAccess, listAccounts } from '../../../../lib/accountsList';
import { DISPLAY_RE, ROLES, adminDb, atLeast, canControl, getSession, clearSessionCache } from '../../../../lib/admin';
import { logAudit } from '../../../../lib/audit';
import { syncDiscordRoles } from '../../../../lib/discordSync';
import { canGrantRole, canManageRole, checkRoleChange, isCoowner } from '../../../../lib/permissions';
import { allRoles, normRoles, splitRoles } from '../../../../lib/roles';
import { recordStaffChange } from '../../../../lib/staffChanges';

export const dynamic = 'force-dynamic';

const err = (error, status = 400) => NextResponse.json({ error }, { status });
const isSnowflake = (s) => /^\d{5,25}$/.test(String(s));
const PW_MIN = 16;
const PW_MSG = `A jelszó legalább ${PW_MIN}, legfeljebb 100 karakter legyen.`;
const pwOk = (p) => typeof p === 'string' && p.length >= PW_MIN && p.length <= 100;

async function guard() {
  const s = await getSession();
  if (!s) return { res: err('Nincs jogosultság.', 401) };
  if (!atLeast(s, 'admin')) return { res: err('A staff fiókokat csak manager vagy admin nézheti meg.', 403) };
  return { session: s };
}

const canManage = canManageRole;
const NO_RIGHT = 'Admin és manager fiókot csak manager kezelhet.';
const NO_GRANT = 'Admin és manager rangot csak manager adhat.';
const NO_SELF = 'A saját fiókod rangját és Discord ID-jét nem módosíthatod. Kérj meg egy másik admint vagy managert.';

function parseRoles(b) {
  const raw = Array.isArray(b.roles) ? b.roles : b.role !== undefined ? [b.role] : null;
  if (!raw) return null;
  if (!raw.length || raw.some((r) => !ROLES.includes(r))) return { error: 'Ismeretlen vagy üres szerepkör.' };
  return splitRoles(raw);
}

async function accountRow(db, target) {
  let q = await db.from('admins').select('username,role,extra_roles,discord_id,display_name').eq('username', target).maybeSingle();
  if (q.error) q = await db.from('admins').select('username,role,discord_id,display_name').eq('username', target).maybeSingle();
  return q.data;
}
const NEEDS_SQL = 'A több szerepkör használatához futtasd le az sql/staff_roles.sql fájlt.';

async function otherAdmins(db, username) {
  let q = await db.from('admins').select('username,role,extra_roles').neq('username', username);
  if (q.error) q = await db.from('admins').select('username,role').neq('username', username);
  return (q.data || []).filter((a) => allRoles(a.role, a.extra_roles).includes('manager')).length;
}

export async function GET() {
  const g = await guard();
  if (g.res) return g.res;
  const accounts = await listAccounts();
  if (!accounts) return err('Adatbázis hiba.', 500);
  return NextResponse.json({ accounts, me: g.session.username, isAdmin: fullAccess(g.session), isManager: canControl(g.session), canWarnHigh: canControl(g.session) || isCoowner(g.session) });
}

export async function POST(req) {
  try { return await handlePOST(req); } finally { clearSessionCache(); clearAccountsCache(); }
}

async function handlePOST(req) {
  const g = await guard();
  if (g.res) return g.res;
  const b = await req.json().catch(() => null);
  if (!b) return err('Hibás kérés.');
  const db = adminDb();
  const target = String(b.username || '').toLowerCase();

  switch (b.action) {
    case 'create': {
      if (!DISPLAY_RE.test(String(b.display_name || ''))) return err('A név 3–32 karakter lehet: betűk, számok, _ és -.');
      if (!pwOk(b.password)) return err(PW_MSG);
      const pr = parseRoles(b);
      if (!pr || pr.error) return err(pr?.error || 'Ismeretlen szerepkör.');
      if (![pr.role, ...pr.extra].every((r) => canGrantRole(g.session, r))) return err(NO_GRANT, 403);
      const did = b.discord_id ? String(b.discord_id).trim() : '';
      if (did && !isSnowflake(did)) return err('A Discord ID csak számokból álló azonosító lehet.');
      const { error } = await db.rpc('admin_create_account', { p_display: b.display_name, p_password: b.password, p_role: pr.role, p_discord_id: did || null });
      if (error) {
        if (String(error.code) === '23505') return err('Már létezik ilyen nevű fiók (a kis- és nagybetű nem számít).', 409);
        if (String(error.message).includes('admin_create_account')) return err('A fiókkezelő SQL még nincs lefuttatva (sql/full_setup.sql).', 500);
        console.error(error); return err('Nem sikerült létrehozni a fiókot.', 500);
      }
      if (pr.extra.length) {
        const { error: xe } = await db.from('admins').update({ extra_roles: pr.extra }).eq('username', String(b.display_name).toLowerCase());
        if (xe) { console.error(xe); return err(`A fiók létrejött, de a további szerepkörök nem mentődtek. ${NEEDS_SQL}`, 500); }
      }
      await logAudit(db, g.session.displayName, 'fiokok', 'acc_create', { target: b.display_name, role: pr.role, extra_roles: pr.extra, discord_id: did || null });
      await recordStaffChange(db, { kind: 'role_change', target: { display: b.display_name, discordId: did || null }, before: [], after: [pr.role, ...pr.extra], actor: g.session });
      const sync = await syncDiscordRoles({ discordId: did || null, before: [], after: [pr.role, ...pr.extra], by: g.session.displayName });
      return NextResponse.json({ ok: true, discordNote: sync.note });
    }
    case 'update': {
      const row = await accountRow(db, target);
      if (!row) return err('Nincs ilyen fiók.', 404);
      if (!canManage(g.session, row.role)) return err(NO_RIGHT, 403);
      if (target === g.session.username && (b.roles !== undefined || b.role !== undefined || b.discord_id !== undefined)) return err(NO_SELF, 403);
      const patch = {};
      const rolesBefore = allRoles(row.role, row.extra_roles);
      const pr = parseRoles(b);
      if (pr?.error) return err(pr.error);
      if (pr) {
        const chk = checkRoleChange(g.session, rolesBefore, [pr.role, ...pr.extra]);
        if (!chk.ok) return err(chk.error, 403);
        if (rolesBefore.includes('manager') && ![pr.role, ...pr.extra].includes('manager') && (await otherAdmins(db, target)) === 0) return err('Legalább egy manager fióknak maradnia kell.');
        patch.role = pr.role;
        if (pr.extra.length || (row.extra_roles || []).length) patch.extra_roles = pr.extra;
      }
      if (b.discord_id !== undefined) {
        const did = b.discord_id ? String(b.discord_id).trim() : '';
        if (did && !isSnowflake(did)) return err('A Discord ID csak számokból álló azonosító lehet.');
        patch.discord_id = did || null;
      }
      if (b.display_name !== undefined) {
        if (!DISPLAY_RE.test(String(b.display_name)) || String(b.display_name).toLowerCase() !== target) return err('A megjelenített név csak a betűk írásmódjában (kis/nagybetű) térhet el a belépési névtől.');
        patch.display_name = b.display_name;
      }
      if (!Object.keys(patch).length) return err('Nincs mit menteni.');
      const { error } = await db.from('admins').update(patch).eq('username', target);
      if (error) { console.error(error); return err(String(error.message).includes('extra_roles') ? NEEDS_SQL : 'Nem sikerült menteni.', 500); }
      const was = row.display_name || row.username;
      const changes = [];
      const rolesAfter = pr ? [pr.role, ...pr.extra] : rolesBefore;
      if (rolesAfter.join() !== rolesBefore.join()) {
        changes.push({ k: 'role', from: rolesBefore.join(', '), to: rolesAfter.join(', ') });
        await recordStaffChange(db, { kind: 'role_change', target: { display: patch.display_name || was, discordId: patch.discord_id !== undefined ? patch.discord_id : row.discord_id }, before: rolesBefore, after: rolesAfter, actor: g.session });
      }
      if (patch.discord_id !== undefined && (patch.discord_id || null) !== (row.discord_id || null)) changes.push({ k: 'discord_id', from: row.discord_id || null, to: patch.discord_id });
      if (patch.display_name !== undefined && patch.display_name !== was) changes.push({ k: 'display_name', from: was, to: patch.display_name });
      if (changes.length) await logAudit(db, g.session.displayName, 'fiokok', 'acc_update', { target: patch.display_name || was, changes });
      const newDid = patch.discord_id !== undefined ? patch.discord_id : row.discord_id;
      const notes = [];
      if ((newDid || null) !== (row.discord_id || null)) {
        notes.push((await syncDiscordRoles({ discordId: row.discord_id, before: rolesBefore, after: [], by: g.session.displayName })).note);
        notes.push((await syncDiscordRoles({ discordId: newDid, before: [], after: rolesAfter, by: g.session.displayName })).note);
      } else if (rolesAfter.join() !== rolesBefore.join()) {
        notes.push((await syncDiscordRoles({ discordId: newDid, before: rolesBefore, after: rolesAfter, by: g.session.displayName })).note);
      }
      return NextResponse.json({ ok: true, discordNote: notes.filter(Boolean).join(' ') || null });
    }
    case 'password': {
      if (!pwOk(b.password)) return err(PW_MSG);
      const { data: row } = await db.from('admins').select('username,role,discord_id,display_name').eq('username', target).maybeSingle();
      if (!row) return err('Nincs ilyen fiók.', 404);
      if (!canManage(g.session, row.role)) return err(NO_RIGHT, 403);
      const { data, error } = await db.rpc('admin_set_password', { p_username: target, p_password: b.password });
      if (error) { console.error(error); return err('Nem sikerült megváltoztatni a jelszót.', 500); }
      if (data === false) return err('Nincs ilyen fiók.', 404);
      await logAudit(db, g.session.displayName, 'fiokok', 'acc_password', { target: row.display_name || row.username });
      return NextResponse.json({ ok: true });
    }
    case 'resetPasskeys': {
      const { data: row } = await db.from('admins').select('username,role,discord_id,display_name').eq('username', target).maybeSingle();
      if (!row) return err('Nincs ilyen fiók.', 404);
      if (!canManage(g.session, row.role)) return err(NO_RIGHT, 403);
      const { error } = await db.from('admin_passkeys').delete().eq('username', target);
      if (error) { console.error(error); return err('Nem sikerült törölni a passkey-ket.', 500); }
      const tp = await db.from('admin_totp').delete().eq('username', target);
      if (tp.error && !['PGRST205', '42P01'].includes(String(tp.error.code))) { console.error(tp.error); return err('Nem sikerült törölni a 6 jegyű kódot.', 500); }
      await logAudit(db, g.session.displayName, 'fiokok', 'acc_passkeys', { target: row.display_name || row.username });
      return NextResponse.json({ ok: true });
    }
    case 'delete': {
      if (target === g.session.username) return err('Magadat nem törölheted.');
      const row = await accountRow(db, target);
      if (!row) return err('Nincs ilyen fiók.', 404);
      if (!canManage(g.session, row.role)) return err(NO_RIGHT, 403);
      if (allRoles(row.role, row.extra_roles).includes('manager') && (await otherAdmins(db, target)) === 0) return err('Legalább egy manager fióknak maradnia kell.');
      const { error } = await db.from('admins').delete().eq('username', target);
      if (error) { console.error(error); return err('Nem sikerült törölni.', 500); }
      await logAudit(db, g.session.displayName, 'fiokok', 'acc_delete', { target: row.display_name || row.username, role: row.role, discord_id: row.discord_id || null });
      await recordStaffChange(db, { kind: 'removal', target: { display: row.display_name || row.username, discordId: row.discord_id }, before: allRoles(row.role, row.extra_roles), after: [], actor: g.session });
      const sync = await syncDiscordRoles({ discordId: row.discord_id, before: allRoles(row.role, row.extra_roles), after: [], by: g.session.displayName });
      return NextResponse.json({ ok: true, discordNote: sync.note });
    }
    default:
      return err('Ismeretlen művelet.');
  }
}
