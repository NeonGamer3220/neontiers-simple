import { canControl, getSession } from '../../../lib/admin';
import { loadSuspicious } from '../../../lib/suspicious';
import SuspiciousBoard from './SuspiciousBoard';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Gyanús aktivitás | NeonTiers admin' };

export default async function SuspiciousPage() {
  const session = await getSession();
  if (!session) return null;
  if (!canControl(session)) {
    return (
      <>
        <h1 className="adm-title">Gyanús aktivitás</h1>
        <p className="adm-note">Ezt az oldalt csak a manager látja.</p>
      </>
    );
  }
  let initial = null;
  try { initial = await loadSuspicious({ days: 7 }); } catch (e) { console.error(e); }
  if (!initial) return <p className="adm-err">Nem sikerült betölteni a gyanús aktivitást.</p>;
  return <SuspiciousBoard initial={initial} />;
}
