import { atLeast, canControl, getSession } from '../../../lib/admin';
import PlayerSearch from './PlayerSearch';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Keresés és tierek | NeonTiers admin' };

export default async function PlayersPage({ searchParams }) {
  const session = await getSession();
  if (!session) return null;
  const manager = session.role !== 'regulator';
  const q = String((await searchParams)?.q || '').replace(/[^\w .@<>!-]/g, '').slice(0, 40);
  return <PlayerSearch initialQuery={q} canDelete={manager} canUnban={manager} canCooldown={atLeast(session, 'admin')} reviewBans={session.role === 'regulator'} reviewChanges={!canControl(session)} lockSelf={!manager} selfId={session.discordId || ''} selfUuid={session.mcUuid || ''} />;
}
