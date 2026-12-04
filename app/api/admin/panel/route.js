import { NextResponse } from 'next/server';
import { adminDb, canControl, getSession } from '../../../../lib/admin';
import { pointDefaults, validatePointSettings } from '../../../../lib/points';
import { LOCKABLE_ROLES, MAX_MAINTENANCE_HOURS, MAX_SCHEDULE_DAYS, getPanelState, logPanel, savePanelState, savePointSettings } from '../../../../lib/settings';
import { clearStatsCache } from '../../../../lib/stats';

export const dynamic = 'force-dynamic';
const err = (error, status = 400) => NextResponse.json({ error }, { status });
const MISSING = ['PGRST205', '42P01'];
const SNOW = /^\d{5,25}$/;
const fmt = (iso) => new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'medium', timeStyle: 'short' });

async function guard() {
  const s = await getSession();
  if (!s) return { res: err('Nincs jogosultság.', 401) };
  if (!canControl(s)) return { res: err('A kezelőfelületet csak a manager használhatja.', 403) };
  return { session: s };
}

export async function GET() {
  const g = await guard();
  if (g.res) return g.res;
  return NextResponse.json(await getPanelState(adminDb()));
}

export async function POST(req) {
  const g = await guard();
  if (g.res) return g.res;
  const b = await req.json().catch(() => null);
  if (!b) return err('Hibás kérés.');
  const db = adminDb();
  const me = g.session.displayName;
  const state = await getPanelState(db);
  const needTable = () => (state.missing ? err('Hiányzik a site_settings tábla. Futtasd le az sql/site_settings.sql fájlt a Supabase-ben.', 500) : null);
  const saved = async (patch, action, detail) => {
    const e = await savePanelState(db, patch, me);
    if (e) { console.error(e); return err('Nem sikerült menteni.', 500); }
    await logPanel(db, me, action, detail);
    return NextResponse.json(await getPanelState(db));
  };

  switch (b.action) {
    case 'login_role': {
      const t = needTable(); if (t) return t;
      const role = LOCKABLE_ROLES.find(([k]) => k === b.role);
      if (!role || typeof b.enabled !== 'boolean') return err('Hibás kérés.');
      return saved({ loginRoles: { ...state.loginRoles, [role[0]]: b.enabled } }, 'login', `${role[1]} belépés: ${b.enabled ? 'bekapcsolva' : 'kikapcsolva'}`);
    }
    case 'maintenance_start': {
      const t = needTable(); if (t) return t;
      const hours = Number(b.hours);
      if (!Number.isFinite(hours) || hours < 0.25 || hours > MAX_MAINTENANCE_HOURS) return err(`A karbantartás hossza 0,25 és ${MAX_MAINTENANCE_HOURS} óra között lehet.`);
      let from = Date.now();
      if (b.from) {
        from = Date.parse(b.from);
        if (!Number.isFinite(from)) return err('Hibás kezdési időpont.');
        if (from < Date.now() - 60000) return err('A kezdési időpont nem lehet a múltban.');
        if (from > Date.now() + MAX_SCHEDULE_DAYS * 86400000) return err(`Legfeljebb ${MAX_SCHEDULE_DAYS} nappal előre ütemezhető.`);
        if (from < Date.now()) from = Date.now();
      }
      const until = from + hours * 3600000;
      const note = String(b.note || '').trim().slice(0, 200);
      const scheduled = from > Date.now() + 60000;
      return saved({ maintenanceFrom: new Date(from).toISOString(), maintenanceUntil: new Date(until).toISOString(), maintenanceNote: note },
        'maintenance', `${scheduled ? 'Ütemezett karbantartás' : 'Karbantartás indítva'}: ${fmt(new Date(from))} – ${fmt(new Date(until))}${note ? ` (${note})` : ''}`);
    }
    case 'maintenance_stop': {
      const t = needTable(); if (t) return t;
      return saved({ maintenanceFrom: null, maintenanceUntil: null, maintenanceNote: '' }, 'maintenance', state.scheduled ? 'Ütemezett karbantartás törölve' : 'Karbantartás befejezve');
    }
    case 'revoke': {
      const t = needTable(); if (t) return t;
      const now = new Date().toISOString();
      if (b.scope === 'below') {
        return saved({ revokeBelowAt: now }, 'revoke', 'Minden regulátor és teszter kijelentkeztetve');
      }
      if (b.scope === 'user') {
        const u = String(b.username || '').toLowerCase();
        if (u === g.session.username) return err('Magadat nem jelentkeztetheted ki ezzel a gombbal (használd a Kilépést).');
        const { data } = await db.from('admins').select('username,display_name').eq('username', u).maybeSingle();
        if (!data) return err('Ismeretlen fiók.');
        return saved({ revoked: { ...state.revoked, [u]: now } }, 'revoke', `${data.display_name || data.username} kijelentkeztetve`);
      }
      return err('Hibás kérés.');
    }
    case 'points':
    case 'points_reset': {
      const t = needTable(); if (t) return t;
      let value;
      if (b.action === 'points_reset') value = pointDefaults();
      else {
        const v = validatePointSettings(b.settings);
        if (v.error) return err(v.error);
        value = v.value;
      }
      const e = await savePointSettings(db, value, me);
      if (e) { console.error(e); return err('Nem sikerült menteni.', 500); }
      clearStatsCache();
      await logPanel(db, me, 'points', b.action === 'points_reset' ? 'Pontrendszer visszaállítva az alapértékekre' : 'Pontrendszer beállításai módosítva');
      return NextResponse.json({ ok: true });
    }
    case 'promote_add': {
      const id = String(b.discord_id || '');
      const delta = Number(b.delta);
      const reason = String(b.reason || '').trim();
      if (!SNOW.test(id)) return err('Válassz egy staff tagot.');
      if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 20) return err('A módosítás egész szám lehet (nem nulla, legfeljebb ±20).');
      if (reason.length < 3 || reason.length > 200) return err('Az indok 3 és 200 karakter között legyen.');
      const [st, ad] = await Promise.all([
        db.from('staff').select('name').eq('discord_id', id).maybeSingle(),
        db.from('admins').select('display_name,username').eq('discord_id', id).limit(1),
      ]);
      const name = st.data?.name || ad.data?.[0]?.display_name || ad.data?.[0]?.username;
      if (!name) return err('Ismeretlen staff tag.');
      const { error } = await db.from('promote_log').insert({ discord_id: id, delta, reason, created_by: me });
      if (error) {
        if (MISSING.includes(String(error.code))) return err('Hiányzik a promote_log tábla. Futtasd le az sql/tester_role.sql fájlt.', 500);
        console.error(error); return err('Nem sikerült menteni.', 500);
      }
      clearStatsCache();
      await logPanel(db, me, 'promote', `${name}: ${delta > 0 ? '+' : ''}${delta} promote pont (${reason})`);
      return NextResponse.json({ ok: true });
    }
    default:
      return err('Ismeretlen művelet.');
  }
}
