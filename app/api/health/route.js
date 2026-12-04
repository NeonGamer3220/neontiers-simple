import { NextResponse } from 'next/server';
import { adminConfigured, adminDb } from '../../../lib/admin';
import { syncIncidentsThrottled } from '../../../lib/system';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  let db = 'nincs beállítva';
  if (adminConfigured()) {
    try {
      const { error } = await adminDb().from('admins').select('username', { head: true, count: 'exact' }).limit(1);
      db = error ? 'hiba' : 'ok';
    } catch { db = 'hiba'; }
  }
  const fromBot = (req.headers.get('user-agent') || '').includes('NeonTiersBot');
  if (db === 'ok' && !fromBot) await Promise.race([syncIncidentsThrottled().catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
  const ok = db === 'ok' || db === 'nincs beállítva';
  return NextResponse.json({ ok, db, time: new Date().toISOString() }, { status: ok ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
}
