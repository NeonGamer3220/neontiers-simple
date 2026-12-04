import { NextResponse } from 'next/server';
import { getStaffSession } from '../../../../lib/admin';
import { reauthMethods } from '../../../../lib/reauth';

export const dynamic = 'force-dynamic';

// Milyen módon erősítheti meg a bejelentkezett staff tag az érzékeny műveleteket (passkey / 6 jegyű kód).
export async function GET() {
  const s = await getStaffSession();
  if (!s) return NextResponse.json({ error: 'Nincs jogosultság.' }, { status: 401 });
  const m = await reauthMethods(s.username);
  if (m.error) return NextResponse.json({ error: 'Adatbázis hiba, próbáld újra.' }, { status: 500 });
  return NextResponse.json({ passkey: m.passkey, totp: m.totp });
}
