import { atLeast, getSession } from '../../../lib/admin';
import StrikeManager from './StrikeManager';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Strike | NeonTiers admin' };

export default async function StrikePage() {
  const session = await getSession();
  if (!session) return null; // a belépést a layout kezeli
  if (!atLeast(session, 'regulator')) {
    return (<><h1 className="adm-title">Strike</h1><p className="adm-note">A Strike rendszert regulátor rangtól látod.</p></>);
  }
  return <StrikeManager canEdit={atLeast(session, 'coowner')} />;
}
