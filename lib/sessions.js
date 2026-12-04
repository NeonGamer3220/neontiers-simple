import crypto from 'node:crypto';
import { adminDb, clearSessionCache, makeToken } from './admin';
import { deviceLabel } from './devices';
import { clientIp } from './security';
import { getPanelState, savePanelState } from './settings';

const MISSING = ['PGRST205', '42P01'];
const LIST_HOURS = 8; // ugyanennyi a belépés érvényessége (lib/admin.js MAX_AGE)

export function maskIp(ip) {
  const s = String(ip || '');
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(s)) return s.replace(/\.\d{1,3}$/, '.x');
  if (s.includes(':')) return `${s.split(':').slice(0, 3).join(':')}:x`;
  return s || 'ismeretlen';
}

// Új munkamenet felvétele + a hozzá tartozó süti érték. Ha a tábla még nincs létrehozva, régi (sid nélküli) tokent ad.
export async function sessionToken(req, user) {
  const sid = crypto.randomBytes(16).toString('base64url');
  const now = new Date().toISOString();
  const db = adminDb();
  const { error } = await db.from('admin_sessions').insert({
    sid, username: user, label: deviceLabel(req.headers.get('user-agent') || ''), ip: clientIp(req), created_at: now, last_seen: now,
  });
  if (error) {
    if (!MISSING.includes(String(error.code))) console.error('admin_sessions insert:', error.message);
    return makeToken(user);
  }
  db.from('admin_sessions').delete().lt('created_at', new Date(Date.now() - 2 * 86400000).toISOString()).then(() => {}, () => {});
  return makeToken(user, sid);
}

export async function listSessions(user, currentSid) {
  const cut = new Date(Date.now() - LIST_HOURS * 3600000).toISOString();
  const { data, error } = await adminDb().from('admin_sessions').select('sid,label,ip,created_at,last_seen').eq('username', user).gte('created_at', cut).order('last_seen', { ascending: false });
  if (error) return { missingTable: MISSING.includes(String(error.code)), error: true, list: [] };
  return { list: (data || []).map((r) => ({ sid: r.sid, label: r.label || 'Ismeretlen eszköz', ip: maskIp(r.ip), createdAt: r.created_at, lastSeen: r.last_seen, current: r.sid === currentSid })) };
}

export async function endSession(user, sid) {
  if (!sid) return;
  await adminDb().from('admin_sessions').delete().eq('sid', sid).eq('username', user);
  clearSessionCache();
}

export async function revokeOne(user, sid) {
  const { data, error } = await adminDb().from('admin_sessions').delete().eq('sid', sid).eq('username', user).select('sid');
  clearSessionCache();
  return error ? { error } : { count: data?.length || 0 };
}

// Minden más munkamenet kiléptetése (a régi, sid nélküliek is): a felhasználó "kiléptetési időbélyegét" előreállítjuk,
// a jelenlegi munkamenet pedig új tokent kap (ugyanazzal a sid-del), ezért az marad bent. Visszaadja az új süti értéket.
export async function revokeOthers(user, currentSid, by) {
  const db = adminDb();
  const state = await getPanelState(db);
  const err = await savePanelState(db, { revoked: { ...state.revoked, [user]: new Date().toISOString() } }, by);
  if (err) { console.error('revoke:', err.message); return { error: true }; }
  if (currentSid) await db.from('admin_sessions').delete().eq('username', user).neq('sid', currentSid);
  else await db.from('admin_sessions').delete().eq('username', user);
  clearSessionCache();
  await new Promise((r) => setTimeout(r, 5)); // az új token kiállítási ideje biztosan az időbélyeg után legyen
  return { token: makeToken(user, currentSid || '') };
}
