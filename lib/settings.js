import { applyPointSettings, currentPointSettings, pointDefaults, validatePointSettings } from './points';

const KEY = 'panel';
const MISSING = ['PGRST205', '42P01'];
const TTL = 5 * 1000;
export const MAX_MAINTENANCE_HOURS = 168;
export const MAX_SCHEDULE_DAYS = 30;
export const LOCKABLE_ROLES = [['regulator', 'Regulátor'], ['moderator', 'Moderátor'], ['tester', 'Teszter']];
export const SESSION_HOURS = 8;

let cache = null;
export const clearPanelCache = () => { cache = null; };

const DEFAULT = { loginRoles: null, loginEnabled: true, maintenanceFrom: null, maintenanceUntil: null, maintenanceNote: '', revokeBelowAt: null, revoked: {}, updatedBy: null, updatedAt: null };

function derive(raw, missing = false) {
  const now = Date.now();
  const until = raw.maintenanceUntil ? new Date(raw.maintenanceUntil) : null;
  const from = raw.maintenanceFrom ? new Date(raw.maintenanceFrom) : null;
  const live = Boolean(until && until.getTime() > now);
  const maintenance = live && (!from || from.getTime() <= now);
  const scheduled = live && Boolean(from && from.getTime() > now);
  const legacyOff = raw.loginEnabled === false;
  const loginRoles = { regulator: true, moderator: true, tester: true, ...(raw.loginRoles || (legacyOff ? { regulator: false, moderator: false, tester: false } : {})) };
  return {
    missing, loginRoles, maintenance, scheduled,
    from: live && from ? from.toISOString() : null,
    until: live ? until.toISOString() : null,
    note: raw.maintenanceNote || '',
    revokeBelowAt: raw.revokeBelowAt || null,
    revoked: raw.revoked || {},
    updatedBy: raw.updatedBy || null,
    updatedAt: raw.updatedAt || null,
    anyLocked: maintenance || !loginRoles.regulator || !loginRoles.moderator || !loginRoles.tester,
  };
}

async function readRaw(db) {
  if (cache && Date.now() - cache.at < TTL) return cache;
  const { data, error } = await db.from('site_settings').select('value,updated_at,updated_by').eq('key', KEY).maybeSingle();
  if (error && !MISSING.includes(String(error.code))) console.error('site_settings:', error.message);
  const raw = data ? { ...DEFAULT, ...data.value, updatedBy: data.updated_by, updatedAt: data.updated_at } : { ...DEFAULT };
  cache = { at: Date.now(), raw, missing: Boolean(error && MISSING.includes(String(error.code))) };
  return cache;
}

export async function getPanelState(db) {
  const c = await readRaw(db);
  return derive(c.raw, c.missing);
}

export async function savePanelState(db, patch, by) {
  const { raw } = await readRaw(db);
  const next = { ...raw, ...patch };
  delete next.updatedBy; delete next.updatedAt; delete next.loginEnabled;
  next.loginRoles = { regulator: true, moderator: true, tester: true, ...(patch.loginRoles || raw.loginRoles || (raw.loginEnabled === false ? { regulator: false, moderator: false, tester: false } : {})) };
  const cut = Date.now() - SESSION_HOURS * 3600000;
  next.revoked = Object.fromEntries(Object.entries(next.revoked || {}).filter(([, t]) => Date.parse(t) > cut));
  if (next.revokeBelowAt && Date.parse(next.revokeBelowAt) <= cut) next.revokeBelowAt = null;
  const { error } = await db.from('site_settings').upsert({ key: KEY, value: next, updated_at: new Date().toISOString(), updated_by: by });
  clearPanelCache();
  return error;
}

export function lockFor(state, role) {
  if (role === 'manager') return null;
  if (state.maintenance) return 'maintenance';
  if (state.loginRoles?.[role] === false) return 'role';
  return null;
}

const fmt = (iso) => new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const ROLE_HU = { regulator: 'Regulátor', moderator: 'Moderátor', tester: 'Teszter', admin: 'Admin' };

export function lockText(state, role) {
  if (state.maintenance) {
    return { title: 'Karbantartás alatt', text: `Az admin panel jelenleg karbantartás alatt van, ezért ${fmt(state.until)}-ig nem tudsz belépni.`, note: state.note };
  }
  const off = ['regulator', 'moderator', 'tester'].filter((r) => state.loginRoles?.[r] === false);
  const who = role && ROLE_HU[role] ? `a(z) ${ROLE_HU[role]} szerepkörnek` : off.map((r) => ROLE_HU[r]).join(' és ') + ' szerepkörnek';
  return { title: 'A belépés ki van kapcsolva', text: `Az admin panelbe a belépés jelenleg le van tiltva ${who}. Kérd meg a managert, hogy kapcsolja vissza.`, note: '' };
}

export function scheduleText(state) {
  return { title: 'Közelgő karbantartás', text: `Az admin panel ${fmt(state.from)}-tól ${fmt(state.until)}-ig karbantartás alatt lesz, ezalatt nem lehet belépni.`, note: state.note };
}

export const PANEL_ACTIONS = {
  login: 'Belépések', maintenance: 'Karbantartás', revoke: 'Kijelentkeztetés', points: 'Pontrendszer', promote: 'Kézi promote pont',
  log_delete: 'Log törölve', tier_rollback: 'Tier visszaállítás', log_restore: 'Log visszaállítva', doc_edit: 'Dokumentum szerkesztve', doc_reset: 'Dokumentum visszaállítva az alapra',
  tournament_create: 'Tournament létrehozva', tournament_edit: 'Tournament szerkesztve', tournament_open: 'Tournament jelentkezés megnyitva',
  tournament_close: 'Tournament jelentkezés lezárva', tournament_start: 'Tournament elindítva', tournament_cancel: 'Tournament megszakítva',
  tournament_delete: 'Tournament törölve', tournament_kick: 'Tournament játékos eltávolítva', tournament_reopen: 'Tournament meccs újranyitva', tournament_retickets: 'Tournament csatornák újragenerálva',
  strike: 'Strike rendszer', tournament_result: 'Tournament eredmény rögzítve', tournament_walkover: 'Tournament walkover',
};
export async function logPanel(db, actor, action, detail) {
  const { error } = await db.from('panel_log').insert({ actor, action, detail: String(detail || '').slice(0, 500) });
  if (error && !MISSING.includes(String(error.code))) console.error('panel_log:', error.message);
}
export async function listPanelLog(db, limit = 40) {
  const { data, error } = await db.from('panel_log').select('id,created_at,actor,action,detail').order('id', { ascending: false }).limit(limit);
  return error ? [] : data || [];
}

const PKEY = 'points';
let pcache = null;
export async function loadPointSettings(db) {
  if (!pcache || Date.now() - pcache.at > 10 * 1000) {
    const { data, error } = await db.from('site_settings').select('value').eq('key', PKEY).maybeSingle();
    if (error && !MISSING.includes(String(error.code))) console.error('site_settings(points):', error.message);
    const v = data?.value && validatePointSettings(data.value);
    pcache = { at: Date.now(), custom: Boolean(v?.value) };
    applyPointSettings(v?.value || pointDefaults());
  }
  return currentPointSettings();
}
export async function savePointSettings(db, value, by) {
  const { error } = await db.from('site_settings').upsert({ key: PKEY, value, updated_at: new Date().toISOString(), updated_by: by });
  pcache = null;
  return error;
}
export const isPointCustom = () => Boolean(pcache?.custom);
