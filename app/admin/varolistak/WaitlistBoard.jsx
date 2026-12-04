'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import GmIcon from '../../../components/GmIcon';
import { headUrl } from '../../../lib/head';
import { tierColor } from '../../../lib/tiers';
import { agoHu } from '../../../lib/time';
import { peek, stash } from '../dataCache';

const MIN = 60000;
// Várakozási idő hangsúlya: 30 percig nyugodt, 2 óráig figyelmeztető, utána sürgős.
const waitTone = (iso, now) => { const m = (now - new Date(iso).getTime()) / MIN; return m >= 120 ? 'late' : m >= 30 ? 'mid' : 'fresh'; };
const hhmm = (d) => d.toLocaleTimeString('hu-HU', { timeZone: 'Europe/Budapest', hour: '2-digit', minute: '2-digit', second: '2-digit' });

function CopyName({ name }) {
  const [done, setDone] = useState(false);
  if (!name) return null;
  const copy = async () => {
    try { await navigator.clipboard.writeText(name); setDone(true); setTimeout(() => setDone(false), 1400); } catch { /* a vágólap nem elérhető */ }
  };
  return (
    <button type="button" className={'wl-copy' + (done ? ' done' : '')} onClick={copy} aria-label={`${name} nevének másolása`} title="Név másolása">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {done ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <><rect x="9" y="9" width="11" height="11" rx="2.5" /><path d="M5 15V6.5A1.5 1.5 0 016.5 5H15" /></>}
      </svg>
    </button>
  );
}

function Entry({ e, i, now, hit }) {
  const tone = waitTone(e.joinedAt, now);
  return (
    <li className={'wl-entry' + (i === 0 ? ' next' : '') + (hit ? ' hit' : '')}>
      <span className="wl-rank">{i + 1}</span>
      <img className="wl-head" src={headUrl(e.uuid || 'MHF_Steve', 64)} alt="" width={36} height={36} />
      <div className="wl-who">
        <b>{e.name || 'Ismeretlen játékos'}</b>
        <small>{i === 0 ? <em>Következő</em> : null}{i === 0 ? ' · ' : ''}{e.id}</small>
      </div>
      {e.tier
        ? <span className="wl-tier" style={{ '--c': tierColor(e.tier) }} title="Jelenlegi tier ebben a játékmódban">{e.tier}</span>
        : <span className="wl-tier none" title="Még nincs tierje ebben a játékmódban">új</span>}
      <span className={'wl-wait ' + tone} title="Belépés ideje">{agoHu(e.joinedAt, now)}</span>
      <CopyName name={e.name} />
    </li>
  );
}

function Card({ l, now, q }) {
  const entries = l.entries;
  const oldest = entries[0]?.joinedAt;
  const needle = q.trim().toLowerCase();
  const hit = (e) => needle && ((e.name || '').toLowerCase().includes(needle) || e.id.includes(needle));
  return (
    <article className="wl-card" data-busy={entries.length ? 'yes' : 'no'}>
      <header className="wl-cardH">
        <GmIcon slug={l.slug} label={l.label} size={44} />
        <div className="wl-cardT">
          <h2>{l.label}</h2>
          <p>{l.openedBy ? `Megnyitotta: ${l.openedBy}` : 'Nyitott várólista'}</p>
        </div>
        <div className="wl-count"><b>{entries.length}</b><span>várakozó</span></div>
      </header>
      {entries.length === 0
        ? <p className="wl-empty">Még senki nem lépett be.</p>
        : <ol className="wl-list">{entries.map((e, i) => <Entry key={e.id} e={e} i={i} now={now} hit={hit(e)} />)}</ol>}
      {oldest && <footer className="wl-cardF"><span>Legrégebben vár</span><b className={waitTone(oldest, now)}>{agoHu(oldest, now)}</b></footer>}
    </article>
  );
}

