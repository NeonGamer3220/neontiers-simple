import { NextResponse } from 'next/server';
import { adminDb, tooMany } from '../../../../lib/admin';
import { validatePartnerForm } from '../../../../lib/partnerForm';

export const dynamic = 'force-dynamic';
const err = (error, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'ip';
  if (tooMany(`pm:${ip}`, 5)) return err('Túl sok próbálkozás, várj egy kicsit.', 429);
  const b = await req.json().catch(() => null);
  if (b?.website) return NextResponse.json({ ok: true });
  const v = validatePartnerForm(b);
  if (v.error) return err(v.error);
  const { discord, mc, availability, answers } = v.value;

  const db = adminDb();
  const { data: open } = await db.from('partner_applications').select('id').eq('status', 'submitted').ilike('mc_name', mc).limit(1);
  if (open?.length) return err('Ezzel a Minecraft névvel már van beküldött, elbírálásra váró jelentkezés.', 409);
  const { error } = await db.from('partner_applications').insert({ discord_name: discord, mc_name: mc, availability, answers });
  if (error) {
    console.error(error);
    return err(/partner_applications/.test(String(error.message)) ? 'A jelentkezés most nem küldhető be, kérlek jelezd a staffnak.' : 'Nem sikerült beküldeni, próbáld újra.', 500);
  }
  return NextResponse.json({ ok: true });
}
