import Link from 'next/link';
import { adminDb, atLeast, canControl, getSession } from '../../../../lib/admin';
import { loadBan } from '../../../../lib/banProfile';
import { BanDetailView } from '../ProfileView';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Ban részletei | NeonTiers admin' };

export default async function BanDetailPage({ params }) {
  const session = await getSession();
  if (!session) return null;
  if (!atLeast(session, 'admin')) return <p className="adm-err">A ban részleteit csak admin vagy magasabb szerepkör láthatja.</p>;
  const { id } = await params;
  const back = <Link href="/admin/bannok" className="bp-back">Vissza a Bannokhoz</Link>;
  if (!/^\d{1,12}$/.test(String(id))) return <>{back}<p className="adm-err">Érvénytelen ban azonosító.</p></>;
  const data = await loadBan(adminDb(), Number(id));
  if (!data) return <>{back}<p className="adm-err">Nem találom ezt a kitiltást.</p></>;
  return <BanDetailView p={data.profile} b={data.ban} events={data.events} manager={canControl(session)} />;
}
