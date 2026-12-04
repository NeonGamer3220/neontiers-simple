import { NextResponse } from 'next/server';
import { atLeast, getSession } from '../../../../lib/admin';
import { getStaffWork } from '../../../../lib/staffWork';

export const dynamic = 'force-dynamic';

export async function GET() {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: 'Nincs jogosultság.' }, { status: 401 });
  if (!atLeast(s, 'manager')) return NextResponse.json({ error: 'A munka részleget csak manager nézheti meg.' }, { status: 403 });
  try {
    return NextResponse.json(await getStaffWork());
  } catch (e) {
    console.error('staff-work:', e);
    return NextResponse.json({ error: 'Adatbázis hiba.' }, { status: 500 });
  }
}
