import { adminDb, atLeast, getStaffSession } from '../../../lib/admin';
import { loadBridges } from '../../../lib/bridges';
import { GAMEMODES } from '../../../lib/tiers';
import BridgeManager from './BridgeManager';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Bridgek | NeonTiers admin' };

export default async function BridgesPage() {
  const session = await getStaffSession();
  if (!session) return null;
  if (!atLeast(session, 'regulator')) return <p className="adm-err">A Bridgek oldalt csak regulátor vagy magasabb szerepkör láthatja.</p>;
  let data = null;
  let error = '';
  try {
    data = await loadBridges(adminDb());
  } catch (e) {
    console.error('bridgek:', e?.message || e);
    error = ['PGRST205', '42P01'].includes(String(e?.code))
      ? 'A Bridgek táblája hiányzik: futtasd le az sql/bridges.sql fájlt a Supabase SQL Editorban.'
      : 'A bridgek nem tölthetők be.';
  }
  if (error) return <><h1 className="adm-title">Bridgek</h1><p className="adm-err">{error}</p></>;
  return <BridgeManager rows={data.rows} modes={GAMEMODES.map((g) => g.label)} />;
}
