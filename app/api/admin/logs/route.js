import { NextResponse } from 'next/server';
import { atLeast, canControl, getSession } from '../../../../lib/admin';
import { invalidate, remember } from '../../../../lib/cache';
import { LOG_CATS, LOG_DAYS, MANAGER_ONLY_CATS, deleteLog, getLogs, getTrash, restoreLog, restoreRange } from '../../../../lib/logs';

export const dynamic = 'force-dynamic';

const err = (error, status = 400) => NextResponse.json({ error }, { status });
const MISSING = ['PGRST205', '42P01'];

export async function GET(req) {
  const s = await getSession();
  if (!s) return err('Nincs jogosultság.', 401);
  if (!atLeast(s, 'coowner')) return err('A logokat csak co-owner vagy manager nézheti meg.', 403);
  const sp = new URL(req.url).searchParams;
  const cat = sp.get('cat') || LOG_CATS[0][0];
  const days = LOG_DAYS.includes(Number(sp.get('days'))) ? Number(sp.get('days')) : 30;
  const manager = canControl(s);
  if ((cat === 'torolt' || MANAGER_ONLY_CATS.includes(cat)) && !manager) return err('Ezt a naplót csak manager nézheti meg.', 403);
  if (cat === 'torolt') {
    try {
      return NextResponse.json({ entries: await remember(`logs:torolt:${days}`, 20 * 1000, () => getTrash(days)) });
    } catch (e) {
      console.error('logs (kuka):', e?.message || e);
      return err(MISSING.includes(String(e?.code)) ? 'A törölt logokhoz futtasd le az sql/update_logs_restore.sql fájlt a Supabase SQL Editorban.' : 'A törölt logok nem tölthetők be.', 500);
    }
  }
  if (cat !== 'osszes' && !LOG_CATS.some(([k]) => k === cat)) return err('Ismeretlen kategória.');
  const system = manager;
  try {
    return NextResponse.json({ entries: await remember(`logs:${cat}:${days}:${system ? 'm' : 'a'}`, 20 * 1000, () => getLogs(cat, days, { system })) });
  } catch (e) {
    console.error('logs:', e?.message || e);
    return err(cat === 'fiokok' && MISSING.includes(String(e?.code))
      ? 'A staff fiók napló táblája hiányzik: futtasd le az sql/update_logs_restore.sql fájlt a Supabase SQL Editorban.'
      : 'A napló nem tölthető be (hiányzik egy tábla? Futtasd le az sql/full_setup.sql fájlt).', 500);
  }
}

export async function POST(req) {
  const s = await getSession();
  if (!s) return err('Nincs jogosultság.', 401);
  if (s.role !== 'manager') return err('Logot csak manager állíthat vissza.', 403);
  const b = await req.json().catch(() => null);
  let out;
  if (b?.action === 'restore') out = await restoreLog(b.trashId, s.displayName);
  else if (b?.action === 'restoreRange') out = await restoreRange(b, s.displayName);
  else return err('Ismeretlen művelet.');
  invalidate('logs:');
  if (out.error) return err(out.error);
  return NextResponse.json(out);
}

export async function DELETE(req) {
  const s = await getSession();
  if (!s) return err('Nincs jogosultság.', 401);
  if (s.role !== 'manager') return err('Logot csak manager törölhet.', 403);
  const b = await req.json().catch(() => null);
  const out = await deleteLog(b?.id, s.displayName, b?.entry);
  invalidate('logs:');
  if (out.error) return err(out.error);
  return NextResponse.json({ ok: true });
}
