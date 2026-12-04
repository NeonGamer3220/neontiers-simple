import { adminDb, atLeast, canControl, getSession } from '../../../lib/admin';
import { GAMEMODES } from '../../../lib/tiers';
import { MANAGER_ONLY_CATS } from '../../../lib/logMeta';
import { getLogs } from '../../../lib/logs';
import LogViewer from './LogViewer';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Logok | NeonTiers admin' };

export default async function LogsPage() {
  const logsP = getLogs('osszes', 30, { system: true });
  logsP.catch(() => {});
  const session = await getSession();
  if (!session) return null;
  if (!atLeast(session, 'coowner')) {
    return (
      <>
        <h1 className="adm-title">Logok</h1>
        <p className="adm-note">A logokat csak co-owner vagy manager nézheti meg.</p>
      </>
    );
  }
  const all = await logsP.catch(() => null);
  const manager = canControl(session);
  const initial = all && !manager ? all.filter((e) => !MANAGER_ONLY_CATS.includes(e.cat)) : all;
  let recent = [];
  if (manager) {
    const { data } = await adminDb().from('panel_log').select('id,created_at,actor,detail').eq('action', 'tier_rollback').order('id', { ascending: false }).limit(15);
    recent = data || [];
  }
  return <LogViewer initial={initial} canDelete={session.role === 'manager'} isManager={manager} modes={GAMEMODES.map((g) => g.label)} recentRollbacks={recent} />;
}
