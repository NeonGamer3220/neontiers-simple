'use client';
import { useConfirm } from '../Confirm';
import { pointsOf } from '../../../lib/reviewWeights';
import { FLAG_LABEL, answerFlag, countFlags, shortIsFine } from '../../../lib/questionKinds';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const POS = { teszter: 'Teszter', moderator: 'Moderátor', regulator: 'Regulátor', partner_manager: 'Partner Manager' };
const ORAL = { pending: 'Függőben', passed: 'Átment', failed: 'Nem ment át' };
const parseKey = (k) => { const [src, id] = String(k).includes(':') ? String(k).split(':') : ['discord', String(k)]; return { src, id }; };
const STATUS = { submitted: 'Függőben', accepted: 'Elfogadva', rejected: 'Elutasítva' };
const fmt = (iso) => (iso ? new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'medium', timeStyle: 'short' }) : '–');
const BAND = { strong: ['Erős', '#4ade80'], mid: ['Közepes', '#ffb454'], weak: ['Gyenge', '#ff6b6b'] };
const bandOf = (pct) => (pct >= 75 ? 'strong' : pct >= 50 ? 'mid' : 'weak');
const MS_DAY = 86400000;
const waitDays = (a) => Math.floor((Date.now() - new Date(a.submitted_at || 0).getTime()) / MS_DAY);
const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const SORTS = [['new', 'Legújabb elöl'], ['old', 'Legrégebbi elöl (régóta várók)'], ['ai_desc', 'AI % csökkenő'], ['ai_asc', 'AI % növekvő']];
const effScore = (a) => (a.ai_oral_score != null ? a.ai_oral_score : a.ai_score);
const TEMPLATES = {
  accepted: ['Gratulálok, elfogadtuk a jelentkezésed! A következő lépés a szóbeli meghallgatás, hamarosan felvesszük veled a kapcsolatot.', 'Elfogadtuk a jelentkezésed, köszönjük a részletes válaszaidat!'],
  rejected: ['Köszönjük a jelentkezésed, de most nem tudunk elfogadni. Később szívesen látjuk az új jelentkezésed.', 'A válaszaid túl rövidek voltak, ezért most nem tudtunk elfogadni. Próbáld újra részletesebb válaszokkal.', 'Jelenleg erre a pozícióra nincs szükségünk, de köszönjük az érdeklődést.'],
};
const post = (body) => fetch('/api/admin/applications', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  .then(async (r) => ({ ok: r.ok, ...(await r.json().catch(() => ({}))) }));

const took = (a) => {
  const ms = new Date(a.submitted_at) - new Date(a.started_at);
  if (!a.started_at || !a.submitted_at || !(ms >= 0)) return '';
  const s = Math.round(ms / 1000), m = Math.floor(s / 60), h = Math.floor(m / 60);
  return h ? `${h} óra ${m % 60} perc` : m ? `${m} perc ${s % 60} mp` : `${s} mp`;
};

export default function ApplicationsManager({ canDelete, initial = null, me = null }) {
  const [confirm, confirmEl] = useConfirm();
  const [list, setList] = useState(initial);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState(null);
  const [status, setStatus] = useState('submitted');
  const [position, setPosition] = useState('all');
  const [band, setBand] = useState('all');
  const [oralF, setOralF] = useState('all');
  const [sort, setSort] = useState('new');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(50);
  const [selId, setSelId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [bulk, setBulk] = useState(null);
  const [checked, setChecked] = useState(() => new Set());
  const [bulkMsg, setBulkMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setErr('');
    try {
      const r = await fetch('/api/admin/applications', { cache: 'no-store' });
      if (r.status === 401) return window.location.reload();
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setErr(j.error || 'Hiba a betöltésnél.');
      setList(j.applications);
    } catch { setErr('Nem sikerült elérni a szervert.'); }
  }, []);
  useEffect(() => { if (!initial) load(); }, [load]);

  useEffect(() => { const id = new URLSearchParams(window.location.search).get('id'); if (id) { setSelId(`discord:${id}`); setStatus('all'); } }, []);

  useEffect(() => {
    if (!selId) { setDetail(null); return; }
    let alive = true;
    (async () => {
      const { src, id } = parseKey(selId);
      const r = await fetch(`/api/admin/applications?id=${encodeURIComponent(id)}&src=${src}`, { cache: 'no-store' });
      const j = await r.json().catch(() => ({}));
      if (!alive) return;
      if (r.ok) setDetail(j.application); else { setDetail(null); setMsg({ ok: false, text: j.error || 'Hiba.' }); }
    })();
    return () => { alive = false; };
  }, [selId]);

  const counts = useMemo(() => {
    const c = { submitted: 0, accepted: 0, rejected: 0, oralPending: 0, old: 0, ai: 0, aiN: 0 };
    for (const a of list || []) {
      c[a.status] = (c[a.status] || 0) + 1;
      if (a.status === 'accepted' && (a.oral_status || 'pending') === 'pending') c.oralPending++;
      if (a.status === 'submitted' && waitDays(a) >= 3) c.old++;
      if (effScore(a) != null) { c.ai += effScore(a); c.aiN++; }
    }
    return c;
  }, [list]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const out = (list || []).filter((a) => (status === 'all' || a.status === status)
      && (position === 'all' || a.position === position)
      && (band === 'all' || (band === 'none' ? effScore(a) == null : effScore(a) != null && bandOf(effScore(a)) === band))
      && (oralF === 'all' || (a.status === 'accepted' && (a.oral_status || 'pending') === oralF))
      && (!needle || (a.discord_name || '').toLowerCase().includes(needle) || (a.discord_id || '').includes(q.trim()) || (a.mc_name || '').toLowerCase().includes(needle)
        || (a.reviewed_by || '').toLowerCase().includes(needle)));
    const t = (a) => new Date(a.submitted_at || 0).getTime();
    out.sort((a, b) => (sort === 'old' ? t(a) - t(b)
      : sort === 'ai_desc' ? (effScore(b) ?? -1) - (effScore(a) ?? -1)
      : sort === 'ai_asc' ? (effScore(a) ?? 101) - (effScore(b) ?? 101)
      : t(b) - t(a)));
    return out;
  }, [list, status, position, band, oralF, sort, q]);

  const onOral = useCallback((key, score) => setList((l) => (l || []).map((a) => (a.key === key ? { ...a, ai_oral_score: score } : a))), []);
  const onScored = useCallback((key, score) => setList((l) => (l || []).map((a) => (a.key === key ? { ...a, ai_score: score } : a))), []);

  const idx = shown.findIndex((a) => a.key === selId);
  const go = useCallback((d) => {
    if (!shown.length) return;
    const n = idx < 0 ? 0 : Math.min(shown.length - 1, Math.max(0, idx + d));
    setSelId(shown[n].key); setMsg(null);
  }, [shown, idx]);
  useEffect(() => {
    const h = (e) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); go(1); }
      if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); go(-1); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [go]);

  const reviewAll = async () => {
    const todo = (list || []).filter((a) => a.status === 'submitted' && a.ai_score == null).slice(0, 20);
    if (!todo.length) return setMsg({ ok: true, text: 'Nincs értékelésre váró függő jelentkezés.' });
    setMsg(null); setBulk({ done: 0, total: todo.length });
    let failed = '';
    for (let i = 0; i < todo.length; i++) {
      const r = await post({ id: todo[i].id, src: todo[i].src, action: 'review' });
      if (r.ok) onScored(todo[i].key, r.score); else { failed = r.error || 'Hiba.'; break; }
      setBulk({ done: i + 1, total: todo.length });
    }
    setBulk(null);
    setMsg(failed ? { ok: false, text: failed } : { ok: true, text: 'Az AI értékelés kész.' });
  };

  // Döntés után a listában a következő jelentkezésre ugrunk (függő nézetben a döntött kikerül a listából).
  const decide = async (a, st, note, message) => {
    setMsg(null);
    const r = await post({ id: a.id, src: a.src, status: st, note, message });
    setMsg(r.ok ? { ok: true, text: st === 'submitted' ? 'Visszaállítva függőbe.' : st === 'accepted' ? 'Elfogadva.' : 'Elutasítva.' } : { ok: false, text: r.error || 'Hiba.' });
    if (!r.ok) return;
    const nextKey = status === 'submitted' && st !== 'submitted' ? (shown[idx + 1] || shown[idx - 1])?.key : null;
    await load();
    if (nextKey) setSelId(nextKey); else { setSelId(null); setTimeout(() => setSelId(a.key), 0); }
  };
  const oral = async (a, result, note) => {
    setMsg(null);
    const r = await post({ id: a.id, src: a.src, action: 'oral', result, note });
    if (!r.ok) return setMsg({ ok: false, text: r.error || 'Hiba.' });
    setMsg({ ok: true, text: result === 'passed' ? `Szóbeli elfogadva.${r.panel?.note ? ' ' + r.panel.note : ''}` : result === 'failed' ? 'Szóbeli elutasítva.' : 'Szóbeli visszaállítva függőbe.' });
    await load(); setSelId(null); setTimeout(() => setSelId(a.key), 0);
  };
  const remove = async (a) => {
    if (!(await confirm({ title: 'Jelentkezés törlése', message: 'A jelentkezés végleges törlése? Ez nem visszavonható.', confirmLabel: 'Törlés' }))) return;
    const r = await post({ id: a.id, src: a.src, action: 'delete' });
    setMsg(r.ok ? { ok: true, text: 'Jelentkezés törölve.' } : { ok: false, text: r.error || 'Hiba.' });
    if (r.ok) { setSelId(null); setDetail(null); await load(); }
  };

  const toggle = (key) => setChecked((c) => { const n = new Set(c); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  const pendingShown = shown.filter((a) => a.status === 'submitted');
  const bulkDecide = async (st) => {
    const items = (list || []).filter((a) => checked.has(a.key) && a.status === 'submitted').map((a) => ({ id: a.id, src: a.src }));
    if (!items.length) return;
    if (!(await confirm({ title: st === 'accepted' ? 'Tömeges elfogadás' : 'Tömeges elutasítás', confirmLabel: st === 'accepted' ? 'Elfogadás' : 'Elutasítás', danger: st === 'rejected',
      message: `${items.length} függő jelentkezés ${st === 'accepted' ? 'elfogadása' : 'elutasítása'}${bulkMsg.trim() ? ' ugyanazzal az üzenettel' : ' üzenet nélkül'}. A jelentkezők privátban értesítést kapnak. Folytatod?` }))) return;
    setBusy(true); setMsg(null);
    const r = await post({ action: 'bulk', status: st, message: bulkMsg, items });
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: `${r.done} jelentkezés ${st === 'accepted' ? 'elfogadva' : 'elutasítva'}${r.skipped ? `, ${r.skipped} kihagyva` : ''}.` } : { ok: false, text: r.error || 'Hiba.' });
    if (r.ok) { setChecked(new Set()); setBulkMsg(''); setSelId(null); await load(); }
  };

  const exportCsv = () => {
    const rows = [['Név', 'Minecraft', 'Discord ID', 'Pozíció', 'Státusz', 'Szóbeli', 'AI %', 'Beküldve', 'Elbírálta', 'Elbírálva']];
    for (const a of shown) rows.push([a.discord_name, a.mc_name || '', a.discord_id || '', POS[a.position] || a.position, STATUS[a.status], a.status === 'accepted' ? ORAL[a.oral_status || 'pending'] : '', effScore(a) ?? '', a.submitted_at || '', a.reviewed_by || '', a.reviewed_at || '']);
    const blob = new Blob(['\ufeff' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const el = document.createElement('a'); el.href = url; el.download = `jelentkezesek-${new Date().toISOString().slice(0, 10)}.csv`; el.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const resetPage = () => setLimit(50);
  const avg = counts.aiN ? Math.round(counts.ai / counts.aiN) : null;
  const others = detail ? (list || []).filter((x) => x.key !== detail.key && detail.discord_id && x.discord_id === detail.discord_id) : [];

  return (
    <>
      {confirmEl}
      <div className="adm-top">
        <div>
          <h1 className="adm-title">Jelentkezések</h1>
          <p className="adm-muted">Billentyűk: ↑ ↓ (vagy J / K) lépkedés a listában · döntés után automatikusan a következő jelentkezésre ugrik.</p>
        </div>
        <div className="adm-acts">
          <button className="adm-btn soft" disabled={!!bulk} onClick={reviewAll}>{bulk ? `Értékelés… ${bulk.done}/${bulk.total}` : 'Függők AI értékelése'}</button>
          <button className="adm-btn soft" disabled={!shown.length} onClick={exportCsv}>CSV export ({shown.length})</button>
          <button className="adm-btn soft" onClick={load}>Frissítés</button>
        </div>
      </div>

      <div className="adm-stats" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))' }}>
        <div><span>Függő</span><b style={{ color: 'var(--t-orange)' }}>{counts.submitted}</b>{counts.old > 0 && <small className="adm-muted">{counts.old} már 3+ napja vár</small>}</div>
        <div><span>Elfogadva</span><b style={{ color: 'var(--t-green)' }}>{counts.accepted}</b></div>
        <div><span>Elutasítva</span><b style={{ color: 'var(--t-red)' }}>{counts.rejected}</b></div>
        <div><span>Szóbelire vár</span><b style={{ color: 'var(--t-purple)' }}>{counts.oralPending}</b></div>
        <div><span>Átlagos AI %</span><b>{avg != null ? `${avg}%` : '–'}</b></div>
      </div>
      {err && <p className="adm-err">{err}</p>}
      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'}>{msg.text}</p>}

      <div className="adm-split">
        <section className="adm-card">
          <div className="adm-seg" style={{ width: '100%', display: 'flex' }} role="tablist">
            {[['submitted', 'Függő'], ['accepted', 'Elfogadva'], ['rejected', 'Elutasítva'], ['all', 'Mind']].map(([k, l]) => (
              <button key={k} role="tab" aria-selected={status === k} className={status === k ? 'on' : ''} style={{ flex: 1, padding: '10px 6px' }} onClick={() => { setStatus(k); resetPage(); }}>{l}{k !== 'all' ? ` (${counts[k] || 0})` : ''}</button>
            ))}
          </div>
          <div className="adm-filters" style={{ marginTop: 12 }}>
            <label className="adm-filter">
              <span className="adm-label">Pozíció</span>
              <select className="adm-input" value={position} onChange={(e) => { setPosition(e.target.value); resetPage(); }}>
                {[['all', 'Minden pozíció'], ['teszter', 'Teszter'], ['moderator', 'Moderátor'], ['regulator', 'Regulátor'], ['partner_manager', 'Partner Manager']].map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </label>
            <label className="adm-filter">
              <span className="adm-label">AI értékelés</span>
              <select className="adm-input" value={band} onChange={(e) => { setBand(e.target.value); resetPage(); }}>
                <option value="all">Mind</option><option value="strong">Erős (75%+)</option><option value="mid">Közepes (50–74%)</option><option value="weak">Gyenge (50% alatt)</option><option value="none">Nincs értékelve</option>
              </select>
            </label>
            {status !== 'submitted' && status !== 'rejected' && (
              <label className="adm-filter">
                <span className="adm-label">Szóbeli</span>
                <select className="adm-input" value={oralF} onChange={(e) => { setOralF(e.target.value); resetPage(); }}>
                  <option value="all">Mind</option><option value="pending">Függőben</option><option value="passed">Átment</option><option value="failed">Nem ment át</option>
                </select>
              </label>
            )}
            <label className="adm-filter">
              <span className="adm-label">Rendezés</span>
              <select className="adm-input" value={sort} onChange={(e) => setSort(e.target.value)}>{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            </label>
          </div>
          <input className="adm-input" style={{ marginTop: 14 }} value={q} onChange={(e) => { setQ(e.target.value); resetPage(); }} placeholder="Keresés név, Minecraft név, Discord ID vagy elbíráló alapján..." maxLength={32} />

          {pendingShown.length > 0 && (
            <div className="adm-bulkbar">
              <label className="adm-check"><input type="checkbox" checked={pendingShown.every((a) => checked.has(a.key))} onChange={(e) => setChecked(e.target.checked ? new Set([...checked, ...pendingShown.map((a) => a.key)]) : new Set([...checked].filter((k) => !pendingShown.some((a) => a.key === k))))} /> Függők kijelölése ({checked.size})</label>
              {checked.size > 0 && (
                <>
                  <input className="adm-input" value={bulkMsg} onChange={(e) => setBulkMsg(e.target.value)} maxLength={500} placeholder="Közös üzenet a jelentkezőknek (opcionális)" />
                  <div className="adm-acts">
                    <button className="adm-btn green" disabled={busy} onClick={() => bulkDecide('accepted')}>Kijelöltek elfogadása</button>
                    <button className="adm-btn danger" disabled={busy} onClick={() => bulkDecide('rejected')}>Kijelöltek elutasítása</button>
                  </div>
                </>
              )}
            </div>
          )}

          <div className="adm-results">
            {!list ? <p className="adm-empty">Betöltés...</p> : shown.slice(0, limit).map((a) => {
              const wd = a.status === 'submitted' ? waitDays(a) : null;
              return (
                <div key={a.key} className="adm-resRow">
                  {a.status === 'submitted' && <input type="checkbox" aria-label="Kijelölés" checked={checked.has(a.key)} onChange={() => toggle(a.key)} />}
                  <button className={'adm-res' + (a.key === selId ? ' sel' : '')} style={{ flex: 1 }} onClick={() => { setSelId(a.key); setMsg(null); }}>
                    <span className="m"><b>{(a.src === 'partner' ? a.mc_name || a.discord_name : a.discord_name || a.mc_name) || (a.discord_id ? `Discord ${a.discord_id}` : 'Ismeretlen')}</b><small>{POS[a.position]} · {fmt(a.submitted_at)}{wd != null && wd >= 1 ? <span style={{ color: wd >= 3 ? 'var(--t-red)' : undefined }}> · {wd} napja vár</span> : ''}</small></span>
                    <span className="adm-resTags">
                      {a.status === 'accepted' && <span className={'adm-pill oral-' + (a.oral_status || 'pending')} title="Szóbeli">Szóbeli: {ORAL[a.oral_status || 'pending']}</span>}
                      {a.ai_score != null && <span className="adm-aiBadge" style={{ '--c': BAND[bandOf(a.ai_score)][1] }} title="AI előértékelés (szóbeli előtt)">{a.ai_score}%</span>}
                      {a.ai_oral_score != null && <span className="adm-aiBadge" style={{ '--c': BAND[bandOf(a.ai_oral_score)][1] }} title="AI értékelés a szóbeli után">→ {a.ai_oral_score}%</span>}
                      <span className={'adm-pill st-' + a.status}>{STATUS[a.status]}</span>
                    </span>
                  </button>
                </div>
              );
            })}
            {list && shown.length === 0 && <p className="adm-empty">Nincs ilyen jelentkezés.</p>}
            {shown.length > limit && <button className="adm-btn soft" onClick={() => setLimit(limit + 50)}>Továbbiak ({shown.length - limit})</button>}
          </div>
        </section>

        <div>
          {detail ? <Detail key={detail.key + detail.status + (detail.oral_status || '')} a={detail} decide={decide} oral={oral} remove={remove} canDelete={canDelete} onScored={onScored} onOral={onOral}
            others={others} onOpen={(k) => { setSelId(k); setMsg(null); }} nav={{ pos: idx, total: shown.length, prev: () => go(-1), next: () => go(1) }} isMe={Boolean(me && detail.discord_id && String(detail.discord_id) === String(me))} />
            : <div className="adm-placeholder"><p>Válassz ki egy jelentkezést a listából.</p></div>}
        </div>
      </div>
    </>
  );
}

function AiPanel({ a, onScored, onOral }) {
  const [rev, setRev] = useState(a.ai_review ? { score: a.ai_score, review: a.ai_review, at: a.ai_at } : null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const tried = useRef(false);

  const run = useCallback(async (force) => {
    setBusy(true); setErr('');
    const r = await post({ id: a.id, src: a.src, action: 'review', force: !!force });
    setBusy(false);
    if (r.ok) { setRev({ score: r.score, review: r.review, at: r.at }); onScored(a.key, r.score); } else setErr(r.error || 'Hiba.');
  }, [a.id, a.src, a.key, onScored]);

  useEffect(() => { if (!rev && a.status === 'submitted' && !tried.current) { tried.current = true; run(false); } }, [rev, a.status, run]);

  const R = rev?.review;
  const pts = R ? (R.max_points ? { got: R.points, max: R.max_points } : pointsOf(a.position, a.answers, R.items)) : null;
  const [bandLabel, color] = R ? BAND[R.band || bandOf(rev.score)] : [];
  return (
    <div className="adm-ai">
      <div className="adm-aiHead">
        <h3 className="adm-sect" style={{ margin: 0 }}>AI előértékelés <small>segédeszköz, a döntés a staffé</small></h3>
        <button className="adm-btn soft" disabled={busy} onClick={() => run(true)}>{busy ? 'Értékelés…' : rev ? 'Újraértékelés' : 'Értékelés kérése'}</button>
      </div>
      {err && <p className="adm-err">{err}</p>}
      {busy && !rev && <p className="adm-muted">Az AI értékeli a jelentkezést, ez néhány másodperc…</p>}
      {R && (
        <>
          <div className="adm-aiScore" style={{ '--c': color }}>
            <b>{rev.score}%</b>{pts && <em className="adm-aiPts">{pts.got} / {pts.max} pont</em>}<span>{bandLabel}</span>
            <div className="adm-aiBar"><i style={{ width: `${rev.score}%` }} /></div>
          </div>
          <p className="adm-aiSum">{R.summary}</p>
          <div className="adm-aiCols">
            {R.strengths?.length > 0 && <div><h4>Erősségek</h4><ul>{R.strengths.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
            {R.concerns?.length > 0 && <div><h4>Aggályok</h4><ul>{R.concerns.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
          </div>
          {R.red_flags?.length > 0 && <div className="adm-aiFlags">{R.red_flags.map((x, i) => <span key={i}>⚠ {x}</span>)}</div>}
          <p className="adm-muted" style={{ fontSize: 12 }}>Értékelve: {fmt(rev.at)}{R.model ? ` · ${R.model}` : ''} · a % a kérdések súlyozott pontjaiból számolódik (kérdésenként 0–10 pont, a helyzetfeladatok és az elérhetőség 2× súlyúak); a név, kor és hasonló adatkérdésekre nincs pont.</p>
          <OralAi a={a} base={rev} onOral={onOral} />
        </>
      )}
    </div>
  );
}

function OralAi({ a, base, onOral }) {
  const [text, setText] = useState(a.oral_text || '');
  const [res, setRes] = useState(a.ai_oral_review ? { score: a.ai_oral_score, review: a.ai_oral_review, at: a.ai_oral_at } : null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const R = res?.review;
  const run = async () => {
    setBusy(true); setErr('');
    const r = await post({ id: a.id, src: a.src, action: 'review_oral', text });
    setBusy(false);
    if (r.ok) { setRes({ score: r.score, review: r.review, at: r.at }); onOral(a.key, r.score); } else setErr(r.error || 'Hiba.');
  };
  const basePts = base.review?.max_points ? { got: base.review.points, max: base.review.max_points } : pointsOf(a.position, a.answers, base.review?.items);
  const tile = (label, pct, pts) => (
    <div className="adm-aiScore" style={{ '--c': BAND[bandOf(pct)][1], flex: 1, minWidth: 150 }}>
      <small style={{ display: 'block', opacity: 0.8 }}>{label}</small>
      <b>{pct}%</b>{pts && <em className="adm-aiPts">{pts.got} / {pts.max} pont</em>}<span>{BAND[bandOf(pct)][0]}</span>
      <div className="adm-aiBar"><i style={{ width: `${pct}%` }} /></div>
    </div>
  );
  return (
    <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--line, rgba(255,255,255,.1))' }}>
      <h3 className="adm-sect" style={{ margin: '0 0 8px' }}>Szóbeli utáni újraértékelés <small>írd le, hogyan ment a szóbeli</small></h3>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
        {tile('Szóbeli előtt (írásbeli)', base.score, basePts)}
        {res ? tile('Szóbeli után', res.score) : <div className="adm-muted" style={{ flex: 1, minWidth: 150, alignSelf: 'center' }}>A szóbeli után itt jelenik meg a javított %.</div>}
      </div>
      <textarea className="adm-input" rows={4} maxLength={3000} value={text} onChange={(e) => setText(e.target.value)}
        placeholder="Pl.: magabiztosan válaszolt, a helyzetfeladatnál higgadtan döntött, de a szabályzatot nem ismerte pontosan..." />
      <div className="adm-acts" style={{ marginTop: 8 }}>
        <button className="adm-btn soft" disabled={busy || text.trim().length < 10} onClick={run}>{busy ? 'Értékelés…' : res ? 'Újraértékelés a jegyzettel' : 'Újraértékelés a szóbeli alapján'}</button>
      </div>
      {err && <p className="adm-err">{err}</p>}
      {R && (
        <>
          <p className="adm-aiSum" style={{ marginTop: 10 }}>Szóbeli pontszám: <b>{R.oral_score}/10</b>{R.reason ? ` · ${R.reason}` : ''}</p>
          <p className="adm-aiSum">{R.summary}</p>
          <div className="adm-aiCols">
            {R.strengths?.length > 0 && <div><h4>Erősségek</h4><ul>{R.strengths.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
            {R.concerns?.length > 0 && <div><h4>Aggályok</h4><ul>{R.concerns.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
          </div>
          {R.red_flags?.length > 0 && <div className="adm-aiFlags">{R.red_flags.map((x, i) => <span key={i}>⚠ {x}</span>)}</div>}
          <p className="adm-muted" style={{ fontSize: 12 }}>Értékelve: {fmt(res.at)}{R.model ? ` · ${R.model}` : ''} · végső % = írásbeli {Math.round((1 - (R.weight ?? 0.4)) * 100)}% + szóbeli {Math.round((R.weight ?? 0.4) * 100)}%.</p>
        </>
      )}
    </div>
  );
}

function OralBox({ a, oral }) {
  const [busy, setBusy] = useState(false);
  const st = a.oral_status || 'pending';
  const go = async (result) => { setBusy(true); await oral(a, result, ''); setBusy(false); };
  return (
    <div className="adm-ai">
      <div className="adm-aiHead">
        <h3 className="adm-sect" style={{ margin: 0 }}>Szóbeli meghallgatás <small>{a.src === 'partner' ? 'a jelentkezés elfogadva' : 'a jelentkező ticketet nyit a Discordon'}</small></h3>
        <span className={'adm-pill oral-' + st}>{ORAL[st]}</span>
      </div>
      {st !== 'pending' && a.oral_by && <p className="adm-muted">Döntött: <b>{a.oral_by}</b> ({fmt(a.oral_at)})</p>}
      {st === 'passed' && (a.panel_account
        ? <p className="adm-ok">Panel fiók: <b>{a.panel_account}</b>. {a.panel_note || ''}</p>
        : <p className="adm-err">Panel fiók nem jött létre. {a.panel_note || ''}</p>)}
      {st === 'pending' && <p className="adm-muted">Ha a szóbelin átment és elfogadod, automatikusan panel fiók jön létre neki (felhasználónév: a Minecraft neve). A belépési adatait a Discordon a <b>/panel</b> paranccsal kapja meg, első alkalommal új jelszó nélkül.</p>}
      <div className="adm-acts">
        <button className="adm-btn green" disabled={busy || st === 'passed'} onClick={() => go('passed')}>Szóbeli elfogadása</button>
        <button className="adm-btn danger" disabled={busy || st === 'failed'} onClick={() => go('failed')}>Nem ment át</button>
        {st !== 'pending' && <button className="adm-btn soft" disabled={busy} onClick={() => go('pending')}>Vissza függőbe</button>}
      </div>
    </div>
  );
}

function Detail({ a, decide, oral, remove, canDelete, onScored, onOral, others = [], onOpen, nav, isMe }) {
  const partner = a.src === 'partner';
  const [message, setMessage] = useState(a.decision_message || '');
  const [note, setNote] = useState(a.note || '');
  const [copied, setCopied] = useState(false);
  const copyAll = async () => {
    try { await navigator.clipboard.writeText(a.answers.map((x, i) => `${i + 1}. ${x.q}\n${x.a}`).join('\n\n')); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
  };
  const scores = new Map((a.ai_review?.items || []).map((x) => [x.n, x]));
  const decided = a.status !== 'submitted';
  const flagSum = countFlags(a.answers);
  return (
    <section className="adm-card">
      {nav && nav.total > 1 && (
        <div className="adm-acts" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <button className="adm-btn soft" onClick={nav.prev} disabled={nav.pos <= 0}>← Előző</button>
          <span className="adm-muted">{nav.pos >= 0 ? `${nav.pos + 1} / ${nav.total}` : `${nav.total} a listában`}</span>
          <button className="adm-btn soft" onClick={nav.next} disabled={nav.pos >= nav.total - 1}>Következő →</button>
        </div>
      )}
      <div className="adm-pHead" style={{ alignItems: 'flex-start' }}>
        <div>
          <h2 className="adm-pName">{partner ? a.mc_name : a.discord_name}</h2>
          <p className="adm-pId">{partner ? `Minecraft: ${a.mc_name} · Discord: ${a.discord_name}` : `Discord ID: ${a.discord_id}`}</p>
          <div className="adm-pills" style={{ marginTop: 10 }}>
            <span className="adm-pill type-help">{POS[a.position]}</span>
            <span className={'adm-pill st-' + a.status}>{STATUS[a.status]}</span>
          </div>
          <p className="adm-muted" style={{ marginTop: 10 }}>Beküldve: {fmt(a.submitted_at)}{took(a) ? ` · kitöltési idő: ${took(a)}` : ''}{decided && a.reviewed_by ? ` · elbírálta: ${a.reviewed_by} (${fmt(a.reviewed_at)})` : ''}</p>
        </div>
      </div>

      {decided && (
        <p className="adm-muted" style={{ marginTop: 12 }}>
          {partner ? 'Döntés: ' : 'A jelentkező ezt látja: '}{a.status === 'accepted' ? 'elfogadta' : 'elutasította'} <b>{a.reviewed_by || '?'}</b>{a.decision_message ? <> · üzenet: „{a.decision_message}”</> : ' · üzenet nélkül'}.
        </p>
      )}

      {others.length > 0 && (
        <div className="adm-ai">
          <h3 className="adm-sect" style={{ margin: 0 }}>Korábbi / további jelentkezések ugyanettől a személytől <small>{others.length}</small></h3>
          <div className="adm-chips" style={{ marginTop: 8 }}>
            {others.map((o) => <button key={o.key} className="adm-chip" onClick={() => onOpen?.(o.key)}>{POS[o.position]} · {STATUS[o.status]} · {fmt(o.submitted_at)}</button>)}
          </div>
        </div>
      )}
      {isMe && <p className="adm-err">Ez a saját jelentkezésed: elbírálni nem tudod, kérj meg egy másik admint vagy managert.</p>}

      {a.status === 'accepted' && <OralBox a={a} oral={oral} />}

      <AiPanel a={a} onScored={onScored} onOral={onOral} />

      <div className="adm-acts" style={{ justifyContent: 'space-between', marginTop: 14 }}>
        <span className="adm-muted">{a.answers.length} válasz · összesen {a.answers.reduce((n, x) => n + String(x.a || '').length, 0)} karakter{flagSum.short ? ` · ${flagSum.short} rövid kifejtős válasz` : ''}{flagSum.empty ? ` · ${flagSum.empty} üres` : ''}</span>
        <button className="adm-btn soft" onClick={copyAll}>{copied ? 'Másolva ✓' : 'Válaszok másolása'}</button>
      </div>
      <div className="adm-qa">
        {a.answers.map((x, i) => {
          const sc = scores.get(i + 1);
          const flag = answerFlag(x.q, x.a);
          return (
            <div key={i} className="adm-qaItem">
              <div className="adm-qaQ">{i + 1}. {x.q}{sc && <span className="adm-qaScore" style={{ '--c': BAND[bandOf(sc.score * 10)][1] }} title={sc.reason}>{sc.score}/10</span>}</div>
              <div className="adm-qaA">{x.a}{flag && <span className={'adm-pill ' + (flag === 'empty' ? 'st-rejected' : 'adm-pillWarn')} style={{ marginLeft: 8 }} title={flag === 'short' ? 'Kifejtős kérdésre feltűnően rövid a válasz' : undefined}>{FLAG_LABEL[flag]}</span>}{!shortIsFine(x.q) && <small className="adm-muted" style={{ display: 'block' }}>{String(x.a || '').length} karakter</small>}</div>
              {sc?.reason && <div className="adm-qaWhy">AI: {sc.reason}</div>}
            </div>
          );
        })}
      </div>

      <label className="adm-label">Belső megjegyzés (csak a staff látja, a jelentkező nem)</label>
      <textarea className="adm-input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} placeholder="pl. szóbelin kérdezz rá a szabályzatra, korábbi tapasztalat..." />
      {!partner && <>
        <div className="adm-chips" style={{ margin: '8px 0' }}>
          {[...TEMPLATES.accepted.map((t) => ['✓', t]), ...TEMPLATES.rejected.map((t) => ['✗', t])].map(([ic, t], i) => <button key={i} type="button" className="adm-chip" title={t} onClick={() => setMessage(t)}>{ic} {t.slice(0, 34)}…</button>)}
        </div>
        <label className="adm-label">Üzenet a jelentkezőnek (opcionális, a döntéssel együtt privátban megkapja, az elbíráló nevével)</label>
        <textarea className="adm-input" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={500} placeholder="pl. miért ez a döntés, mi a következő lépés..." />
      </>}
      <div className="adm-acts">
        <button className="adm-btn green" disabled={isMe || a.status === 'accepted'} onClick={() => decide(a, 'accepted', note, message)}>Elfogadás</button>
        <button className="adm-btn danger" disabled={isMe || a.status === 'rejected'} onClick={() => decide(a, 'rejected', note, message)}>Elutasítás</button>
        {decided && <button className="adm-btn soft" onClick={() => decide(a, 'submitted', '', '')}>Vissza függőbe</button>}
        {canDelete && <button className="adm-btn soft" onClick={() => remove(a)}>Törlés</button>}
      </div>
    </section>
  );
}
