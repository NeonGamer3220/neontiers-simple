import Link from 'next/link';
import GmIcon from '../../components/GmIcon';
import SiteShell from '../../components/SiteShell';
import { getTournaments } from '../../lib/publicTournaments';
import { pageMeta } from '../../lib/seo';
import { STATUS_LABELS } from '../../lib/tournaments';

export const revalidate = 5;
export const metadata = pageMeta({ title: 'Tournamentek | NeonTiers', description: 'A NeonTiers tournamentek ágai és eredményei.', path: '/tournament' });

const LABEL = { ...STATUS_LABELS, open: 'Jelentkezés nyitva', closed: 'Jelentkezés lezárva' };
const GROUPS = [
  { key: 'live', title: 'Most zajlik', test: (s) => s === 'running' },
  { key: 'open', title: 'Jelentkezés', test: (s) => ['open', 'closed', 'created'].includes(s) },
  { key: 'done', title: 'Lezárult', test: (s) => !['running', 'open', 'closed', 'created'].includes(s) },
];

function Card({ t }) {
  const pct = t.max_players ? Math.min(100, Math.round((t.players / t.max_players) * 100)) : 0;
  return (
    <Link href={`/tournament/${t.id}`} className={`ttCard ${t.status}`}>
      <div className="ttCardTop">
        <span className="ttModeIc"><GmIcon slug={t.mode} size={26} /></span>
        <div className="ttCardT"><span className="ttMode">{t.mode}</span><span className={`ttBadge ${t.status}`}>{t.status === 'running' && <i className="ttLive" />}{LABEL[t.status] || t.status}</span></div>
      </div>
      <h2>{t.name}</h2>
      <div className="ttFill" role="img" aria-label={`${t.players} / ${t.max_players} játékos`}><i style={{ width: `${pct}%` }} /></div>
      <p className="ttMeta"><span>{t.players} / {t.max_players} játékos</span>{t.status === 'finished' && t.winner_name && <b className="ttWin">🏆 {t.winner_name}</b>}</p>
    </Link>
  );
}

export default async function TournamentsPage() {
  let data = { tournaments: [] };
  let error = null;
  try { data = await getTournaments(); } catch { error = 'A tournamentek most nem tölthetők be.'; }
  const list = data.tournaments || [];
  return (
    <SiteShell tabs={false}>
      <header className="ttHero">
        <h1>Tournamentek</h1>
        <p>Ágak, párosítások és eredmények egy helyen.</p>
      </header>
      {error && <p className="err">{error}</p>}
      {data.missing && <p className="err">A tournament adatok még nincsenek beállítva.</p>}
      {!error && !data.missing && list.length === 0 && <div className="ttEmptyBox"><b>Jelenleg nincs megjeleníthető tournament.</b><span>Ha új indul, itt fogod látni.</span></div>}
      {GROUPS.map((g) => {
        const items = list.filter((t) => g.test(t.status));
        if (!items.length) return null;
        return (
          <section key={g.key} className="ttSec">
            <h2 className="ttSecH">{g.title}<span>{items.length}</span></h2>
            <div className="ttGrid">{items.map((t) => <Card key={t.id} t={t} />)}</div>
          </section>
        );
      })}
    </SiteShell>
  );
}
