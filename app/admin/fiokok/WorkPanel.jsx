'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import GmIcon from '../../../components/GmIcon';
import { headUrl } from '../../../lib/head';
import { GAMEMODES } from '../../../lib/tiers';

const slugOf = (label) => GAMEMODES.find((g) => g.label === label)?.slug || String(label).toLowerCase();
const STATUS = {
  active: ['Aktív', 'active'],
  quiet: ['Csendes', 'warn'],
  idle: ['Inaktív', 'idle'],
  nodiscord: ['Nincs Discord ID', ''],
  untracked: ['Nem mért', ''],
};
const ago = (iso) => {
  if (!iso) return 'nincs adat';
  const m = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return 'most';
  if (m < 60) return `${m} perce`;
  if (m < 48 * 60) return `${Math.floor(m / 60)} órája`;
  return `${Math.floor(m / 1440)} napja`;
};
const hu = (n) => Number(n || 0).toLocaleString('hu-HU');

function Spark({ data, days }) {
  const max = Math.max(1, ...data);
  return (
    <span className="stf-spark" role="img" aria-label={`Az elmúlt ${data.length} nap aktivitása`}>
      {data.map((v, i) => <i key={i} className={v ? 'on' : ''} style={{ height: `${v ? 22 + (v / max) * 78 : 14}%` }} title={`${days?.[i] || ''}: ${v}`} />)}
    </span>
  );
}

