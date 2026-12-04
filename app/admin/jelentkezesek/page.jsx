import { atLeast, getSession } from '../../../lib/admin';
import { listApplications } from '../../../lib/applications';
import ApplicationsManager from './ApplicationsManager';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Jelentkezések | NeonTiers admin' };

export default async function ApplicationsPage() {
  const appsP = listApplications();
  appsP.catch(() => {});
  const session = await getSession();
  if (!session) return null;
  if (!atLeast(session, 'admin')) {
    return (
      <>
        <h1 className="adm-title">Jelentkezések</h1>
        <p className="adm-note">A jelentkezéseket csak manager vagy admin nézheti meg.</p>
      </>
    );
  }
  const initial = await appsP.catch(() => null);
  return <ApplicationsManager canDelete={session.role === 'manager'} initial={initial?.applications || null} me={session.discordId || null} />;
}
