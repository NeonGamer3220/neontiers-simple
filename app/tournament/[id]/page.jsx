import Link from 'next/link';
import { notFound } from 'next/navigation';
import GmIcon from '../../../components/GmIcon';
import Head from '../../../components/Head';
import SiteShell from '../../../components/SiteShell';
import { groupRounds, sideState } from '../../../lib/bracket';
import { getTournament } from '../../../lib/publicTournaments';
import { pageMeta } from '../../../lib/seo';
import { STATUS_LABELS } from '../../../lib/tournaments';

export const revalidate = 5;

export async function generateMetadata({ params }) {
  const { id } = await params;
  return pageMeta({ title: `Tournament #${id} | NeonTiers`, path: `/tournament/${id}` });
}

function Side({ m, side }) {
  const state = sideState(m, side);
  const name = side === 1 ? m.p1_name : m.p2_name;
  const uuid = side === 1 ? m.p1_uuid : m.p2_uuid;
  const score = side === 1 ? m.score1 : m.score2;
  return (
    <div className={`ttSide ${state}`}>
      {name ? <Head id={uuid || name} size={24} className="ttHead" width={24} height={24} loading="lazy" /> : <span className="ttHead" />}
      <span className="ttName">{name || (state === 'bye' ? 'Szabad kör' : 'Még nem dőlt el')}</span>
      {score != null && <span className="ttScore">{score}</span>}
    </div>
  );
}

export default async function TournamentPage({ params }) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) notFound();
  let data;
  try { data = await getTournament(Number(id)); } catch { data = { error: true }; }
  if (data.notFound) notFound();
  if (data.error || data.missing) return <SiteShell tabs={false}><p className="err">A tournament most nem tölthető be.</p></SiteShell>;
  const { tournament: t, entries, matches } = data;
  const rounds = groupRounds(matches, t.total_rounds);
  const pct = t.max_players ? Math.min(100, Math.round((t.players / t.max_players) * 100)) : 0;
  return (
    <SiteShell tabs={false}>
      <p className="ttBack"><Link href="/tournament">← Összes tournament</Link></p>
      <header className={`ttDetail ${t.status}`}>
        <span className="ttModeIc lg"><GmIcon slug={t.mode} size={40} /></span>
        <div className="ttDetailT">
          <h1>{t.name}</h1>
          <div className="ttTags">
            <span className="ttTag">{t.mode}</span>
            <span className={`ttBadge ${t.status}`}>{t.status === 'running' && <i className="ttLive" />}{STATUS_LABELS[t.status] || t.status}</span>
          </div>
        </div>
        <div className="ttStat"><b>{t.players}<em> / {t.max_players}</em></b><span>játékos</span><div className="ttFill"><i style={{ width: `${pct}%` }} /></div></div>
      </header>
      {t.status === 'finished' && t.winner_name && (
        <div className="ttWinner"><Head id={t.winner_uuid || t.winner_name} size={56} width={56} height={56} /><div><small>Győztes</small><b>🏆 {t.winner_name}</b></div></div>
      )}
      {rounds.length > 0 ? (
        <div className="ttBracket" role="region" aria-label="Tournament ág" tabIndex={0}>
          {rounds.map((r, i) => (
            <section key={r.round} className={`ttRound${i === rounds.length - 1 ? ' final' : ''}`}>
              <h3>{r.name}</h3>
              <div className="ttRoundBody">
                {r.matches.map((m) => (
                  <div key={m.id} className={`ttMatch ${m.status}`}>
                    <Side m={m} side={1} /><Side m={m} side={2} />
                    {m.result_type && m.result_type !== 'normal' && m.result_type !== 'bye' && <small className="ttNote">{m.result_type === 'ff' ? 'Feladás' : 'Walkover'}</small>}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <>
          <div className="ttEmptyBox"><b>Az ág még nem készült el.</b><span>{t.status === 'open' ? 'Jelentkezés a Discordon.' : 'Hamarosan itt lesz.'}</span></div>
          {entries.length > 0 && <h2 className="ttSecH">Jelentkezők<span>{entries.length}</span></h2>}
          <div className="ttEntries">{entries.map((e) => <span key={e.mc_name} className="ttChip"><Head id={e.mc_uuid || e.mc_name} size={22} width={22} height={22} loading="lazy" />{e.mc_name}</span>)}</div>
        </>
      )}
    </SiteShell>
  );
}
