'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { headUrl } from '../../../lib/head';
import { GAMEMODES } from '../../../lib/tiers';
import { REASONS, STATUSES } from '../../../lib/strikes';
import { peek, stash } from '../dataCache';

const call = (method, body, qs = '') => fetch('/api/admin/strikes' + qs, { method, headers: { 'Content-Type': 'application/json' }, cache: 'no-store', ...(body ? { body: JSON.stringify(body) } : {}) })
  .then(async (r) => ({ ok: r.ok, status: r.status, ...(await r.json().catch(() => ({}))) }));
const fmt = (iso) => (iso ? new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'medium', timeStyle: 'short' }) : '–');
const day = (iso) => (iso ? new Date(iso).toLocaleDateString('hu-HU', { timeZone: 'Europe/Budapest' }) : '–');
const NOTICE = { added: 'Strike kapva', expired: 'Strike lejárt', defense: 'Sikeres védés (strike levéve)', removed: 'Strike visszavonva', demote: 'Demote' };
const TITLES = { no_reply: 'Nem válaszolt a ticketben', lost_lower: 'Alacsonyabb tierű ellen kikapott', manual: 'Kézi strike' };
const GENERIC = new Set(['Vereség alacsonyabb tierből induló kihívó ellen']);
const DM = { sent: 'Elküldve', closed: 'DM zárva', error: 'Hiba', skipped: 'Kihagyva' };

