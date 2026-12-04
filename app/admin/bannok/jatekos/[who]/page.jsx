import Link from 'next/link';
import { adminDb, atLeast, getSession } from '../../../../../lib/admin';
import { loadProfile, resolveWho } from '../../../../../lib/banProfile';
import ProfileSearch from '../../ProfileSearch';
import { ProfilePageView } from '../../ProfileView';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Moderációs előzmény | NeonTiers admin' };

export default async function ProfilePage({ params }) {
  const session = await getSession();
  if (!session) return null;
  if (!atLeast(session, 'admin')) return <p className="adm-err">A moderációs előzményt csak admin vagy magasabb szerepkör láthatja.</p>;
  let who = '';
  try { who = decodeURIComponent((await params).who || ''); } catch { who = ''; }
  const db = adminDb();
  const id = await resolveWho(db, who);
  if (!id) {
    return (
      <>
        <Link href="/admin/bannok" className="bp-back">Vissza a Bannokhoz</Link>
        <h1 className="adm-title">Moderációs előzmény</h1>
        <p className="adm-err">Nem találok ilyen játékost: {who.slice(0, 40)}. Adj meg pontos Minecraft nevet vagy Discord ID-t.</p>
        <ProfileSearch initial={who.slice(0, 40)} />
      </>
    );
  }
  return <ProfilePageView p={await loadProfile(db, id)} />;
}
