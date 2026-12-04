import { NextResponse } from 'next/server';
import { DEV_COOKIE, currentDeviceHash, listDevices, removeDeviceRow } from '../../../../lib/devices';
import { adminDb, canControl, getStaffSession } from '../../../../lib/admin';
import { logAudit } from '../../../../lib/audit';
import { getPanelState, savePanelState } from '../../../../lib/settings';

export const dynamic = 'force-dynamic';
const err = (error, status = 400) => NextResponse.json({ error }, { status });

export async function GET(req) {
  const s = await getStaffSession();
  if (!s) return err('Nincs jogosultság.', 401);
  const manager = canControl(s);
  const all = manager && new URL(req.url).searchParams.get('all') === '1';
  const r = await listDevices(adminDb(), { username: s.username, all }, currentDeviceHash(req.cookies.get(DEV_COOKIE)?.value));
  if (r.error) return err('Az eszközök nem tölthetők be.', 500);
  const names = new Map();
  if (all) {
    const { data } = await adminDb().from('admins').select('username,display_name');
    for (const a of data || []) names.set(a.username, a.display_name || a.username);
  }
  return NextResponse.json({ devices: r.devices.map((d) => ({ ...d, name: names.get(d.username) || d.username })), me: s.username, manager, missing: r.missing });
}

async function signOutUser(db, username, by) {
  const state = await getPanelState(db);
  await savePanelState(db, { revoked: { ...state.revoked, [username]: new Date().toISOString() } }, by);
}

export async function POST(req) {
  const s = await getStaffSession();
  if (!s) return err('Nincs jogosultság.', 401);
  const manager = canControl(s);
  const b = await req.json().catch(() => null);
  if (!b) return err('Hibás kérés.');
  const db = adminDb();
  const signOut = b.signOut === true;

  if (b.action === 'remove') {
    const id = Number(b.id);
    if (!Number.isInteger(id)) return err('Hibás eszköz.');
    const gone = await removeDeviceRow(db, id, manager ? null : s.username);
    if (!gone) return err('Az eszköz nem található, vagy nincs jogosultságod hozzá.', 404);
    const own = gone.username === s.username;
    await logAudit(db, s.displayName, 'eszkozok', 'dev_remove', { target: own ? s.displayName : gone.username, label: gone.label, ip: gone.ip, own, signOut });
    if (signOut && !own) await signOutUser(db, gone.username, s.displayName);
    if (signOut && own) await signOutUser(db, s.username, s.displayName);
    return NextResponse.json({ ok: true, signedOut: signOut && own });
  }

  if (b.action === 'remove_all') {
    const target = manager && b.username ? String(b.username).toLowerCase() : s.username;
    const own = target === s.username;
    const { data, error } = await db.from('admin_devices').delete().eq('username', target).select('id');
    if (error) { console.error('admin_devices delete all:', error.message); return err('Nem sikerült törölni.', 500); }
    if (!data?.length) return err('Nincs törölhető eszköz.', 404);
    await logAudit(db, s.displayName, 'eszkozok', 'dev_remove_all', { target: own ? s.displayName : target, count: data.length, own, signOut });
    if (signOut) await signOutUser(db, target, s.displayName);
    return NextResponse.json({ ok: true, count: data.length, signedOut: signOut && own });
  }
  return err('Ismeretlen művelet.');
}
