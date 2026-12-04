import crypto from 'node:crypto';
import { adminDb } from './admin';
import { logAudit } from './audit';
import { discordConfigured } from './discord';
import { clientIp } from './security';

export const DEV_COOKIE = 'lt_dev';
export const DEV_REQ = 'lt_devreq';
export const REQ_TTL_MIN = 10;
const secure = process.env.NODE_ENV === 'production';
export const devCookieOpts = { httpOnly: true, sameSite: 'strict', secure, path: '/', maxAge: 60 * 60 * 24 * 365 };
export const reqCookieOpts = { httpOnly: true, sameSite: 'strict', secure, path: '/', maxAge: REQ_TTL_MIN * 60 };
const MISSING = ['PGRST205', '42P01'];
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export const deviceHash = (token) => crypto.createHmac('sha256', process.env.ADMIN_SESSION_SECRET || '').update(`device:${token}`).digest('hex');
export const newDeviceToken = () => crypto.randomBytes(32).toString('base64url');
export const validToken = (t) => TOKEN_RE.test(String(t || ''));
export const deviceApprovalOn = () => process.env.DEVICE_APPROVAL !== 'off' && discordConfigured();

export function deviceLabel(ua = '') {
  const b = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Ismeretlen böngésző';
  const o = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad|iOS/.test(ua) ? 'iOS' : /Mac OS X|Macintosh/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'ismeretlen rendszer';
  return `${b} · ${o}`;
}
const code = () => Array.from(crypto.randomBytes(4), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');

export async function checkDevice(req, username) {
  if (!deviceApprovalOn()) return { state: 'ok' };
  const db = adminDb();
  const cookie = req.cookies.get(DEV_COOKIE)?.value;
  const token = validToken(cookie) ? cookie : newDeviceToken();
  const h = deviceHash(token);

  if (token === cookie) {
    const { data, error } = await db.from('admin_devices').select('id').eq('username', username).eq('device_hash', h).maybeSingle();
    if (error) {
      if (MISSING.includes(String(error.code))) return { state: 'ok' };
      console.error('admin_devices:', error.message);
      return { state: 'error', error: 'Adatbázis hiba, próbáld újra.' };
    }
    if (data) {
      db.from('admin_devices').update({ last_seen_at: new Date().toISOString() }).eq('id', data.id).then(() => {}, () => {});
      return { state: 'ok', token };
    }
  }

  const since = new Date(Date.now() - REQ_TTL_MIN * 60000).toISOString();
  const open = await db.from('admin_device_requests').select('id,code').eq('username', username).eq('device_hash', h).eq('status', 'pending').gte('created_at', since).order('id', { ascending: false }).limit(1);
  if (open.error) {
    if (MISSING.includes(String(open.error.code))) return { state: 'ok' };
    console.error('admin_device_requests:', open.error.message);
    return { state: 'error', error: 'Adatbázis hiba, próbáld újra.' };
  }
  if (open.data?.length) return { state: 'pending', token, requestId: open.data[0].id, code: open.data[0].code };

  const hour = new Date(Date.now() - 3600 * 1000).toISOString();
  const recent = await db.from('admin_device_requests').select('id', { count: 'exact', head: true }).eq('username', username).gte('created_at', hour);
  if ((recent.count || 0) >= 6) return { state: 'error', error: 'Túl sok eszköz-jóváhagyási kérés, próbáld újra egy óra múlva.' };

  const ua = (req.headers.get('user-agent') || '').slice(0, 200);
  const { data: acc } = await db.from('admins').select('display_name,discord_id').eq('username', username).maybeSingle();
  const row = { username, display_name: acc?.display_name || username, discord_id: acc?.discord_id || null, device_hash: h, code: code(), label: deviceLabel(ua), ip: clientIp(req), ua };
  const ins = await db.from('admin_device_requests').insert(row).select('id,code').single();
  if (ins.error) { console.error('admin_device_requests insert:', ins.error.message); return { state: 'error', error: 'Nem sikerült elindítani a jóváhagyást, próbáld újra.' }; }
  await logAudit(db, row.display_name, 'eszkozok', 'dev_request', { target: row.display_name, label: row.label, ip: row.ip, code: ins.data.code });
  return { state: 'pending', token, requestId: ins.data.id, code: ins.data.code };
}

export async function consumeApproved(db, requestId, username, hash, req) {
  const { data, error } = await db.from('admin_device_requests').update({ status: 'used' }).eq('id', requestId).eq('username', username).eq('device_hash', hash).eq('status', 'approved').select('id,label,ip,ua').maybeSingle();
  if (error || !data) return false;
  await db.from('admin_devices').upsert({ username, device_hash: hash, label: data.label, ip: data.ip, ua: data.ua, approved_at: new Date().toISOString(), last_seen_at: new Date().toISOString() }, { onConflict: 'username,device_hash' });
  await logAudit(db, username, 'eszkozok', 'dev_added', { target: username, label: data.label, ip: data.ip });
  return true;
}

export const currentDeviceHash = (token) => (validToken(token) ? deviceHash(token) : null);

export async function listDevices(db, { username, all = false }, mine = null) {
  let q = db.from('admin_devices').select('id,username,label,ip,approved_at,last_seen_at,device_hash').order('last_seen_at', { ascending: false, nullsFirst: false }).limit(500);
  if (!all) q = q.eq('username', username);
  const { data, error } = await q;
  if (error) return { devices: [], missing: MISSING.includes(String(error.code)), error: MISSING.includes(String(error.code)) ? null : error.message };
  return { devices: (data || []).map(({ device_hash, ...d }) => ({ ...d, current: Boolean(mine) && device_hash === mine })), missing: false };
}

export async function removeDeviceRow(db, id, username = null) {
  let q = db.from('admin_devices').delete().eq('id', id);
  if (username) q = q.eq('username', username);
  const { data, error } = await q.select('id,username,label,ip').maybeSingle();
  if (error) { console.error('admin_devices delete:', error.message); return null; }
  return data || null;
}
