import { adminDb } from './admin';

export const REVIEWABLE = ['submitted', 'accepted', 'rejected'];
export const PARTNER = 'partner_manager';

export const srcOf = (v) => (v === 'partner' ? 'partner' : 'discord');
export const tableOf = (src) => (src === 'partner' ? 'partner_applications' : 'applications');

export const normStaff = (r) => ({ ...r, src: 'discord', key: `discord:${r.id}` });
export const normPartner = (r) => ({ ...r, src: 'partner', key: `partner:${r.id}`, position: PARTNER, discord_id: null, submitted_at: r.created_at });

export async function getApplication(db, src, id) {
  const { data, error } = await db.from(tableOf(src)).select('*').eq('id', id).in('status', REVIEWABLE).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return srcOf(src) === 'partner' ? normPartner(data) : normStaff(data);
}

export async function listApplications() {
  const db = adminDb();
  const LIST = 'id,discord_id,discord_name,position,status,submitted_at,reviewed_by,reviewed_at,note';
  const pick = (cols) => db.from('applications').select(cols).in('status', REVIEWABLE).order('submitted_at', { ascending: false }).limit(500);
  const pickPartner = (cols) => db.from('partner_applications').select(cols).in('status', REVIEWABLE).order('created_at', { ascending: false }).limit(300);
  let [{ data, error }, partner] = await Promise.all([pick(`${LIST},ai_score,oral_status,ai_oral_score`), pickPartner('id,discord_name,mc_name,status,created_at,reviewed_by,reviewed_at,ai_score,oral_status,ai_oral_score')]);
  if (error) ({ data, error } = await pick(`${LIST},ai_score,oral_status`));
  if (error) ({ data, error } = await pick(`${LIST},ai_score`));
  if (error) ({ data, error } = await pick('id,discord_id,discord_name,position,status,submitted_at,reviewed_by,reviewed_at,ai_score'));
  if (error) ({ data, error } = await pick(LIST));
  if (error) {
    if (/applications/.test(String(error.message))) return { error: 'A jelentkezések tábla még nincs létrehozva (sql/full_setup.sql).' };
    return { error: 'Adatbázis hiba.' };
  }
  if (partner.error) partner = await pickPartner('id,discord_name,mc_name,status,created_at,reviewed_by,reviewed_at,ai_score,oral_status');
  if (partner.error) partner = await pickPartner('id,discord_name,mc_name,status,created_at,reviewed_by,reviewed_at');
  const rows = [...data.map(normStaff), ...(partner.error ? [] : (partner.data || []).map(normPartner))];
  rows.sort((a, b) => new Date(b.submitted_at || 0) - new Date(a.submitted_at || 0));
  return { applications: rows };
}
