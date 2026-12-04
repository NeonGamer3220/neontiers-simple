import crypto from 'node:crypto';
import { allRoles, splitRoles } from './roles';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { createClient } from '@supabase/supabase-js';
import { supabaseUrl } from './env';
import { getPanelState, lockFor, lockText } from './settings';
import { clearRoleCache, discordRoleBlock } from './discordRoles';

export const COOKIE = 'lt_admin';
const MAX_AGE = 60 * 60 * 8;

const secret = () => process.env.ADMIN_SESSION_SECRET || '';
const sign = (v) => crypto.createHmac('sha256', secret()).update(v).digest('hex');
const safeEq = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

export const adminConfigured = () => Boolean(secret().length >= 16 && process.env.SUPABASE_SERVICE_KEY && supabaseUrl());

export const USERNAME_RE = /^[a-z0-9_-]{3,32}$/;
export const DISPLAY_RE = /^[A-Za-z0-9_-]{3,32}$/;
export async function checkLogin(username, password) {
  const u = String(username || '').trim().toLowerCase();
  if (!adminConfigured() || !USERNAME_RE.test(u) || !password || String(password).length > 200) return null;
  const { data, error } = await adminDb().rpc('verify_admin', { p_username: u, p_password: String(password) });
  if (error) { console.error(error); return null; }
  return data === true ? u : null;
}

// Token: "név.lejárat.sid.aláírás" (sid = munkamenet azonosító, lásd lib/sessions.js). A régi, sid nélküli "név.lejárat.aláírás" token is érvényes marad lejáratig.
export const makeToken = (user, sid = '') => {
  const body = `${user}.${Date.now() + MAX_AGE * 1000}${sid ? `.${sid}` : ''}`;
  return `${body}.${sign(body)}`;
};
export const SID_RE = /^[A-Za-z0-9_-]{22}$/;
export const cookieOpts = { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: MAX_AGE };

export const ROLES = ['tester', 'moderator', 'regulator', 'admin', 'coowner', 'manager'];
export const LIMITED_ROLES = ['tester', 'moderator'];
export const roleLabel = (r) => ({ tester: 'Teszter', moderator: 'Moderátor', regulator: 'Regulátor', manager: 'Manager', coowner: 'Co-owner', admin: 'Admin' }[r] || r);
export const canControl = (session) => Boolean(session && (Array.isArray(session.roles) ? session.roles : [session.role]).includes('manager'));
export const atLeast = (session, role) => ROLES.indexOf(session?.role) >= ROLES.indexOf(role);
export const closedDays = (session) => (atLeast(session, 'admin') ? 30 : 7);

const PK_MISSING = ['PGRST205', '42P01'];
async function needsPasskey(db, username) {
  const [pk, tp] = await Promise.all([
    db.from('admin_passkeys').select('id', { count: 'exact', head: true }).eq('username', username),
    db.from('admin_totp').select('username', { count: 'exact', head: true }).eq('username', username),
  ]);
  if (pk.error) {
    if (PK_MISSING.includes(String(pk.error.code))) return false;
    console.error('admin_passkeys:', pk.error.message);
    return true;
  }
  if ((pk.count || 0) > 0) return false;
  // 6 jegyű kód (TOTP) is elfogadott 2. lépés; ha a tábla még hiányzik, csak a passkey számít.
  if (tp.error) {
    if (!PK_MISSING.includes(String(tp.error.code))) console.error('admin_totp:', tp.error.message);
    return true;
  }
  return (tp.count || 0) === 0;
}

export async function getSession() {
  const s = await getStaffSession();
  return s && !LIMITED_ROLES.includes(s.role) ? s : null;
}

export async function getStaffSession() {
  const s = await getSessionRaw();
  return s && !s.needsPasskey && !s.locked ? s : null;
}

export async function loginBlock(username) {
  const db = adminDb();
  const [state, { data }] = await Promise.all([getPanelState(db), db.from('admins').select('role,discord_id').eq('username', username).maybeSingle()]);
  const role = data?.role || 'regulator';
  if (state.anyLocked && lockFor(state, role)) {
    const t = lockText(state, role);
    return `${t.title}: ${t.text}`;
  }
  const noRole = await discordRoleBlock({ username, role, discordId: data?.discord_id || null });
  return noRole ? `${noRole.title}: ${noRole.text}` : null;
}

const SESSION_TTL = 15 * 1000;
const sessCache = new Map();
const sidCache = new Map();
export const clearSessionCache = () => { sessCache.clear(); sidCache.clear(); clearRoleCache(); };

