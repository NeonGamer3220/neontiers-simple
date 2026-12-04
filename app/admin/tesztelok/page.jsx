import { atLeast, getSession } from '../../../lib/admin';
import { discordConfigured } from '../../../lib/discord';
import TesterManager from './TesterManager';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Tesztelők | NeonTiers admin' };

export default async function TestersPage() {
  const session = await getSession();
  if (!session) return null;
  if (!atLeast(session, 'admin')) {
    return (
      <>
        <h1 className="adm-title">Tesztelők</h1>
        <p className="adm-note">A tester rangokat csak manager vagy admin kezelheti.</p>
      </>
    );
  }
  if (!discordConfigured()) {
    return (
      <>
        <h1 className="adm-title">Tesztelők</h1>
        <div className="adm-card">
          <h2 className="adm-h">A Discord kapcsolat még nincs beállítva</h2>
          <p className="adm-muted">Add meg a hosting környezeti változói között (Vercel → Settings → Environment Variables), majd deployolj újra:</p>
          <p style={{ marginTop: 12 }}><code>DISCORD_BOT_TOKEN</code> a Discord bot tokenje (ugyanaz, mint a botnál)</p>
          <p style={{ marginTop: 8 }}><code>DISCORD_GUILD_ID</code> a NeonTiers szerver ID-ja</p>
        </div>
      </>
    );
  }
  return <TesterManager />;
}
