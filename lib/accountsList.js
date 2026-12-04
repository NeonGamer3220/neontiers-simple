import { adminDb, atLeast } from './admin';
import { invalidate, remember } from './cache';

export const MANAGERS_MANAGE_ALL = true;
export const fullAccess = (session) => (MANAGERS_MANAGE_ALL ? atLeast(session, 'admin') : atLeast(session, 'manager'));

export const clearAccountsCache = () => invalidate('accounts');
export const listAccounts = () => remember('accounts', 15 * 1000, listAccountsUncached);

async function listAccountsUncached() {
  const db = adminDb();
  const [first, pks, tps, ws, mt] = await Promise.all([
    db.from('admins').select('username,display_name,role,extra_roles,discord_id,created_at').order('username'),
    db.from('admin_passkeys').select('username'),
    db.from('admin_totp').select('username'),
    db.from('admin_warnings').select('username,kind,expires_at'),
    db.from('mode_testers').select('discord_id,gamemode'),
  ]);
  let q = first;
  if (q.error) q = await db.from('admins').select('username,display_name,role,discord_id,created_at').order('username');
  if (q.error) q = await db.from('admins').select('username,role,discord_id,created_at').order('username');
  if (q.error) return null;
  const pkCount = {};
  for (const r of pks.data || []) pkCount[r.username] = (pkCount[r.username] || 0) + 1;
  const totp = new Set((tps.data || []).map((r) => r.username));
  const warns = {}, verbals = {};
  const now = Date.now();
  for (const r of ws.data || []) {
    if (r.kind === 'verbal') verbals[r.username] = (verbals[r.username] || 0) + 1;
    else if (r.expires_at && new Date(r.expires_at).getTime() > now) warns[r.username] = (warns[r.username] || 0) + 1;
  }
  const modes = {};
  for (const r of mt.data || []) (modes[r.discord_id] ||= []).push(r.gamemode);
  const dids = [...new Set(q.data.map((a) => a.discord_id).filter(Boolean))];
  const mc = {};
  if (dids.length) {
    const pl = await db.from('players').select('discord_id,mc_uuid,mc_name').in('discord_id', dids);
    for (const r of pl.data || []) if (!mc[r.discord_id]) mc[r.discord_id] = r;
  }
  const accounts = q.data.map((a) => ({ ...a, mc_uuid: mc[a.discord_id]?.mc_uuid || null, mc_name: mc[a.discord_id]?.mc_name || null, display_name: a.display_name || a.username, passkeys: pkCount[a.username] || 0, totp: totp.has(a.username), warns: warns[a.username] || 0, verbals: verbals[a.username] || 0, modes: modes[a.discord_id] || [] }));
  return accounts;
}
