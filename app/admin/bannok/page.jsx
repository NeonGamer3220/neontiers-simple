import { atLeast, getSession } from '../../../lib/admin';
import BanBoard from './BanBoard';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Bannok | NeonTiers admin' };

export default async function BansPage() {
  const session = await getSession();
  if (!session) return null;
  if (!atLeast(session, 'regulator')) return <p className="adm-err">A Bannok oldalt csak regulátor vagy magasabb szerepkör láthatja.</p>;
  return <BanBoard />;
}
