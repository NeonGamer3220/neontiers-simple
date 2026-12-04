import { NextResponse } from 'next/server';
import { adminDb, getSessionRaw, clearSessionCache } from '../../../../lib/admin';
import { logAudit } from '../../../../lib/audit';

export const dynamic = 'force-dynamic';
const err = (m, s = 400) => NextResponse.json({ error: m }, { status: s });

export async function GET() {
  const s = await getSessionRaw();
  if (!s) return err('Nincs jogosultság.', 401);
  const { data, error } = await adminDb().from('admin_passkeys').select('id,name,created_at,last_used_at').eq('username', s.username).order('created_at');
  if (error) {
    const missing = ['PGRST205', '42P01'].includes(String(error.code));
    return err(missing ? 'A passkey tábla még nincs létrehozva: futtasd le az sql/full_setup.sql fájlt a Supabase SQL Editorban.' : 'Adatbázis hiba.', 500);
  }
  return NextResponse.json({ passkeys: data });
}

export async function DELETE(req) {
  try { return await handleDELETE(req); } finally { clearSessionCache(); }
}

async function handleDELETE(req) {
  const s = await getSessionRaw();
  if (!s) return err('Nincs jogosultság.', 401);
  const id = Number(new URL(req.url).searchParams.get('id'));
  if (!Number.isInteger(id) || id < 1) return err('Hibás kérés.');
  const { data: gone, error } = await adminDb().from('admin_passkeys').delete().eq('id', id).eq('username', s.username).select('id');
  if (error) { console.error(error); return err('Nem sikerült törölni.', 500); }
  if (gone?.length) await logAudit(adminDb(), s.displayName, 'fiokok', 'acc_passkey_remove', { target: s.displayName });
  return NextResponse.json({ ok: true });
}