// A nézet külön van a betöltéstől, hogy az adatok nélkül is megjeleníthető legyen.
export function WaitlistView({ lists, now, updated, onRefresh, err }) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('gm');
  const needle = q.trim().toLowerCase();

  const total = lists ? lists.reduce((n, l) => n + l.entries.length, 0) : 0;
  const longest = useMemo(() => {
    let best = null;
    for (const l of lists || []) { const e = l.entries[0]; if (e && (!best || e.joinedAt < best.at)) best = { at: e.joinedAt, label: l.label }; }
    return best;
  }, [lists]);

  const shown = useMemo(() => {
    let out = lists || [];
    if (needle) out = out.filter((l) => l.entries.some((e) => (e.name || '').toLowerCase().includes(needle) || e.id.includes(needle)));
    if (sort === 'busy') out = [...out].sort((a, b) => b.entries.length - a.entries.length);
    return out;
  }, [lists, needle, sort]);

  return (
    <>
      <div className="adm-top">
        <div>
          <h1 className="adm-title">Várólisták</h1>
          <p className="adm-lead">Csak a nyitott várólisták, a belépés sorrendjében. Magától frissül.</p>
        </div>
        <div className="wl-refresh">
          {updated && <small>Frissítve: {hhmm(updated)}</small>}
          <button className="adm-btn soft" onClick={onRefresh}>Frissítés</button>
        </div>
      </div>
      {err && <p className="adm-err">{err}</p>}
      {!lists && !err && <p className="adm-muted">Betöltés…</p>}
      {lists && lists.length === 0 && (
        <section className="wl-none">
          <b>Jelenleg nincs nyitott várólista</b>
          <p>A várólisták a Discordon nyílnak meg, itt automatikusan megjelennek, amint valaki megnyitja őket.</p>
        </section>
      )}
      {lists && lists.length > 0 && (
        <>
          <div className="wl-stats">
            <div className="wl-stat"><b>{lists.length}</b><span>nyitott várólista</span></div>
            <div className="wl-stat"><b>{total}</b><span>várakozó játékos</span></div>
            <div className="wl-stat" data-tone={longest ? waitTone(longest.at, now) : undefined}>
              <b>{longest ? agoHu(longest.at, now) : '–'}</b><span>{longest ? `a leghosszabb várakozás (${longest.label})` : 'nincs várakozó'}</span>
            </div>
          </div>
          <div className="wl-tools">
            <div className="wl-find">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4" /></svg>
              <input className="adm-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Játékos keresése (név vagy Discord ID)" aria-label="Játékos keresése a várólistákon" maxLength={40} />
            </div>
            <div className="wl-seg" role="group" aria-label="Rendezés">
              <button type="button" className={sort === 'gm' ? 'on' : ''} onClick={() => setSort('gm')}>Játékmód szerint</button>
              <button type="button" className={sort === 'busy' ? 'on' : ''} onClick={() => setSort('busy')}>Legtöbb várakozó elöl</button>
            </div>
          </div>
          {shown.length === 0
            ? <p className="wl-miss">Nincs ilyen játékos a nyitott várólistákon.</p>
            : <div className="wl-grid">{shown.map((l) => <Card key={l.label} l={l} now={now} q={q} />)}</div>}
        </>
      )}
    </>
  );
}

export default function WaitlistBoard() {
  const [lists, setLists] = useState(() => peek('/api/admin/waitlists')?.lists || null);
  const [err, setErr] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [updated, setUpdated] = useState(null);

  const load = useCallback(async () => {
    const r = await fetch('/api/admin/waitlists', { cache: 'no-store' }).catch(() => null);
    if (!r) return setErr('Hálózati hiba.');
    if (r.status === 401) return window.location.reload();
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setErr(j.error || 'Hiba a betöltésnél.');
    setErr('');
    stash('/api/admin/waitlists', j);
    setLists(j.lists);
    setNow(Date.now());
    setUpdated(new Date());
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);
  // a "x perce" feliratok a frissítések között is járjanak
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);

  return <WaitlistView lists={lists} now={now} updated={updated} onRefresh={load} err={err} />;
}
