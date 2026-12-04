import { getSession } from '../../../lib/admin';
import WaitlistBoard from './WaitlistBoard';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Várólisták | NeonTiers admin' };

export default async function WaitlistPage() {
  const session = await getSession();
  if (!session) return null;
  return <WaitlistBoard />;
}
