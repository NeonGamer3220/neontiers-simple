import { NextResponse } from 'next/server';
import { getStaffSession } from '../../../../lib/admin';
import { loadNotifications, markSeen } from '../../../../lib/notifications';

export const dynamic = 'force-dynamic';
const err = (error, status = 400) => NextResponse.json({ error }, { status });

export async function GET() {
  const s = await getStaffSession();
  if (!s) return err('Nincs jogosultság.', 401);
  try {
    return NextResponse.json(await loadNotifications(s), { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('notifications:', e?.message || e);
    return err('Az értesítések nem tölthetők be.', 500);
  }
}

export async function POST(req) {
  const s = await getStaffSession();
  if (!s) return err('Nincs jogosultság.', 401);
  const b = await req.json().catch(() => null);
  if (b?.action !== 'seen') return err('Ismeretlen művelet.');
  return NextResponse.json({ ok: true, saved: await markSeen(s) });
}
