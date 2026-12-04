import { atLeast, getSession } from '../../../lib/admin';
import { canControl } from '../../../lib/admin';
import { fullAccess, listAccounts } from '../../../lib/accountsList';
import StaffManager from './StaffManager';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Staffok | NeonTiers admin' };

export default async function AccountsPage() {
  const accP = listAccounts();
  accP.catch(() => {});
  const session = await getSession();
  if (!session) return null;
  if (!atLeast(session, 'admin')) {
    return (
      <>
        <h1 className="adm-title">Staffok</h1>
        <p className="adm-note">A staffokat csak admin vagy manager nézheti meg.</p>
      </>
    );
  }
  const accounts = await accP.catch(() => null);
  return <StaffManager canWork={atLeast(session, 'manager')} accounts={accounts ? { accounts, me: session.username, isAdmin: fullAccess(session), isManager: canControl(session), canWarnHigh: canControl(session) || session.role === 'coowner' || (session.roles || []).includes('coowner') } : null} />;
}
