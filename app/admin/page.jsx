import Link from 'next/link';
import GmIcon from '../../components/GmIcon';
import { atLeast, getStaffSession, roleLabel } from '../../lib/admin';
import { PERIODS, getDashboard, warmDashboard } from '../../lib/stats';
import { agoHu } from '../../lib/time';
import LineChart from './LineChart';
import PointsInfo from './PointsInfo';
import { headUrl } from '../../lib/head';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Irányítópult | NeonTiers admin' };

const RED = '#ff4040', PURPLE = '#8f7cff', GREEN = '#4ade80';
const TGREEN = 'var(--t-green)';

function Tile({ label, value, sub, hot }) {
  return <div className="adm-tile"><span>{label}</span><b className={hot && value > 0 ? 'hot' : ''}>{value}</b>{sub && <small>{sub}</small>}</div>;
}

function Person({ r, all }) {
  return (
    <div className="adm-who">
      <img src={headUrl(r.uuid || 'MHF_Steve', 64)} alt="" width={34} height={34} />
      <div>{r.name}{r.me && ' (te)'}<small>{r.last ? `Utoljára aktív: ${agoHu(r.last)}` : (all ? 'Nincs rögzített aktivitás' : 'Nincs aktivitás (90 nap)')}</small></div>
    </div>
  );
}

function Dots({ n, max }) {
  const filled = Math.min(n, max);
  return (
    <span className="adm-dots" title={`${n} promote pont`}>
      {Array.from({ length: max }, (_, i) => <i key={i} className={i < filled ? 'on' : ''} />)}
      {n > max && <small>+{n - max}</small>}
    </span>
  );
}

function MyCard({ p, hasDiscord = true }) {
  const sp = p.showPromote;
  const m = p.me;
  const reset = new Date(p.resetsAt).toLocaleDateString('hu-HU', { timeZone: 'Europe/Budapest', month: 'long', day: 'numeric', weekday: 'long' });
  if (!m) {
    return <section className="adm-card"><p className="adm-note">{hasDiscord ? 'Nem szerepelsz a staff listán (a bot 10 percenként szinkronizálja a Discord rangokat), ezért a saját pontjaid nem látszanak.' : 'Ehhez a fiókhoz nincs Discord ID rendelve, ezért a saját pontjaid nem látszanak. Kérd meg a managert, hogy állítsa be.'}</p></section>;
  }
  const pct = Math.min(100, Math.round((m.pts / m.goal) * 100));
  return (
    <section className="adm-card adm-mine">
      <h2 className="adm-h">Az állásod ezen a héten</h2>
      <div className="adm-mineGrid">
        <div>
          <p className="adm-big"><b style={{ color: m.done ? TGREEN : undefined }}>{m.pts}</b> / {m.goal} pont</p>
          <div className="adm-prog"><i style={{ width: pct + '%' }} className={m.done ? 'done' : ''} /></div>
          <p className="adm-muted">{m.done ? (sp ? 'Megvan a heti célod, ezért ezen a héten kapsz egy promote pontot.' : 'Megvan a heti célod.') : `Még ${Math.max(0, Math.round((m.goal - m.pts) * 10) / 10)} pont kell a ${sp ? 'promote ponthoz' : 'heti célhoz'}.`}</p>
        </div>
        {sp && (
          <div>
            <p className="adm-big"><b style={{ color: TGREEN }}>{m.promote}</b> / {p.needed} promote pont</p>
            <Dots n={m.promote} max={p.needed} />
            <p className="adm-muted">{m.tgf ? 'TGF-re jogosult vagy: nyiss egy TGF ticketet a Discordon.' : `Még ${p.needed - m.promote} promote pont kell a TGF-hez.`}</p>
          </div>
        )}
      </div>
      <p className="adm-note" style={{ marginTop: 12 }}>A heti pont nullázódik: {reset} 00:00-kor.{sp && ' A promote pontok megmaradnak.'}{sp && p.startsAt && ` A promote pontok gyűjtése ${p.startsAt}-tól indul, addig csak a heti állás számít.`}</p>
    </section>
  );
}

