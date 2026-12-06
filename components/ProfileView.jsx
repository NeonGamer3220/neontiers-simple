import Link from 'next/link';
import CopyLink from './CopyLink';
import GmIcon from './GmIcon';
import Head from './Head';
import ProfileRadar from './ProfileRadar';
import TierIcon from './TierIcon';
import TitleProgress from './TitleProgress';
import TitleTag from './TitleTag';
import { fmtPoints, gmShort, tierColor } from '../lib/tiers';

const FLASK = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 2v7.5a2 2 0 0 1-.2.9L4.7 20.5a1 1 0 0 0 .9 1.5h12.8a1 1 0 0 0 .9-1.5l-5.1-10.1a2 2 0 0 1-.2-.9V2" /><path d="M8.5 2h7" /><path d="M7 16h10" /></svg>
);

const tip = (m) => `${gmShort(m.slug, m.label)}: ${m.tier}, ${fmtPoints(m.points)} pont${m.peak ? ` · peak: ${m.peak}` : ''}`;

function Mode({ m, first }) {
  return (
    <div className={'plyMode' + (first ? ' top' : '')} style={{ '--c': tierColor(m.tier) }} title={tip(m)}>
      <div className="plyModeHead">
        <span className="plyModeIc"><GmIcon slug={m.slug} size={28} /></span>
        <div className="plyModeT">
          <b>{gmShort(m.slug, m.label)}{m.tester && <span className="plyTester mini" title={`${gmShort(m.slug, m.label)} teszter`}>{FLASK}</span>}</b>
          <small>{fmtPoints(m.points)} pont</small>
        </div>
        <TierIcon tier={m.tier} size="md" />
      </div>
      <div className="plyModeRank">
        <span><b>#{m.rank}</b> / {m.total} játékos</span>
        <span className="plyTop">top {m.top}%</span>
      </div>
      {m.peak && <div className="plyPeak" title={`Legmagasabb elért tier: ${m.peak}`}><span>Peak</span><TierIcon tier={m.peak} size="sm" /></div>}
      <div className="plyLevel" role="img" aria-label={`${m.tier}: a létra ${m.level}. foka a 10-ből`}><i style={{ width: `${m.level * 10}%` }} /></div>
    </div>
  );
}

function Neighbor({ n, dir }) {
  if (!n) return null;
  return (
    <Link href={`/jatekosok/${encodeURIComponent(n.name)}`} className="plyNb">
      <Head id={n.uuid || n.name} size={64} width={32} height={32} />
      <div><b>{n.name}</b><small>{dir === 'up' ? 'Felette' : 'Alatta'}</small></div>
      <span className={dir === 'up' ? 'plyDiff up' : 'plyDiff'}>{dir === 'up' ? '+' : '−'}{fmtPoints(n.diff)} pont</span>
    </Link>
  );
}

