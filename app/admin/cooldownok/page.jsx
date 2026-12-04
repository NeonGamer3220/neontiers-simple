import { atLeast, getSession } from '../../../lib/admin';
import CooldownManager from './CooldownManager';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Cooldownok | NeonTiers admin' };

export default async function CooldownPage() {
  const session = await getSession();
  if (!session) return null; // a belépést a layout kezeli
  if (!atLeast(session, 'admin')) {
    return (
      <>
        <h1 className="adm-title">Cooldownok</h1>
        <p className="adm-note">A cooldownt csak manager vagy admin kezelheti.</p>
      </>
    );
  }
  return <CooldownManager />;
}
