'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CURRENCY } from '../../../lib/quests';

const day = (iso) => new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'medium', timeStyle: 'short' });
const STATES = [['pending', 'Függő'], ['done', 'Átadva'], ['all', 'Mind']];
const PAGE = 30;

export default function QuestPurchases() {
  const router = useRouter();
  const [rows, setRows] = useState(null);
  const [trackable, setTrackable] = useState(true);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [state, setState] = useState('pending');
  const [item, setItem] = useState('all');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [notes, setNotes] = useState({});
  const [busy, setBusy] = useState(0);
  const [copied, setCopied] = useState('');

  const call = async (body) => {
    const r = await fetch('/api/admin/quests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) window.location.reload();
    return { ok: r.ok, j };
  };
  const load = async () => {
    const r = await call({ action: 'purchases' });
    if (r.ok) { setRows(r.j.purchases); setTrackable(r.j.trackable !== false); setErr(''); } else setErr(r.j.error || 'Nem sikerült betölteni a vásárlásokat.');
  };
  useEffect(() => { load(); }, []);

  const fulfill = async (p, done) => {
    setBusy(p.id); setOk(''); setErr('');
    const r = await call({ action: 'fulfill', purchase_id: p.id, done, note: notes[p.id] || '' });
    setBusy(0);
    if (!r.ok) return setErr(r.j.error || 'A mentés nem sikerült.');
    setOk(done ? `${p.name || p.discord_id} jutalma átadva.` : 'Visszaállítva függőre.');
    setRows((list) => list.map((x) => (x.id === p.id ? { ...x, fulfilled_at: done ? new Date().toISOString() : null, fulfilled_by: done ? 'te' : null, note: done ? notes[p.id] || '' : '' } : x)));
    router.refresh();
  };
  const copy = async (id) => { try { await navigator.clipboard.writeText(id); setCopied(id); setTimeout(() => setCopied(''), 1500); } catch { /* nincs vágólap */ } };

  const stats = useMemo(() => {
    const list = rows || [];
    const pend = list.filter((x) => !x.fulfilled_at);
    const byItem = {};
    for (const x of pend) byItem[x.itemName] = (byItem[x.itemName] || 0) + 1;
    return { total: list.length, pending: pend.length, done: list.length - pend.length, spent: list.reduce((a, x) => a + x.price, 0), byItem };
  }, [rows]);
  const itemOptions = useMemo(() => [...new Map((rows || []).map((x) => [x.item, x.itemName])).entries()], [rows]);
  const list = useMemo(() => (rows || []).filter((x) => (state === 'all' || (state === 'pending' ? !x.fulfilled_at : Boolean(x.fulfilled_at)))
    && (item === 'all' || x.item === item)
    && (!q.trim() || `${x.name || ''} ${x.discord_id} ${x.itemName}`.toLowerCase().includes(q.trim().toLowerCase()))), [rows, state, item, q]);
  const shown = list.slice(0, limit);

  if (rows === null) return <section className="adm-card qs">{err ? <p className="adm-err">{err}</p> : <p className="adm-muted">Vásárlások betöltése...</p>}</section>;

  return (
    <>
      {err && <p className="adm-err">{err}</p>}
      {ok && <p className="adm-ok">{ok}</p>}
      {!trackable && <p className="adm-note">Az átadás jelöléséhez futtasd le egyszer az <code>sql/quest_purchases_fulfill.sql</code> fájlt a Supabase SQL Editorban. Addig a vásárlások láthatók, de nem jelölhetők.</p>}

      <section className="adm-card qs">
        <div className="qs-top">
          <div className="qs-tile"><small>ÁTADÁSRA VÁR</small><b style={{ color: stats.pending ? 'var(--t-orange)' : undefined }}>{stats.pending}</b><span>{Object.entries(stats.byItem).map(([n, c]) => `${c}× ${n}`).join(' · ') || 'nincs függő jutalom'}</span></div>
          <div className="qs-tile"><small>ÁTADVA</small><b>{stats.done}</b><span>összes vásárlás: {stats.total}</span></div>
          <div className="qs-tile"><small>ELKÖLTÖTT</small><b>{stats.spent}</b><span>{CURRENCY.name} {CURRENCY.sign}</span></div>
        </div>
        <div className="adm-filters">
          <div className="adm-seg">{STATES.map(([k, l]) => <button key={k} className={state === k ? 'on' : ''} onClick={() => { setState(k); setLimit(PAGE); }}>{l}</button>)}</div>
          <select className="adm-input sm" value={item} onChange={(e) => { setItem(e.target.value); setLimit(PAGE); }}>
            <option value="all">Minden termék</option>
            {itemOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
          <input className="adm-input sm" style={{ flex: '1 1 200px' }} value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} placeholder="Keresés névre vagy Discord ID-ra..." />
          <button className="adm-btn soft" onClick={load}>Frissítés</button>
        </div>
      </section>

      <section className="adm-card qs">
        {shown.length === 0 && <p className="adm-empty">{state === 'pending' ? 'Nincs átadásra váró jutalom. 🎉' : 'Nincs találat.'}</p>}
        {shown.map((p) => (
          <div key={p.id} className="qs-item qs-buy">
            <div className="qs-itop">
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="adm-pills">
                  <span className={'adm-pill ' + (p.fulfilled_at ? 'active' : 'banned')}>{p.fulfilled_at ? 'Átadva' : 'Függő'}</span>
                  <span className="adm-pill">{p.price} {CURRENCY.name}</span>
                </div>
                <h3>{p.itemName}</h3>
                <p><b>{p.name || 'Ismeretlen staff'}</b> · <button type="button" className="qs-copy" onClick={() => copy(p.discord_id)} title="Discord ID másolása">{copied === p.discord_id ? 'Másolva ✓' : p.discord_id}</button> · {day(p.created_at)}</p>
                {p.fulfilled_at && <p className="adm-muted">Átadta: {p.fulfilled_by || '–'} · {day(p.fulfilled_at)}{p.note ? ` · „${p.note}”` : ''}</p>}
              </div>
              {trackable && (
                <div className="adm-tkSide">
                  {p.fulfilled_at
                    ? <button className="adm-btn soft" disabled={busy === p.id} onClick={() => fulfill(p, false)}>Visszaállítás függőre</button>
                    : <>
                      <input className="adm-input sm" style={{ width: 200 }} maxLength={200} value={notes[p.id] || ''} onChange={(e) => setNotes((n) => ({ ...n, [p.id]: e.target.value }))} placeholder="Megjegyzés (nem kötelező)" />
                      <button className="adm-btn green" disabled={busy === p.id} onClick={() => fulfill(p, true)}>Jutalom átadva</button>
                    </>}
                </div>
              )}
            </div>
          </div>
        ))}
        {list.length > shown.length && <button className="adm-btn soft" style={{ alignSelf: 'center' }} onClick={() => setLimit(limit + PAGE)}>Továbbiak ({list.length - shown.length})</button>}
      </section>
    </>
  );
}