export default function WorkPanel() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [mode, setMode] = useState('all');
  const [more, setMore] = useState(false);
  const [work, setWork] = useState('tester');

  const load = useCallback(async () => {
    setErr(null);
    const r = await fetch('/api/admin/staff-work', { cache: 'no-store' });
    if (r.status === 401) return window.location.reload();
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setErr(j.error || 'Hiba a betöltésnél.');
    setData(j);
  }, []);
  useEffect(() => { load(); }, [load]);

  const top = useMemo(() => {
    if (!data) return [];
    if (mode === 'all') return data.top.map((t) => ({ ...t, shownWeek: t.week, shownTotal: t.total, shownOpens: t.opens || 0, shownOpensWeek: t.opensWeek || 0 }));
    return data.top.filter((t) => t.modes.includes(mode))
      .map((t) => ({ ...t, shownWeek: t.by[mode]?.week || 0, shownTotal: t.by[mode]?.total || 0, shownOpens: t.opensBy?.[mode]?.total || 0, shownOpensWeek: t.opensBy?.[mode]?.week || 0 }))
      .sort((a, b) => b.shownWeek - a.shownWeek || b.shownTotal - a.shownTotal || a.name.localeCompare(b.name));
  }, [data, mode]);

  if (err) return <p className="adm-err">{err}</p>;
  if (!data) return <p className="adm-empty">Betöltés...</p>;
  const s = data.stats;
  const visible = more ? top : top.slice(0, 10);
  const W = {
    tester: { label: 'Teszter', unit: 'teszt', who: 'Teszter', d: { stats: { people: s.testers, week: s.week, total: s.total }, rows: data.staff } },
    regulator: { label: 'Regulátor', unit: 'kiírás', who: 'Regulátor', d: data.regulators },
    admin: { label: 'Admin', unit: 'elbírálás', who: 'Admin', d: data.admins },
  }[work];
  const wr = W.d.rows;

  return (
    <>
      <section className="adm-card">
        <div className="adm-top" style={{ marginBottom: 18 }}>
          <h2 className="adm-h" style={{ margin: 0 }}>Teszterek és tesztek</h2>
          <button className="adm-btn soft" onClick={load}>Frissítés</button>
        </div>
        <div className="stf-strip stf-strip6">
          <div><span>Teszter</span><b>{hu(s.testers)}</b></div>
          <div><span>Játékmód</span><b>{hu(s.modes)}</b></div>
          <div><span>Teszt 7 nap</span><b className="good">{hu(s.week)}</b></div>
          <div><span>Teszt összesen</span><b>{hu(s.total)}</b></div>
          <div><span>Queue nyitás 7 nap</span><b className="good">{hu(s.opensWeek)}</b></div>
          <div><span>Queue nyitás összesen</span><b>{hu(s.opensAll)}</b></div>
        </div>
        <div className="stf-modes">
          <button type="button" className={'stf-mode' + (mode === 'all' ? ' on' : '')} onClick={() => setMode('all')}>Összes <span className="stf-cnt">{s.testers}</span></button>
          {data.modes.map((g) => (
            <button key={g.slug} type="button" className={'stf-mode' + (mode === g.label ? ' on' : '')} onClick={() => setMode(g.label)} title={g.label} aria-label={`${g.label}: ${g.testers} teszter`}>
              <GmIcon slug={g.slug} size={18} /><span className="stf-cnt">{g.testers}</span>
            </button>
          ))}
        </div>

        <div className="stf-divider" />
        <h3 className="stf-subTitle">Top teszterek</h3>
        <p className="adm-muted">Az elmúlt 7 nap alapján rendezve, {mode === 'all' ? 'minden játékmód összesítve' : `csak a ${mode} játékmód`}.</p>
        {top.length === 0 ? <p className="adm-empty">Nincs teszter ebben a játékmódban.</p> : (
          <ol className="stf-top">
            {visible.map((t, i) => (
              <li key={t.id} className="stf-topRow">
                <span className={'stf-rank' + (i < 3 ? ' hot' : '')}>{i + 1}</span>
                <div className="stf-topMain">
                  <b>{t.name}</b>
                  <span className="stf-topIcons">{GAMEMODES.filter((g) => t.modes.includes(g.label)).map((g) => <span key={g.slug} title={g.label}><GmIcon slug={g.slug} size={16} /></span>)}</span>
                </div>
                <div className="stf-topPills">
                  <span className="stf-pill"><b>{hu(t.shownTotal)}</b> összes</span>
                  <span className="stf-pill"><b>{hu(t.shownWeek)}</b> 7 nap</span>
                  <span className="stf-pill" title="Queue nyitások (7 nap / összes)"><b>{hu(t.shownOpensWeek)}</b> / {hu(t.shownOpens)} queue</span>
                </div>
              </li>
            ))}
          </ol>
        )}
        {top.length > 10 && <button className="adm-btn soft stf-moreBtn" onClick={() => setMore((v) => !v)}>{more ? 'Kevesebb' : `Mind a ${top.length} megjelenítése`}</button>}
      </section>

      <section className="adm-card">
        <div className="adm-top" style={{ marginBottom: 14 }}>
          <h2 className="adm-h" style={{ margin: 0 }}>Staff munka</h2>
          <div className="adm-seg" role="tablist">
            {['tester', 'regulator', 'admin'].map((k) => <button key={k} role="tab" aria-selected={work === k} className={work === k ? 'on' : ''} onClick={() => setWork(k)}>{k === 'tester' ? 'Teszter' : k === 'regulator' ? 'Regulátor' : 'Admin'}</button>)}
          </div>
        </div>
        <p className="adm-muted" style={{ marginBottom: 16 }}>
          {work === 'tester' && 'A teszterek munkája a tesztjeik alapján számolódik.'}
          {work === 'regulator' && 'A regulátorok munkája a kiírásaik alapján számolódik.'}
          {work === 'admin' && 'Az adminok (admin, co-owner, manager) munkája az elbírált jelentkezéseik alapján számolódik.'}
          {' '}Aktív: az elmúlt 7 napban volt munkája. Csendes: 7 napja nincs, de az előtte lévő héten volt. Inaktív: 14 napja nincs. A mutató az elmúlt 14 napot mutatja.
        </p>
        <div className="stf-strip stf-strip3">
          <div><span>{W.who}</span><b>{hu(W.d.stats.people)}</b></div>
          <div><span>{W.unit} 7 nap</span><b className="good">{hu(W.d.stats.week)}</b></div>
          <div><span>{W.unit} összesen</span><b>{hu(W.d.stats.total)}</b></div>
        </div>
        <div className="adm-scroll" style={{ marginTop: 16 }}>
          <table className="adm-table">
            <thead><tr><th>Staff</th><th>Szerepkör</th><th className="num">7 nap</th><th className="num">Összes</th>{work === 'tester' && <th className="num" title="Queue nyitások: 7 nap / összes">Queue nyitás</th>}<th>Aktivitás</th></tr></thead>
            <tbody>
              {wr.map((p) => {
                const [label, cls] = STATUS[p.status];
                return (
                  <tr key={p.id}>
                    <td><div className="adm-who"><img src={headUrl(p.uuid || (p.mcName && /^[A-Za-z0-9_]{1,16}$/.test(p.mcName) ? p.mcName : 'MHF_Steve'), 64)} alt="" width={34} height={34} onError={(e) => (e.currentTarget.style.visibility = 'hidden')} /><div>{p.name}{p.mcName && <small>{p.mcName}</small>}</div></div></td>
                    <td><div className="stf-roleCell">{p.roles.map((r) => <span key={r.key} className={'adm-pill role-' + r.key}>{r.label}</span>)}</div></td>
                    <td className="num key">{hu(p.week)}</td>
                    <td className="num">{hu(p.total)}</td>
                    {work === 'tester' && <td className="num"><b>{hu(p.opensWeek)}</b> <span className="adm-muted">/ {hu(p.opens)}</span></td>}
                    <td>
                      <div className="stf-act">
                        <span className={'adm-pill ' + cls}>{label}</span>
                        <Spark data={p.spark} days={data.sparkDays} />
                        <small className="adm-muted">{p.status === 'nodiscord' ? 'Add meg a Discord ID-t' : p.last ? 'utoljára ' + ago(p.last) : 'nincs aktivitás'}</small>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {wr.length === 0 && <tr><td colSpan={work === 'tester' ? 6 : 5} className="adm-empty">Még nincs ilyen rangú staff tag.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
