import { adminDb } from './admin';

const MISSING = ['PGRST205', '42P01'];
export async function totpRecord(username) {
  const { data, error } = await adminDb().from('admin_totp').select('username,secret,last_step,created_at,last_used_at').eq('username', username).maybeSingle();
  if (error) {
    if (MISSING.includes(String(error.code))) return { row: null, missingTable: true };
    console.error('admin_totp:', error.message);
    return { error: true, row: null };
  }
  return { row: data || null };
}
