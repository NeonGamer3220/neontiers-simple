import { canControl, getSession } from '../../../lib/admin';
import SystemDashboard from './SystemDashboard';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Rendszer | NeonTiers admin' };

export default async function SystemPage() {
  const session = await getSession();
  if (!session) return null;
  if (!canControl(session)) return <p className="adm-err">A Rendszer oldalt csak a manager használhatja.</p>;
  return (
    <>
      <div className="adm-top"><div>
        <h1 className="adm-title">Rendszer</h1>
        <p className="adm-lead">Üzemzavar és helyreállás (weboldal, szolgáltatások, Discord bot), memória és CPU terhelés, valamint a riasztások: szerverhibák, lehetséges támadás, bot hibák, tanúsítvány és szinkron.</p>
      </div></div>
      <SystemDashboard />
    </>
  );
}
