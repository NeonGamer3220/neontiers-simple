import { atLeast, getSession } from '../../../lib/admin';
import { ttConfigured } from '../../../lib/tournaments';
import TournamentManager from './TournamentManager';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Tournament | NeonTiers admin' };

export default async function TournamentPage() {
  const session = await getSession();
  if (!session) return null;
  if (!atLeast(session, 'admin')) {
    return (
      <>
        <h1 className="adm-title">Tournament</h1>
        <p className="adm-note">A tournamenteket csak manager vagy admin kezelheti.</p>
      </>
    );
  }
  if (!ttConfigured()) {
    return (
      <>
        <h1 className="adm-title">Tournament</h1>
        <p className="adm-err">Hiányzik a <code>DISCORD_GUILD_ID</code> környezeti változó (a Discord szerver ID-ja), ezért a tournament kezelés nem érhető el.</p>
      </>
    );
  }
  return <TournamentManager />;
}