export default function ProfileView({ prof }) {
  const { name, uuid, points, banned, title, rank, ranked, topPct, modes, owned, total, best, share, above, below, testerModes } = prof;
  const have = modes.filter((m) => m.tier).sort((a, b) => b.points - a.points || a.label.localeCompare(b.label));
  const without = modes.filter((m) => !m.tier);
  const testers = modes.filter((m) => testerModes.includes(m.slug));
  return (
    <section className="ply" style={{ '--tc': title.color }}>
      <header className="plyHero">
        <div className="plyPedestal"><Head id={uuid || name} type="body" size={160} height="116" /></div>
        <div className="plyId">
          <div className="plyChips">
            <TitleTag points={points} className="big" />
            {testers.length > 0 && <span className="plyTester" title={'Teszter: ' + testers.map((m) => m.label).join(', ')}>{FLASK}Teszter</span>}
            {banned && <TierIcon tier="BANNED" size="lg" />}
          </div>
          <h1 className="plyName">{name}</h1>
          <p className="plyMeta">
            {rank ? <><b>#{rank}</b> a ranglistán <span>· az első {topPct}%-ban, {ranked} játékosból</span></> : <span>Nincs a ranglistán</span>}
          </p>
          <div className="plyProg"><TitleProgress points={points} /></div>
        </div>
        <div className="plyActions"><CopyLink name={name} /></div>
      </header>

      {banned && <div className="plyBan" role="status">Ez a játékos jelenleg ki van tiltva a tesztelésből.</div>}

      <div className="plyStats">
        <div className="plyStat"><b>{rank ? `#${rank}` : '–'}</b><span>Ranglista</span><small>{rank ? `top ${topPct}% · ${ranked} játékosból` : 'nincs helyezés'}</small></div>
        <div className="plyStat"><b>{fmtPoints(points)}</b><span>Összes pont</span><small style={{ color: title.color }}>{title.name}</small></div>
        <div className="plyStat">
          <b>{owned} <em>/ {total}</em></b><span>Tesztelt mód</span>
          <div className="plyPips" aria-hidden="true">{modes.map((m) => <i key={m.slug} style={m.tier ? { background: tierColor(m.tier) } : undefined} />)}</div>
        </div>
        <div className="plyStat">
          <div className="plyBest">{best ? <TierIcon tier={best.tier} size="lg" /> : <b>–</b>}</div><span>Legjobb tier</span><small>{best ? gmShort(best.slug, best.label) : 'még nincs'}</small>
        </div>
      </div>

      <div className="plyCols">
        <div className="plyMain">
          <h2 className="plyH">Játékmód eredmények</h2>
          {have.length === 0 ? <p className="plyNote">Még egy játékmódban sincs tierje.</p> : (
            <div className="plyModes">{have.map((m, i) => <Mode key={m.slug} m={m} first={i === 0} />)}</div>
          )}
          {without.length > 0 && have.length > 0 && (
            <div className="plyGhost">
              <h3>Még nincs tier</h3>
              <ul>{without.map((m) => <li key={m.slug}><GmIcon slug={m.slug} size={18} />{gmShort(m.slug, m.label)}</li>)}</ul>
            </div>
          )}
        </div>

        <aside className="plySide">
          {have.length > 0 && (
            <div className="plyCard">
              <h2 className="plyH sm">Játékmód profil</h2>
              <ProfileRadar modes={modes} />
              <p className="plyHint">A pont távolsága a középtől a tier létrán elfoglalt hely: LT5 a közepe közelében, HT1 a szélén.</p>
            </div>
          )}
          {share.length > 0 && (
            <div className="plyCard">
              <h2 className="plyH sm">Honnan jönnek a pontok</h2>
              <div className="plyShare" role="img" aria-label={share.map((s) => `${s.label} ${Math.round(s.pct)}%`).join(', ')}>
                {share.map((s) => <i key={s.slug} style={{ width: `${s.pct}%`, background: tierColor(s.tier) }} title={`${gmShort(s.slug, s.label)}: ${s.tier}, ${fmtPoints(s.points)} pont`} />)}
              </div>
              <ul className="plyLegend">
                {share.slice(0, 5).map((s) => <li key={s.slug}><i style={{ background: tierColor(s.tier) }} /><span>{gmShort(s.slug, s.label)}</span><b>{fmtPoints(s.points)}</b><small>{Math.round(s.pct)}%</small></li>)}
                {share.length > 5 && <li className="more">+{share.length - 5} további mód</li>}
              </ul>
            </div>
          )}
          {(above || below) && (
            <div className="plyCard">
              <h2 className="plyH sm">A ranglistán körülötte</h2>
              <div className="plyNbs">
                <Neighbor n={above} dir="up" />
                <div className="plySelf"><Head id={uuid || name} size={64} width={32} height={32} /><div><b>{name}</b><small>#{rank}</small></div><span>{fmtPoints(points)} pont</span></div>
                <Neighbor n={below} dir="down" />
              </div>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