function PointsBoard({ title, sub, rows, needed, showPromote }) {
  return (
    <section className="adm-card">
      <h2 className="adm-h">{title}</h2>
      <div className="adm-boardHead"><span>{sub}</span></div>
      <div className="adm-scroll adm-scrollY">
        <table className="adm-table">
          <thead><tr><th>#</th><th>Név</th><th className="num">Heti pont</th>{showPromote && <th>Promote</th>}<th className="num">Teszt</th><th className="num">Kiírás</th><th className="num">Magas</th><th className="num">Ticket</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id} className={r.me ? 'me' : ''}>
                <td>{i + 1}.</td><td><Person r={r} /></td>
                <td className="num key">{r.pts} / {r.goal}</td>
                {showPromote && <td><Dots n={r.promote} max={needed} /></td>}
                <td className="num">{r.test}</td><td className="num">{r.kiiras}</td><td className="num">{r.magas}</td><td className="num">{r.tickets}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={showPromote ? 8 : 7} className="adm-empty">Még nincs ilyen rangú staff tag (a bot 10 percenként szinkronizálja a staffot).</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function GmTable({ title, gms, who, empty }) {
  return (
    <section className="adm-card">
      <h2 className="adm-h">{title}</h2>
      {gms.length === 0 ? <p className="adm-empty">{empty}</p> : (
        <div className="adm-scroll"><table className="adm-table">
          <thead><tr><th>Játékmód</th><th className="num">{who} teszt</th><th className="num">{who} kiírás</th></tr></thead>
          <tbody>{gms.map((g) => (
            <tr key={g.slug}><td><span className="adm-gm"><GmIcon slug={g.slug} label={g.label} size={26} />{g.label}</span></td>
              <td className="num key">{g.myTest}</td><td className="num key">{g.myKiiras}</td></tr>
          ))}</tbody>
        </table></div>
      )}
    </section>
  );
}

function Board({ title, sub, data, cols, unit, valueKey, all, showRole, empty }) {
  const { rows, info } = data;
  return (
    <section className="adm-card">
      <h2 className="adm-h">{title}</h2>
      <div className="adm-boardHead">
        <span>{sub}</span>
        {info && <span>Te: {info.rank}. / {info.total} · {info.value} {unit}</span>}
      </div>
      {info && (info.before || info.after) && (
        <p className="adm-near">
          {info.before && <>Előtted: <b className="hl">{info.before.name}</b> (+{info.before.diff}) </>}
          {info.after && <>Mögötted: <b>{info.after.name}</b> (-{info.after.diff})</>}
        </p>
      )}
      <div className="adm-scroll adm-scrollY">
        <table className="adm-table">
          <thead><tr><th>#</th><th>Név</th>{showRole && <th>Rang</th>}{cols.map(([k, l]) => <th key={k} className="num">{l}</th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id} className={r.me ? 'me' : ''}>
                <td>{i + 1}.</td><td><Person r={r} all={all} /></td>
                {showRole && <td>{r.role ? <span className={'adm-pill role-' + r.role}>{roleLabel(r.role)}</span> : <span className="adm-pill idle">Törölt fiók</span>}</td>}
                {cols.map(([k]) => <td key={k} className={'num' + (k === valueKey ? ' key' : '')}>{r[k]}</td>)}
                
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={cols.length + 2 + (showRole ? 1 : 0)} className="adm-empty">{empty || 'Még nincs adat (a bot 10 percenként szinkronizálja a staffot).'}</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default async function Dashboard({ searchParams }) {
  const sp = await searchParams;
  const session = await getStaffSession();
  if (!session) return null;
  const canPick = atLeast(session, 'admin');
  const period = canPick && PERIODS.some(([k]) => k === sp?.p) ? sp.p : 'week';
  warmDashboard(period);
  const label = PERIODS.find(([k]) => k === period)[1];
  let d;
  try { d = await getDashboard(session, period); } catch (e) { console.error(e); return <p className="adm-err">Nem sikerült betölteni az adatokat. Lefuttattad a bot 006_dashboard.sql migrációját?</p>; }
  if (d.tester) {
    return (
      <>
        <div className="adm-top"><div>
          <h1 className="adm-title">Irányítópult</h1>
        </div></div>
        <MyCard p={d.points} hasDiscord={d.hasDiscord} />
        <PointsBoard title="Teszter ranglista" sub="Heti pontok (hétfőtől vasárnapig)" rows={d.points.boards.tester} needed={d.points.needed} showPromote={d.points.showPromote} />
        <GmTable title="Játékmódonként · ez a hét" gms={d.gms} who="Saját" empty="Ezen a héten még nincs rögzített teszt vagy kiírás." />
      </>
    );
  }
  const who = d.team ? 'Csapat' : 'Saját';
  const per = d.bucket === 'week' ? 'hetente' : 'naponta';

  return (
    <>
      <div className="adm-top">
        <div>
          <h1 className="adm-title">Irányítópult</h1>
        </div>
        {canPick && (
          <div className="adm-seg">
            {PERIODS.map(([k, l]) => <Link key={k} href={`/admin?p=${k}`} className={k === period ? 'on' : ''}>{l}</Link>)}
          </div>
        )}
      </div>
      {d.team && <p className="adm-note">Ehhez a fiókhoz nincs Discord ID rendelve, ezért a csapat összesített adatait látod. (Supabase: <code>update admins set discord_id = '…' where username = '…'</code>)</p>}

      <div className="adm-tiles">
        <Tile label="Tesztek · ma" value={d.tiles.testToday} hot />
        <Tile label="Kiírások · ma" value={d.tiles.kiirasToday} />
        <Tile label="Magas eredmény · ma" value={d.tiles.magasToday} hot />
        <Tile label="Tesztek · ez a hét" value={d.tiles.testWeek} />
        <Tile label="Kiírások · ez a hét" value={d.tiles.kiirasWeek} />
        <Tile label="Magas eredmény · ez a hét" value={d.tiles.magasWeek} />
      </div>

      <div className="adm-two">
        <section className="adm-card">
          <h2 className="adm-h">{who} tesztjeid és kiírásaid {per}</h2>
          <p className="adm-big"><b>{d.totals.test}</b> teszt ({label.toLowerCase()})</p>
          <p className="adm-big"><b style={{ color: 'var(--t-purple)' }}>{d.totals.kiiras}</b> kiírás (discord bot + admin panel)</p>
          <div className="adm-legend"><span><i style={{ background: RED }} />Tesztek</span><span><i style={{ background: PURPLE }} />Kiírások</span></div>
          <LineChart labels={d.labels} dates={d.dates} lines={[{ name: 'Tesztek', color: RED, values: d.series.test }, { name: 'Kiírások', color: PURPLE, values: d.series.kiiras }]} extra={[{ name: 'ebből magas eredmény', color: '#ffd86b', values: d.series.magas }]} />
          <p className="adm-avg">{d.bucket === 'week' ? 'Heti' : 'Napi'} átlag: <b>{d.avgTest}</b> teszt</p>
        </section>

        <section className="adm-card">
          <h2 className="adm-h">{who} ticketek (segítségkérő és magas)</h2>
          <p className="adm-big"><b style={{ color: 'var(--t-purple)' }}>{d.totals.claimed}</b> átvett ticket</p>
          <p className="adm-big"><b style={{ color: TGREEN }}>{d.totals.closed}</b> lezárt ticket ({label.toLowerCase()})</p>
          <div className="adm-legend"><span><i style={{ background: PURPLE }} />Átvett</span><span><i style={{ background: GREEN }} />Lezárt</span></div>
          <LineChart labels={d.labels} dates={d.dates} lines={[{ name: 'Átvett', color: PURPLE, values: d.series.claimed }, { name: 'Lezárt', color: GREEN, values: d.series.closed }]} />
        </section>
      </div>

        <GmTable title={`Játékmódonként · ${label.toLowerCase()}`} gms={d.gms} who={who} empty="Ebben az időszakban még nincs rögzített teszt vagy kiírás." />

      <div className="adm-group">
        <div className="adm-sectRow">
          <h2 className="adm-sect">Ranglisták · heti pontok és promote pontok</h2>
          <PointsInfo rules={d.points.rules} showPromote={d.points.showPromote} />
        </div>
        <MyCard p={d.points} hasDiscord={!d.team} />
        <PointsBoard title="Teszter ranglista" sub="Heti pontok (hétfőtől vasárnapig)" rows={d.points.boards.tester} needed={d.points.needed} showPromote={d.points.showPromote} />
        <PointsBoard title="Regulátor ranglista" sub="Heti pontok (hétfőtől vasárnapig)" rows={d.points.boards.regulator} needed={d.points.needed} showPromote={d.points.showPromote} />
      {d.reviewers && (
          <Board title="Admin ranglista" all sub={`Elbírált jelentkezések · ${d.boardLabel}`} data={d.reviewers} unit="elbírálás" valueKey="reviewed" showRole
                 empty="Még nincs elbírált jelentkezés."
                 cols={[['reviewed', 'Elbírált'], ['accepted', 'Elfogadott'], ['rejected', 'Elutasított']]} />
      )}
      </div>
    </>
  );
}
