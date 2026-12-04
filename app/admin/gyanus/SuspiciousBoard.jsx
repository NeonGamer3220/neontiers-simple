'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';

const CATS = [
  ['tier', 'Gyors tier változtatás'], ['test', 'Gyors teszt'], ['ban', 'Ban / ban kerülés'], ['staff', 'Staff visszaélés'], ['login', 'Belépés és fiókok'],
];
const SEV = { high: 'Súlyos', med: 'Közepes', low: 'Alacsony' };
const DAYS = [[1, '24 óra'], [7, '7 nap'], [30, '30 nap']];
const STATE = [['open', 'Új'], ['done', 'Átnézett'], ['all', 'Mind']];
const PAGE = 30;
const TZ = 'Europe/Budapest';

function fmt(iso) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hourCycle: 'h23', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.month}. ${p.day}. ${p.hour}:${p.minute}`;
}
function ago(iso, now) {
  const m = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (m < 60) return `${m} perce`;
  if (m < 48 * 60) return `${Math.floor(m / 60)} órája`;
  return `${Math.floor(m / 1440)} napja`;
}

function CatIcon({ cat, size = 18 }) {
  const p = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, style: { flex: '0 0 auto' } };
  if (cat === 'tier') return <svg {...p}><path d="M3 17l6-6 4 4 8-8" /><path d="M14 7h7v7" /></svg>;
  if (cat === 'test') return <svg {...p}><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2 2" /><path d="M9 2h6" /></svg>;
  if (cat === 'ban') return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="m5.6 5.6 12.8 12.8" /></svg>;
  if (cat === 'staff') return <svg {...p}><path d="M12 3 2 21h20L12 3Z" /><path d="M12 10v5M12 18v.01" /></svg>;
  return <svg {...p}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>;
}

export default function SuspiciousBoard({ initial }) {
  const [data, setData] = useState(initial);
  const [days, setDays] = useState(initial.days || 7);
  const [cat, setCat] = useState('all');
  const [sev, setSev] = useState('all');
  const [state, setState] = useState('open');
  const [limit, setLimit] = useState(PAGE);
  const [openId, setOpenId] = useState(null);
  const [notes, setNotes] = useState({});
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [now, setNow] = useState(null);
  const [loading, setLoading] = useState(false);
  const first = useRef(true);

  const load = async (d, quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const r = await fetch(`/api/admin/suspicious?days=${d}`, { cache: 'no-store' });
      if (r.status === 401) return window.location.reload();
      const j = await r.json();
      if (r.ok) { setData(j); setErr(''); } else setErr(j.error || 'Hiba a frissítéskor.');
    } catch { setErr('Nem sikerült frissíteni.'); }
    if (!quiet) setLoading(false);
  };

  useEffect(() => {
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(tick);
  }, []);
  useEffect(() => {
    if (first.current) { first.current = false; } else load(days);
    const poll = setInterval(() => load(days, true), 60000);
    return () => clearInterval(poll);
  }, [days]);

  const review = async (it, status) => {
    setBusy(it.id);
    try {
      const r = await fetch('/api/admin/suspicious', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: it.id, status, note: notes[it.id] || '' }) });
      if (r.status === 401) return window.location.reload();
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setErr(j.error || 'A mentés nem sikerült.');
      setErr('');
      setData((d) => {
        const items = d.items.map((x) => (x.id === it.id ? { ...x, review: status === 'new' ? null : { status, note: notes[it.id] || '', by: 'te', at: new Date().toISOString() } } : x));
        const open = items.filter((x) => !x.review);
        return { ...d, items, openCount: open.length, highCount: open.filter((x) => x.severity === 'high').length, counts: Object.fromEntries(CATS.map(([k]) => [k, open.filter((x) => x.cat === k).length])) };
      });
    } catch { setErr('A mentés nem sikerült.'); } finally { setBusy(''); }
  };

  const list = useMemo(() => data.items.filter((x) => (cat === 'all' || x.cat === cat) && (sev === 'all' || x.severity === sev)
    && (state === 'all' || (state === 'open' ? !x.review : Boolean(x.review)))), [data, cat, sev, state]);
  const shown = list.slice(0, limit);
  const th = data.th || {};

  return (
    <>
      <div>
        <h1 className="adm-title">Gyanús aktivitás</h1>
        <p className="adm-muted" style={{ marginTop: 6 }}>Gyors tier változtatások, lehetséges ban kerülés, staff visszaélés és gyanús belépések. Csak a manager látja.</p>
      </div>

      <div className="adm-stats sus-stats">
        <div><span>Új találat</span><b style={{ color: data.openCount ? 'var(--t-orange)' : undefined }}>{data.openCount}</b></div>
        <div><span>Ebből súlyos</span><b style={{ color: data.highCount ? 'var(--t-red)' : undefined }}>{data.highCount}</b></div>
        {CATS.slice(0, 4).map(([k, l]) => <div key={k}><span>{l}</span><b>{data.counts?.[k] || 0}</b></div>)}
      </div>

      <div className="adm-filters">
        <div className="adm-seg">
          {DAYS.map(([k, l]) => <button key={k} className={days === k ? 'on' : ''} onClick={() => { setDays(k); setLimit(PAGE); }}>{l}</button>)}
        </div>
        <div className="adm-seg">
          {STATE.map(([k, l]) => <button key={k} className={state === k ? 'on' : ''} onClick={() => { setState(k); setLimit(PAGE); }}>{l}</button>)}
        </div>
        <div className="adm-seg">
          {[['all', 'Minden súlyosság'], ['high', 'Súlyos'], ['med', 'Közepes'], ['low', 'Alacsony']].map(([k, l]) => <button key={k} className={sev === k ? 'on' : ''} onClick={() => { setSev(k); setLimit(PAGE); }}>{l}</button>)}
        </div>
      </div>
      <div className="adm-chips">
        <button className={'adm-chip' + (cat === 'all' ? ' on' : '')} onClick={() => { setCat('all'); setLimit(PAGE); }}>Minden kategória</button>
        {CATS.map(([k, l]) => <button key={k} className={'adm-chip' + (cat === k ? ' on' : '')} onClick={() => { setCat(k); setLimit(PAGE); }}><CatIcon cat={k} size={14} />{l}{data.counts?.[k] ? ` (${data.counts[k]})` : ''}</button>)}
      </div>

      {err && <p className="adm-err">{err}</p>}
      {data.reviewsMissing && <p className="adm-note">Az „Átnézve” jelöléshez futtasd le egyszer az <code>sql/suspicious.sql</code> fájlt a Supabase SQL Editorban. Addig a találatok láthatók, de nem jelölhetők.</p>}
      {data.capped && <p className="adm-note">Nagyon sok eredmény volt ebben az időszakban, ezért csak a legutóbbi 6000-et vizsgáltuk. Válassz rövidebb időszakot a pontosabb képhez.</p>}

      <div className={'sus-list' + (loading ? ' loading' : '')}>
        {shown.map((it) => {
          const open = openId === it.id;
          return (
            <article key={it.id} className={`sus-item sev-${it.severity}` + (it.review ? ' done' : '')}>
              <div className="sus-ico"><CatIcon cat={it.cat} size={22} /></div>
              <div className="sus-body">
                <div className="adm-pills">
                  <span className={`adm-pill sus-sev ${it.severity}`}>{SEV[it.severity]}</span>
                  <span className="adm-pill">{CATS.find(([k]) => k === it.cat)?.[1]}</span>
                  {it.review && <span className={'adm-pill ' + (it.review.status === 'flagged' ? 'banned' : 'active')}>{it.review.status === 'flagged' ? 'Megjelölve' : 'Átnézve'}</span>}
                </div>
                <h3>{it.title}</h3>
                <p className="sus-text">{it.text}</p>
                <p className="adm-meta">
                  {fmt(it.at)}{now ? ` (${ago(it.at, now)})` : ''}
                  {it.actor ? <> · Staff: <b>{it.actor}</b></> : null}
                  {it.subject ? <> · Játékos: <b>{it.subject}</b></> : null}
                  {it.review && <> · {it.review.status === 'flagged' ? 'Megjelölte' : 'Átnézte'}: {it.review.by}{it.review.note ? ` – „${it.review.note}”` : ''}</>}
                </p>
                {open && (
                  <div className="sus-more">
                    {it.facts?.length > 0 && <dl className="sus-facts">{it.facts.map(([k, v], i) => <div key={i}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
                    {!data.reviewsMissing && (
                      <input className="adm-input" placeholder="Megjegyzés (nem kötelező)" maxLength={300} value={notes[it.id] || ''} onChange={(e) => setNotes((n) => ({ ...n, [it.id]: e.target.value }))} />
                    )}
                  </div>
                )}
              </div>
              <div className="adm-tkSide">
                <button className={'adm-btn soft' + (open ? ' on' : '')} onClick={() => setOpenId(open ? null : it.id)}>{open ? 'Részletek ▴' : 'Részletek ▾'}</button>
                {it.href && <Link className="adm-btn soft" href={it.href}>Megnyitás</Link>}
                {!data.reviewsMissing && (it.review
                  ? <button className="adm-btn soft" disabled={busy === it.id} onClick={() => review(it, 'new')}>Visszaállítás újnak</button>
                  : <>
                    <button className="adm-btn green" disabled={busy === it.id} onClick={() => review(it, 'ok')}>Rendben, átnéztem</button>
                    <button className="adm-btn danger" disabled={busy === it.id} onClick={() => review(it, 'flagged')}>Megjelölöm</button>
                  </>)}
              </div>
            </article>
          );
        })}
        {list.length === 0 && <p className="adm-empty">{state === 'open' ? 'Nincs új gyanús aktivitás ebben az időszakban. 🎉' : 'Nincs megjeleníthető találat.'}</p>}
      </div>
      {list.length > shown.length && <button className="adm-btn soft" style={{ alignSelf: 'center' }} onClick={() => setLimit(limit + PAGE)}>Továbbiak ({list.length - shown.length})</button>}

      <details className="adm-card sus-rules">
        <summary>Mit figyel a rendszer?</summary>
        <ul>
          <li><b>Gyors teszt:</b> egy teszt {th.fastTestMin} percnél hamarabb zárul le eredménnyel (súlyos: {th.fastTestHighMin} perc alatt).</li>
          <li><b>Gyors tier változtatás:</b> egy staff tag {th.tierBurst?.n}+ tiert ír ki {Math.round((th.tierBurst?.windowMs || 0) / 60000)} percen belül, vagy ugyanaz a játékos + játékmód {th.flip?.n}× változik 24 órán belül.</li>
          <li><b>Ban / ban kerülés:</b> aktív kitiltás alatt álló játékosnak új eredménye vagy lezárt tesztje van; {th.banBurst?.n}+ kitiltás {Math.round((th.banBurst?.windowMs || 0) / 60000)} percen belül; {Math.round((th.banQuickLiftMs || 0) / 60000)} percen belül feloldott ban; többször kitiltott játékos.</li>
          <li><b>Staff visszaélés:</b> saját tier módosítása; ugyanazt a játékost {th.repeatPair?.n}+ alkalommal teszteli ugyanaz a staff; tömeges kitiltás módosítás vagy törlés.</li>
          <li><b>Belépés és fiókok:</b> jelszó-találgatás, több fiók egy IP-ről, egy fiók több IP-ről, sikertelen belépés (korábban a Discord gyanús-aktivitás csatornába ment).</li>
        </ul>
        <p className="adm-muted">A küszöbök a <code>lib/suspicious.js</code> <code>TH</code> objektumában állíthatók. A gyanús találat nem bizonyíték, csak jelzés: érdemes megnézni a hozzá tartozó ticketet vagy logot.</p>
      </details>
    </>
  );
}
