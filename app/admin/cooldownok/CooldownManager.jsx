'use client';
import { useCallback, useEffect, useState } from 'react';
import { headUrl } from '../../../lib/head';
import { GAMEMODES } from '../../../lib/tiers';
import { useConfirm } from '../Confirm';
import { peek, stash } from '../dataCache';

const call = (method, body, qs = '') => fetch('/api/admin/cooldowns' + qs, { method, headers: { 'Content-Type': 'application/json' }, cache: 'no-store', ...(body ? { body: JSON.stringify(body) } : {}) })
  .then(async (r) => ({ ok: r.ok, status: r.status, ...(await r.json().catch(() => ({}))) }));
const fmt = (iso) => new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'medium', timeStyle: 'short' });
const left = (iso) => {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return 'lejárt';
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  return d ? `${d} nap ${h} óra` : `${h} óra`;
};

export default function CooldownManager() {
  const [confirm, confirmEl] = useConfirm();
  const [list, setList] = useState(() => peek('/api/admin/cooldowns')?.cooldowns || null);
  const [q, setQ] = useState('');
  const [mode, setMode] = useState('');
  const [add, setAdd] = useState({ who: '', gamemode: 'all', days: '14' });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await call('GET');
    if (r.status === 401) return window.location.reload();
    if (!r.ok) return setMsg({ ok: false, text: r.error || 'Hiba a betöltésnél.' });
    stash('/api/admin/cooldowns', r);
    setList(r.cooldowns || []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const act = async (body, okText) => {
    setBusy(true); setMsg(null);
    const r = await call('POST', body);
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: okText } : { ok: false, text: r.error || 'Hiba.' });
    if (r.ok) load();
    return r.ok;
  };

  const reset = async (c) => {
    if (!(await confirm({ title: 'Cooldown törlése', message: `${c.mc_name || c.discord_id} (${c.gamemode}) cooldownja törlődik. Folytatod?`, confirmLabel: 'Törlés', danger: true }))) return;
    await act({ action: 'reset', discord_id: c.discord_id, gamemode: c.gamemode }, 'Cooldown törölve.');
  };

  const s = q.trim().toLowerCase();
  const shown = (list || []).filter((c) => (!mode || c.gamemode === mode) && (!s || (c.mc_name || '').toLowerCase().includes(s) || c.discord_id.includes(s)));

  return (
    <>
      {confirmEl}
      <div className="adm-top">
        <div>
          <h1 className="adm-title">Cooldownok</h1>
          <p className="adm-lead">Aktív cooldownok játékmódonként. Beállíthatsz újat napok megadásával, vagy törölheted a meglévőt. Egy játékosnál a Játékosok oldalon is látod.</p>
        </div>
        <button className="adm-btn soft" onClick={load}>Frissítés</button>
      </div>
      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'}>{msg.text}</p>}

      <section className="adm-card">
        <h2 className="adm-h">Cooldown beállítása</h2>
        <div className="adm-prow" style={{ justifyContent: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
          <input className="adm-input sm" style={{ width: 230 }} value={add.who} onChange={(e) => setAdd({ ...add, who: e.target.value })} placeholder="Discord ID" maxLength={40} />
          <select className="adm-input sm" value={add.gamemode} onChange={(e) => setAdd({ ...add, gamemode: e.target.value })} aria-label="Játékmód">
            <option value="all">Minden játékmód</option>
            {GAMEMODES.map((g) => <option key={g.slug} value={g.slug}>{g.label}</option>)}
          </select>
          <input className="adm-input sm" style={{ width: 90 }} type="number" min="1" max="365" value={add.days} onChange={(e) => setAdd({ ...add, days: e.target.value })} aria-label="Napok" />
          <span className="adm-muted">nap</span>
          <button className="adm-btn" disabled={busy || !add.who.trim() || !(Number(add.days) > 0)} onClick={async () => { if (await act({ action: 'set', discord_id: add.who.trim(), gamemode: add.gamemode, days: Number(add.days) }, 'Cooldown beállítva.')) setAdd({ ...add, who: '' }); }}>Beállítás</button>
          <button className="adm-btn soft" disabled={busy || !add.who.trim()} onClick={async () => { if (!(await confirm({ title: 'Cooldown törlése', message: 'A megadott Discord ID cooldownja törlődik a kiválasztott játékmódban. Folytatod?', confirmLabel: 'Törlés', danger: true }))) return; if (await act({ action: 'reset', discord_id: add.who.trim(), gamemode: add.gamemode }, 'Cooldown törölve.')) setAdd({ ...add, who: '' }); }}>Reset</button>
        </div>
      </section>

      <section className="adm-card">
        <h2 className="adm-h">Aktív cooldownok</h2>
        <div className="adm-prow" style={{ justifyContent: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
          <input className="adm-input sm" style={{ width: 240 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Minecraft név vagy Discord ID..." maxLength={40} />
          <select className="adm-input sm" value={mode} onChange={(e) => setMode(e.target.value)} aria-label="Játékmód">
            <option value="">Minden játékmód</option>
            {GAMEMODES.map((g) => <option key={g.slug} value={g.label}>{g.label}</option>)}
          </select>
        </div>
        {!list ? <p className="adm-empty">Betöltés...</p> : shown.length === 0 ? <p className="adm-empty">Nincs aktív cooldown.</p> : (
          <div className="adm-scroll" style={{ marginTop: 12 }}>
            <table className="adm-table">
              <thead><tr><th>Játékos</th><th>Játékmód</th><th>Lejár</th><th>Hátra</th><th /></tr></thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={`${c.discord_id}:${c.gamemode}`}>
                    <td><div className="adm-who"><img src={headUrl(c.mc_uuid || 'MHF_Steve', 64)} alt="" width={34} height={34} /><div>{c.mc_name || 'Nincs összekötve'}<small>{c.discord_id}</small></div></div></td>
                    <td>{c.gamemode}</td>
                    <td className="adm-muted">{fmt(c.available_at)}</td>
                    <td>{left(c.available_at)}</td>
                    <td style={{ textAlign: 'right' }}><button className="adm-btn soft" style={{ padding: '5px 12px', fontSize: 12 }} disabled={busy} onClick={() => reset(c)}>Reset</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
