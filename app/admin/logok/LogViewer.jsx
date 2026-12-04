'use client';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { LOG_CATS, LOG_GROUPS as ALL_GROUPS, MANAGER_ONLY_CATS } from '../../../lib/logMeta';
import { isHighTier, tierColor } from '../../../lib/tiers';
import { headUrl } from '../../../lib/head';
import { useConfirm } from '../Confirm';
import RollbackManager from './RollbackManager';

const CAT_LABEL = Object.fromEntries(LOG_CATS);
const NO_RESTORE_RANGE = ['cooldownok', 'panel', 'fiokok', 'defensek', 'bridgek', 'eszkozok', 'rendszer', 'tesztelok'];
const ALL = 'osszes';
const TRASH = 'torolt';
const ROLES = [['', 'Minden szerepkör'], ['admin', 'Admin'], ['coowner', 'Co-owner'], ['manager', 'Manager'], ['regulator', 'Regulátor'], ['moderator', 'Moderátor'], ['tester', 'Tesztelő'], ['other', 'Egyéb']];
const DAYS = [[7, '7 nap'], [30, '30 nap'], [90, '90 nap']];
const JSON_HEADERS = { 'Content-Type': 'application/json' };
const fmt = (iso) => new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'medium', timeStyle: 'short' });
const isHigh = (e) => isHighTier(e.tier);
const DAY_FMT = { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit' };
const dayKey = (iso) => new Date(iso).toLocaleDateString('sv-SE', DAY_FMT);
const hm = (iso) => new Date(iso).toLocaleTimeString('hu-HU', { timeZone: 'Europe/Budapest', hour: '2-digit', minute: '2-digit' });
const dayLabel = (k) => {
  const today = dayKey(new Date().toISOString()), yest = dayKey(new Date(Date.now() - 86400000).toISOString());
  const long = new Date(k + 'T12:00:00').toLocaleDateString('hu-HU', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
  return k === today ? `Ma · ${long}` : k === yest ? `Tegnap · ${long}` : long;
};
const isShort = (v) => v.length <= 38 && !v.includes('\n');

export default function LogViewer({ initial = null, canDelete = false, isManager = false, modes = [], recentRollbacks = [] }) {
  // az admin nem látja a Staff fiókok, Eszközök, Rendszer, Panel naplót és a Törölt kukát (csak a manager)
  const LOG_GROUPS = ALL_GROUPS.map(([k, l, cats]) => [k, l, isManager ? cats : cats.filter((c) => !MANAGER_ONLY_CATS.includes(c))]).filter(([, , cats]) => cats.length);
  const [confirm, confirmEl] = useConfirm();
  const [msg, setMsg] = useState(null);
  const [view, setView] = useState(ALL);
  const [sub, setSub] = useState('');
  const [type, setType] = useState('');
  const [onlyHigh, setOnlyHigh] = useState(false);
  const [days, setDays] = useState(30);
  const [role, setRole] = useState('');
  const [who, setWho] = useState('');
  const [q, setQ] = useState('');
  const [data, setData] = useState(initial ? { [`${ALL}:30`]: initial } : {});
  const [err, setErr] = useState('');
  const [limit, setLimit] = useState(60);
  const [rev, setRev] = useState(0);
  const [busy, setBusy] = useState(false);
  const [rg, setRg] = useState({ from: '', to: '', basis: 'event', cat: '' });
  const trash = view === TRASH;
  const key = `${trash ? TRASH : ALL}:${days}`;
  const entries = data[key];
  const group = LOG_GROUPS.find(([k]) => k === view);

  useEffect(() => {
    if (data[key]) return undefined;
    let dead = false;
    setErr('');
    fetch(`/api/admin/logs?cat=${trash ? TRASH : ALL}&days=${days}`, { cache: 'no-store' }).then(async (r) => {
      if (r.status === 401) return window.location.reload();
      const j = await r.json().catch(() => ({}));
      if (dead) return;
      if (!r.ok) return setErr(j.error || 'Hiba a betöltésnél.');
      setData((d) => ({ ...d, [key]: j.entries }));
    }).catch(() => !dead && setErr('Hálózati hiba.'));
    return () => { dead = true; };
  }, [key, rev]);

  const remove = async (e) => {
    if (!(await confirm({ title: 'Log törlése', message: 'A bejegyzés törlése a statisztikából is levonja (irányítópult, ranglisták). A Törölt fülön később visszaállíthatod. Folytatod?', confirmLabel: 'Törlés', danger: true }))) return;
    setMsg(null);
    const entry = { title: e.title, tone: e.tone, tier: e.tier, actor: e.actor, fields: e.fields };
    const r = await fetch('/api/admin/logs', { method: 'DELETE', headers: JSON_HEADERS, body: JSON.stringify({ id: e.id, entry }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setMsg({ ok: false, text: j.error || 'Hiba.' });
    setData((d) => Object.fromEntries(Object.entries(d).filter(([k]) => !k.startsWith(TRASH + ':')).map(([k, v]) => [k, v.filter((x) => x.id !== e.id)])));
    setMsg({ ok: true, text: 'Log törölve, a statisztika frissült. A Törölt fülön visszaállítható.' });
  };

  const restore = async (e) => {
    if (!(await confirm({ title: 'Log visszaállítása', message: 'A bejegyzés visszakerül a naplóba, és a statisztika is újra számolja (irányítópult, ranglisták). Folytatod?', confirmLabel: 'Visszaállítás', danger: false }))) return;
    setMsg(null);
    const r = await fetch('/api/admin/logs', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ action: 'restore', trashId: e.trashId }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setMsg({ ok: false, text: j.error || 'Hiba.' });
    setData((d) => Object.fromEntries(Object.entries(d).filter(([k]) => k.startsWith(TRASH + ':')).map(([k, v]) => [k, v.filter((x) => x.id !== e.id)])));
    setMsg({ ok: true, text: 'Log visszaállítva, a statisztika frissült.' });
  };

  const restoreRange = async () => {
    setMsg(null);
    if (!rg.from || !rg.to) return setMsg({ ok: false, text: 'Add meg a kezdő és a záró dátumot.' });
    if (rg.from > rg.to) return setMsg({ ok: false, text: 'A kezdő dátum nem lehet későbbi a zárónál.' });
    const call = async (extra = {}) => {
      const r = await fetch('/api/admin/logs', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ action: 'restoreRange', ...rg, ...extra }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Hiba.');
      return j;
    };
    setBusy(true);
    try {
      const pre = await call({ dryRun: true });
      if (!pre.count) return setMsg({ ok: false, text: 'Ebben az időszakban nincs visszaállítható törölt log.' });
      const what = rg.basis === 'deleted' ? 'törölt' : 'keletkezett';
      const ok = await confirm({ title: 'Logok visszaállítása', message: `${pre.count} log lesz visszaállítva (${rg.from} – ${rg.to} között ${what}${rg.cat ? ', csak a kiválasztott kategóriából' : ''}). A statisztika is újra számolja őket. Folytatod?`, confirmLabel: 'Visszaállítás', danger: false });
      if (!ok) return;
      let restored = 0;
      const skip = [];
      const reasons = new Set();
      for (let i = 0; i < 200; i++) {
        const j = await call({ skip });
        restored += j.restored || 0;
        for (const f of j.failed || []) { skip.push(f.id); reasons.add(f.error); }
        if (!j.remaining || (!j.restored && !(j.failed || []).length)) break;
      }
      setData({});
      setRev((n) => n + 1);
      setMsg({ ok: skip.length === 0, text: `${restored} log visszaállítva${skip.length ? `, ${skip.length} nem sikerült (${[...reasons].join(' ')})` : ''}.` });
    } catch (e) {
      setMsg({ ok: false, text: e.message || 'Hiba.' });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => { setLimit(60); }, [key, view, sub, type, onlyHigh, role, who, q]);

  const pick = (v) => { setView(v); setSub(''); setType(''); setWho(''); };
  const scope = useMemo(() => (entries || []).filter((e) => !group || group[2].includes(e.cat)), [entries, view]);
  const inCat = useMemo(() => scope.filter((e) => !sub || e.cat === sub), [scope, sub]);
  const names = useMemo(() => [...new Set(inCat.map((e) => e.actor.name))].sort((a, b) => a.localeCompare(b)), [inCat]);
  const types = useMemo(() => [...new Set(inCat.map((e) => e.title))].sort((a, b) => a.localeCompare(b)), [inCat]);
  const count = (f) => (entries || []).filter(f).length;
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return inCat.filter((e) => (!role || e.actor.roleKey === role) && (!who || e.actor.name === who) && (!type || e.title === type) && (!onlyHigh || isHigh(e))
      && (!s || e.title.toLowerCase().includes(s) || e.actor.name.toLowerCase().includes(s) || e.fields.some(([, v]) => v.toLowerCase().includes(s))));
  }, [inCat, role, who, type, onlyHigh, q]);
  const highCount = useMemo(() => shown.filter(isHigh).length, [shown]);
  const subCats = group ? group[2] : trash ? LOG_CATS.map(([k]) => k).filter((k) => !NO_RESTORE_RANGE.includes(k)) : [];

  return (
    <>
      {confirmEl}
      <div>
        <h1 className="adm-title">Logok</h1>
        <p className="adm-lead">Ki mit csinált, egyben: az Összes nézetben minden esemény látszik, a csoportok (Eredmények, Moderáció, Staff műveletek, Panel és rendszer) egy-egy szűrőbe vonják össze a kategóriákat. A magas eredményeknél a fightok és az előző tier is megjelenik. Egy log törlése a statisztikából is levonja, de a Törölt fülről visszaállítható.</p>
      </div>
      {isManager && (
        <details className="adm-card" style={{ marginBottom: 14 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 800 }}>Tier visszaállítás <small className="adm-muted">(csak manager)</small></summary>
          <div style={{ marginTop: 14 }}><RollbackManager modes={modes} recent={recentRollbacks} /></div>
        </details>
      )}

      <section className="adm-card lg-filters">
        <div className="adm-chips">
          <button type="button" className={'adm-chip' + (view === ALL ? ' on' : '')} onClick={() => pick(ALL)}>Összes{entries && view === ALL && <span className="lg-n">{entries.length}</span>}</button>
          {LOG_GROUPS.map(([k, l, cats]) => (
            <button key={k} type="button" className={'adm-chip' + (view === k ? ' on' : '')} onClick={() => pick(k)}>{l}{!trash && entries && <span className="lg-n">{count((e) => cats.includes(e.cat))}</span>}</button>
          ))}
          {isManager && <button type="button" className={'adm-chip' + (trash ? ' on' : '')} onClick={() => pick(TRASH)}>Törölt</button>}
        </div>
        {subCats.length > 0 && (
          <div className="adm-chips lg-sub">
            <button type="button" className={'adm-chip sm' + (!sub ? ' on' : '')} onClick={() => { setSub(''); setType(''); setWho(''); }}>Mind</button>
            {subCats.map((c) => (
              <button key={c} type="button" className={'adm-chip sm' + (sub === c ? ' on' : '')} onClick={() => { setSub(c); setType(''); setWho(''); }}>{CAT_LABEL[c]}{entries && <span className="lg-n">{count((e) => e.cat === c)}</span>}</button>
            ))}
          </div>
        )}
        <div className="lg-row">
          <select className="adm-input" value={type} onChange={(e) => setType(e.target.value)} aria-label="Esemény típusa">
            <option value="">Minden esemény</option>
            {types.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select className="adm-input" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Szerepkör">
            {ROLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <select className="adm-input" value={who} onChange={(e) => setWho(e.target.value)} aria-label="Név">
            <option value="">Minden név</option>
            {names.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          <select className="adm-input" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label={trash ? 'Mikor törölték' : 'Időszak'}>
            {DAYS.map(([k, l]) => <option key={k} value={k}>{trash ? `Törölve: ${l}` : l}</option>)}
          </select>
          <button type="button" className={'adm-chip' + (onlyHigh ? ' on' : '')} onClick={() => setOnlyHigh((v) => !v)} aria-pressed={onlyHigh}>★ Csak magas eredmények</button>
          <input className="adm-input" style={{ flex: 1, minWidth: 200 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Keresés a logokban (játékos, staff, indok, ellenfél…)" />
        </div>
      </section>

      {trash && canDelete && (
        <section className="adm-card lg-filters">
          <div>
            <b>Visszaállítás dátumtól dátumig</b>
            <p className="adm-muted">Az összes, a megadott napok közé eső törölt log visszakerül a naplóba és a statisztikába. A záró nap is benne van (magyar idő szerint).</p>
          </div>
          <div className="lg-row">
            <label className="lg-lab">Mettől<input className="adm-input" type="date" value={rg.from} max={rg.to || undefined} onChange={(e) => setRg((r) => ({ ...r, from: e.target.value }))} /></label>
            <label className="lg-lab">Meddig<input className="adm-input" type="date" value={rg.to} min={rg.from || undefined} onChange={(e) => setRg((r) => ({ ...r, to: e.target.value }))} /></label>
            <label className="lg-lab">Melyik dátum alapján
              <select className="adm-input" value={rg.basis} onChange={(e) => setRg((r) => ({ ...r, basis: e.target.value }))}>
                <option value="event">A log keletkezése</option>
                <option value="deleted">A törlés ideje</option>
              </select>
            </label>
            <label className="lg-lab">Kategória
              <select className="adm-input" value={rg.cat} onChange={(e) => setRg((r) => ({ ...r, cat: e.target.value }))}>
                <option value="">Minden kategória</option>
                {LOG_CATS.filter(([k]) => !NO_RESTORE_RANGE.includes(k)).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </label>
            <button type="button" className="adm-btn" style={{ alignSelf: 'flex-end' }} disabled={busy} onClick={restoreRange}>{busy ? 'Visszaállítás…' : 'Visszaállítás'}</button>
          </div>
        </section>
      )}

      {err && <p className="adm-err">{err}</p>}
      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'}>{msg.text}</p>}
      {!err && !entries && <p className="adm-empty">Betöltés…</p>}
      {entries && (
        <>
          <p className="adm-muted">{shown.length} bejegyzés{highCount ? ` · ebből ${highCount} magas eredmény` : ''}{entries.length >= 500 ? ' (a legutóbbiak látszanak)' : ''}</p>
          {shown.length === 0 ? <p className="adm-empty">{trash ? 'Nincs törölt log ebben az időszakban.' : 'Nincs találat a kiválasztott szűrőkkel ebben az időszakban.'}</p> : (
            <div className="lg-feed">
              {(() => {
                const out = [];
                let last = '';
                for (const e of shown.slice(0, limit)) {
                  const dk = dayKey(e.at);
                  if (dk !== last) { last = dk; out.push(<div key={'d' + dk} className="lg-day"><h3>{dayLabel(dk)}</h3><span>{shown.filter((x) => dayKey(x.at) === dk).length}</span></div>); }
                  const short = e.fields.filter(([, v]) => isShort(v));
                  const long = e.fields.filter(([, v]) => !isShort(v));
                  out.push(
                    <article key={e.id} className={'lg-item' + (isHigh(e) ? ' high' : '')} style={{ '--c': e.tone }}>
                      <time className="lg-hm" dateTime={e.at} title={fmt(e.at)}>{hm(e.at)}</time>
                      <span className="lg-pin" aria-hidden="true" />
                      <div className="lg-card">
                        <div className="lg-line">
                          <span className="lg-ttl">{e.title}</span>
                          {e.tier && <span className="adm-tier" style={{ '--c': tierColor(e.tier) }}>{e.tier}</span>}
                          {isHigh(e) && <span className="lg-high">Magas</span>}
                          <span className="lg-cat">{CAT_LABEL[e.cat] || e.cat}</span>
                          {canDelete && trash && <button type="button" className="adm-btn soft lg-act" onClick={() => restore(e)}>Visszaállítás</button>}
                          {canDelete && !trash && !e.locked && <button type="button" className="adm-btn soft lg-act" onClick={() => remove(e)}>Törlés</button>}
                        </div>
                        <div className="lg-by">
                          <img src={headUrl(e.actor.uuid || e.actor.name, 64)} alt="" width={22} height={22} onError={(ev) => (ev.currentTarget.style.visibility = 'hidden')} />
                          <b>{e.actor.name}</b><span className={'lg-role ' + e.actor.roleKey}>{e.actor.role}</span>
                        </div>
                        {short.length > 0 && <div className="lg-chips">{short.map(([k, v]) => <span key={k} className="lg-chip"><i>{k}</i>{v}</span>)}</div>}
                        {long.length > 0 && <dl className="lg-fields">{long.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>)}</dl>}
                      </div>
                    </article>
                  );
                }
                return out;
              })()}
            </div>
          )}
          {shown.length > limit && <button type="button" className="adm-btn soft" style={{ alignSelf: 'center' }} onClick={() => setLimit((n) => n + 60)}>Továbbiak betöltése</button>}
        </>
      )}
    </>
  );
}
