import { adminDb, atLeast, getStaffSession } from '../../../lib/admin';
import { loadDefenses } from '../../../lib/defenses';
import { GAMEMODES } from '../../../lib/tiers';
import DefenseManager from './DefenseManager';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Defensek | NeonTiers admin' };

export default async function DefensesPage() {
  const session = await getStaffSession();
  if (!session) return null;
  if (!atLeast(session, 'regulator')) return <p className="adm-err">A Defensek oldalt csak regulátor vagy magasabb szerepkör láthatja.</p>;
  let data = null;
  let error = '';
  try {
    data = await loadDefenses(adminDb());
  } catch (e) {
    console.error('defensek:', e?.message || e);
    error = ['PGRST205', '42P01'].includes(String(e?.code))
      ? 'A Defensek táblája hiányzik: futtasd le az sql/update_docs_defenses.sql fájlt a Supabase SQL Editorban.'
      : 'A defense-ek nem tölthetők be.';
  }
  if (error) return <><h1 className="adm-title">Defensek</h1><p className="adm-err">{error}</p></>;
  return <DefenseManager rows={data.rows} expired={data.expired} canManage={atLeast(session, 'admin')} modes={GAMEMODES.map((g) => g.label)} />;
}