// Él-e még a munkamenet (nem léptették ki a Fiókom oldalon)? A tábla hiányánál / adatbázis hibánál nem léptetünk ki senkit.
const SID_MISSING = ['PGRST205', '42P01'];
async function sidAlive(user, sid) {
  const hit = sidCache.get(sid);
  if (hit && Date.now() - hit.at < SESSION_TTL) return hit.ok;
  const db = adminDb();
  const { data, error } = await db.from('admin_sessions').select('username,last_seen').eq('sid', sid).maybeSingle();
  if (error) {
    if (!SID_MISSING.includes(String(error.code))) console.error('admin_sessions:', error.message);
    return true;
  }
  const ok = Boolean(data && data.username === user);
  if (ok && Date.now() - Date.parse(data.last_seen) > 60 * 1000) {
    await db.from('admin_sessions').update({ last_seen: new Date().toISOString() }).eq('sid', sid);
  }
  if (sidCache.size > 500) sidCache.clear();
  sidCache.set(sid, { at: Date.now(), ok });
  return ok;
}

export const getSessionRaw = cache(async function getSessionRaw() {
  const [s, panel] = await Promise.all([loadSessionRaw(), adminConfigured() ? getPanelState(adminDb()) : null]);
  if (!s) return s;
  const rv = panel.revoked?.[s.username];
  if (rv && s.issuedAt <= Date.parse(rv)) return null;
  if (panel.revokeBelowAt && !atLeast(s, 'admin') && s.issuedAt <= Date.parse(panel.revokeBelowAt)) return null;
  const noRole = await discordRoleBlock(s);
  if (noRole) return { ...s, locked: { discord: noRole } };
  if (s.needsPasskey) return s;
  const lock = lockFor(panel, s.role);
  return lock ? { ...s, locked: { state: panel, role: s.role } } : s;
});

async function loadSessionRaw() {
  if (!adminConfigured()) return null;
  const t = (await cookies()).get(COOKIE)?.value || '';
  const parts = t.split('.');
  const [user, exp] = parts;
  const sid = parts.length === 4 ? parts[2] : '';
  const sig = parts[parts.length - 1];
  if (parts.length !== 3 && parts.length !== 4) return null;
  if (!(user && exp && sig && Number(exp) > Date.now() && safeEq(sig, sign(parts.slice(0, -1).join('.'))))) return null;
  if (sid && !SID_RE.test(sid)) return null;
  const issuedAt = Number(exp) - MAX_AGE * 1000;
  const hit = sessCache.get(user);
  const fresh = hit && Date.now() - hit.at < SESSION_TTL;
  // A munkamenet élő-e és a fiók adatai egymástól függetlenek: egyszerre kérdezzük le őket, nem egymás után.
  const [alive, value0] = await Promise.all([sid ? sidAlive(user, sid) : true, fresh ? null : loadSession(user)]);
  if (!alive) return null;
  if (fresh) return hit.value && { ...hit.value, issuedAt, sid };
  const value = value0;
  if (value && !value.needsPasskey) {
    if (sessCache.size > 200) sessCache.clear();
    sessCache.set(user, { at: Date.now(), value });
  } else sessCache.delete(user);
  return value && { ...value, issuedAt, sid };
}

async function loadSession(user) {
  const db = adminDb();
  let q = await db.from('admins').select('username,role,discord_id,display_name,extra_roles').eq('username', user).maybeSingle();
  if (q.error) q = await db.from('admins').select('username,role,discord_id,display_name').eq('username', user).maybeSingle();
  if (q.error) q = await db.from('admins').select('username,role,discord_id').eq('username', user).maybeSingle();
  const data = q.data;
  if (!data) return null;
  const [pl, needs] = await Promise.all([
    data.discord_id ? db.from('players').select('mc_uuid,mc_name').eq('discord_id', data.discord_id).maybeSingle() : Promise.resolve({ data: null }),
    needsPasskey(db, data.username),
  ]);
  const p = pl.data;
  return {
    needsPasskey: needs,
    username: data.username, displayName: data.display_name || data.username,
    role: splitRoles(allRoles(ROLES.includes(data.role) ? data.role : 'regulator', data.extra_roles)).role, roles: allRoles(ROLES.includes(data.role) ? data.role : 'regulator', data.extra_roles), discordId: data.discord_id || null, mcUuid: p?.mc_uuid || null, mcName: p?.mc_name || null,
  };
}
export const isAdmin = async () => Boolean(await getSession());

let _adminDb = null;
export const adminDb = () => (_adminDb ||= createClient(supabaseUrl(), process.env.SUPABASE_SERVICE_KEY, { auth: { persistSession: false } }));

const hits = new Map();
export const tooMany = (ip, limit = 8) => {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  arr.push(now);
  hits.set(ip, arr);
  return arr.length > limit;
};