export default function StrikeManager({ canEdit }) {
  const [data, setData] = useState(() => peek('/api/admin/strikes?mode=&status=active&q='));
  const [mode, setMode] = useState('');
  const [status, setStatus] = useState('active');
  const [q, setQ] = useState('');
  const [add, setAdd] = useState({ who: '', gamemode: GAMEMODES[0].label, note: '' });
  const [rm, setRm] = useState(null); // { id, note }
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await call('GET', null, `?mode=${encodeURIComponent(mode)}&status=${status}&q=${encodeURIComponent(q.trim())}`);
    if (r.status === 401) return window.location.reload();
    if (!r.ok && !r.defs) return setMsg({ ok: false, text: r.error || 'Hiba a betöltésnél.' });
    stash(`/api/admin/strikes?mode=${encodeURIComponent(mode)}&status=${status}&q=${encodeURIComponent(q.trim())}`, r);
    setData(r);
  }, [mode, status, q]);
  useEffect(() => { const t = setTimeout(load, q ? 350 : 0); return () => clearTimeout(t); }, [load, q]);

  const act = async (body, ok) => {
    setBusy(true); setMsg(null);
    const r = await call('POST', body);
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: typeof ok === 'function' ? ok(r) : ok } : { ok: false, text: r.error || 'Hiba.' });
    if (r.ok) load();
    return r.ok;
  };
  const thr = data?.config?.threshold || 3;
  const [addOpen, setAddOpen] = useState(false);
  const groups = useMemo(() => {
    const m = new Map();
    for (const s of data?.strikes || []) {
      const k = `${s.discord_id}|${s.gamemode}`;
      if (!m.has(k)) m.set(k, { key: k, discord_id: s.discord_id, gamemode: s.gamemode, mc_name: s.mc_name, mc_uuid: s.mc_uuid, active: s.active, items: [] });
      m.get(k).items.push(s);
    }
    return [...m.values()].sort((a, b) => b.active - a.active || (a.mc_name || '').localeCompare(b.mc_name || ''));
  }, [data]);

  return (
    <>
      <div className="adm-top">
        <div>
          <h1 className="adm-title">Strike</h1>
          <p className="adm-lead">LT3-tól (LT3, HT3, LT2, HT2, LT1) játékmódonként. A kipörgetett védőt a bot 24 óránként pingeli; a 3. alkalommal újrapörgeti és strike jár. Strike jár akkor is, ha alacsonyabb tierből induló kihívó ellen kikap. Minden strike lejár, a sikeres védés levesz egyet, a határérték elérésekor a bot demote-ol, a játékos pedig DM-et kap. {canEdit ? 'Co-ownerként és managerként szerkesztheted (kézi strike, visszavonás). A szabályok (határérték, lejárat) a Kezelőfelületen állíthatók.' : 'Szerkeszteni co-ownertől lehet.'}</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>{canEdit && <button className="adm-btn" onClick={() => setAddOpen((v) => !v)}>+ Strike adása</button>}<button className="adm-btn soft" onClick={load}>Frissítés</button></div>
      </div>
      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'}>{msg.text}</p>}
      {data?.missing && <p className="adm-err">{data.error}</p>}

      {canEdit && addOpen && (
        <section className="adm-card sk-add">
          <h2 className="adm-h">Strike adása kézzel</h2>
          <div className="adm-prow" style={{ justifyContent: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
            <input className="adm-input sm" style={{ width: 210 }} value={add.who} onChange={(e) => setAdd({ ...add, who: e.target.value })} placeholder="Minecraft név vagy Discord ID" maxLength={40} />
            <select className="adm-input sm" value={add.gamemode} onChange={(e) => setAdd({ ...add, gamemode: e.target.value })} aria-label="Játékmód">
              {GAMEMODES.map((g) => <option key={g.slug} value={g.label}>{g.label}</option>)}
            </select>
            <input className="adm-input sm" style={{ width: 280 }} value={add.note} onChange={(e) => setAdd({ ...add, note: e.target.value })} placeholder="Indok (kötelező)" maxLength={300} />
            <button className="adm-btn" disabled={busy || !add.who.trim()} onClick={async () => { if (await act({ action: 'addStrike', discord_id: add.who.trim(), gamemode: add.gamemode, note: add.note }, (r) => (r.demote ? 'Strike rögzítve, elérte a határt: a bot demote-olja.' : `Strike rögzítve (aktív: ${r.active}).`))) { setAdd({ ...add, who: '', note: '' }); setAddOpen(false); } }}>Strike adása</button>
            <button className="adm-btn soft" onClick={() => setAddOpen(false)}>Mégse</button>
          </div>
        </section>
      )}

      <section className="adm-card">
        <h2 className="adm-h">Strike-ok</h2>
        <div className="adm-prow" style={{ justifyContent: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
          <input className="adm-input sm" style={{ width: 240 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Minecraft név vagy Discord ID..." maxLength={40} />
          <select className="adm-input sm" value={mode} onChange={(e) => setMode(e.target.value)} aria-label="Játékmód">
            <option value="">Minden játékmód</option>
            {GAMEMODES.map((g) => <option key={g.slug} value={g.slug}>{g.label}</option>)}
          </select>
          <select className="adm-input sm" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Állapot">
            <option value="active">Csak aktív</option>
            <option value="all">Minden (lejárt, levett, elhasznált is)</option>
          </select>
        </div>
        {!data ? <p className="adm-empty">Betöltés...</p> : groups.length === 0 ? <p className="adm-empty">Nincs strike ezzel a szűrővel.</p> : (
          <div className="sk-grid">
            {groups.map((g) => (
              <article key={g.key} className={'sk-card' + (g.active >= thr - 1 && g.active > 0 ? ' hot' : '') + (g.active === 0 ? ' dim' : '')}>
                <header className="sk-head">
                  <img src={headUrl(g.mc_uuid || 'MHF_Steve', 64)} alt="" width={40} height={40} />
                  <div className="sk-who"><b>{g.mc_name || 'Nincs összekötve'}</b><small>{g.gamemode}</small></div>
                  <div className="sk-count"><b>{g.active}</b><span>/{thr}</span></div>
                </header>
                {canEdit && <div className="sk-meta"><small>{g.discord_id}</small><button className="sk-link" onClick={() => { setAdd({ who: g.mc_name || g.discord_id, gamemode: g.gamemode, note: '' }); setAddOpen(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>+ Strike</button></div>}
                {g.items.map((s) => {
                  const open = rm?.id === s.id;
                  const desc = s.note && !GENERIC.has(s.note) ? s.note : (REASONS[s.reason] || s.reason);
                  return (
                    <div key={s.id} className={'sk-item' + (s.status !== 'active' ? ' off' : '')}>
                      <div className="sk-itop">
                        <h3>{TITLES[s.reason] || REASONS[s.reason] || s.reason}</h3>
                        {s.status !== 'active' && <span className="adm-pill idle">{STATUSES[s.status] || s.status}</span>}
                      </div>
                      <p>{desc}{s.ended_reason === 'defense' ? ' (védéssel levéve)' : ''}</p>
                      <div className="sk-date">{day(s.created_at)} · lejár: {day(s.expires_at)}{s.tier ? ` · ${s.tier}` : ''}</div>
                      {canEdit && s.status === 'active' && (open ? (
                        <div className="sk-rm">
                          <input className="adm-input sm" value={rm.note} onChange={(e) => setRm({ ...rm, note: e.target.value })} placeholder="Indok (kötelező)" maxLength={300} />
                          <button className="adm-btn danger" style={{ padding: '6px 12px', fontSize: 12 }} disabled={busy} onClick={async () => { if (await act({ action: 'removeStrike', id: s.id, note: rm.note }, 'Strike visszavonva.')) setRm(null); }}>Visszavon</button>
                          <button className="adm-btn soft" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => setRm(null)}>Mégse</button>
                        </div>
                      ) : <button className="sk-link red" onClick={() => setRm({ id: s.id, note: '' })}>Visszavonás</button>)}
                    </div>
                  );
                })}
              </article>
            ))}
          </div>
        )}
      </section>

      {canEdit && <section className="adm-card">
        <h2 className="adm-h">Értesítések (DM) és demote-ok</h2>
        {!data ? <p className="adm-empty">Betöltés...</p> : data.notices.length === 0 ? <p className="adm-empty">Még nincs Strike esemény.</p> : (
          <div className="adm-scroll">
            <table className="adm-table">
              <thead><tr><th>Idő</th><th>Játékos</th><th>Játékmód</th><th>Esemény</th><th>Aktív</th><th>DM</th></tr></thead>
              <tbody>
                {data.notices.map((n) => (
                  <tr key={n.id}>
                    <td className="adm-muted">{fmt(n.created_at)}</td>
                    <td>{n.mc_name || n.discord_id}</td>
                    <td>{n.gamemode}</td>
                    <td><span className={'adm-pill ' + (n.kind === 'demote' ? 'idle' : '')}>{NOTICE[n.kind] || n.kind}</span></td>
                    <td>{n.payload?.active != null ? `${n.payload.active}/${n.payload.threshold ?? thr}` : '–'}</td>
                    <td className="adm-muted">{n.sent_at ? (DM[n.dm_status] || n.dm_status || 'Elküldve') : 'Várakozik'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>}
    </>
  );
}
