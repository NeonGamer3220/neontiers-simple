import { adminDb } from './admin';

const MISSING = ['PGRST205', '42P01'];
export async function passkeyCredentials(username) {
  const { data, error } = await adminDb().from('admin_passkeys').select('id,credential_id,public_key,alg,counter,transports,name').eq('username', username);
  if (error) {
    if (MISSING.includes(String(error.code))) return { list: [], missingTable: true };
    console.error('admin_passkeys:', error.message);
    return { error: true, list: [] };
  }
  return { list: data || [] };
}
