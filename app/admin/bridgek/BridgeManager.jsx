'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { headUrl } from '../../../lib/head';
import { tierColor } from '../../../lib/tiers';
import { useConfirm } from '../Confirm';

const fmt = (iso) => (iso ? new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'medium', timeStyle: 'short' }) : '–');
const HEADERS = { 'Content-Type': 'application/json' };
const STATUS = { active: ['Aktív', 'active'], used: ['Felhasználva', 'closed'], revoked: ['Visszavonva', 'idle'] };

export default function BridgeManager({ rows, modes = [] }) {
  const router = useRouter();
  const [confirm, confirmEl] = useConfirm();
  const [mode, setMode] = useState('');
  const [status, setStatus] = useState('active');
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [add, setAdd] = useState({ player: '', gamemode: modes[0] || '', note: '' });

  const post = async (body, okText) => {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch('/api/admin/bridges', { method: 'POST', headers: HEADERS, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setMsg({ ok: false, text: j.error || 'Hiba.' }); return false; }
      setMsg({ ok: true, text: okText });
      router.refresh();
      return true;
    } catch { setMsg({ ok: false, text: 'Hálózati hiba.' }); return false; } finally { setBusy(false); }
  };

  const addBridge = async () => {
    if (await post({ action: 'add', ...add }, 'Bridge hozzáadva.')) setAdd((a) => ({ ...a, player: '', note: '' }));
  };
  const revoke = async (r) => {
    if (!(await confirm({ title: 'Bridge visszavonása', message: `${r.name} (${r.gamemode} ${r.tier}) bridge-e visszavonódik, a játékos nem használhatja fel. A művelet bekerül a Bridgek naplóba. Folytatod?`, confirmLabel: 'Visszavonás', danger: true }))) return;
    await post({ action: 'revoke', id: r.id }, 'Bridge visszavonva.');
  };

  const counts = useMemo(() => rows.reduce((c, r) => ({ ...c, [r.status]: (c[r.status] || 0) + 1 }), {}), [rows]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((r) => (!mode || r.gamemode === mode) && (!status || r.status === status)
      && (!s || r.name.toLowerCase().includes(s) || r.discord_id.includes(s) || String(r.challenger_name || '').toLowerCase().includes(s)));
  }, [rows, mode, status, q]);

  return (
    <>
      {confirmEl}
      <div>
        <h1 className="adm-title">Bridgek</h1>
        <p className="adm-lead">Bridge-et az kap, akit valaki más magas tesztjében az <b>azonos tierből</b> kipörgettek, és <b>tiergap nélkül</b> megveri a kihívót (LT3-nál elég a győzelem). A kihívó ilyenkor nem mehet tovább. A bridge-es játékos a saját magas ticketjében <b>kihagyja az azonos tierű lépést</b>. <b>Egyszeri</b>, játékmódonként egy lehet, és a <b>cooldownt ki kell várni</b>. A bridge-et a bot automatikusan kiadja, itt kézzel is hozzáadhatod vagy visszavonhatod.</p>
      </div>

      <section className="adm-card df-add">
        <h2 className="adm-h">Bridge hozzáadása</h2>
        <div className="lg-row">
          <input className="adm-input" style={{ flex: 1, minWidth: 220 }} value={add.player} onChange={(e) => setAdd((a) => ({ ...a, player: e.target.value }))} placeholder="Minecraft név vagy Discord ID" />
          <select className="adm-input" value={add.gamemode} onChange={(e) => setAdd((a) => ({ ...a, gamemode: e.target.value }))} aria-label="Játékmód">
            {modes.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          <input className="adm-input" style={{ flex: 1, minWidth: 200 }} value={add.note} maxLength={200} onChange={(e) => setAdd((a) => ({ ...a, note: e.target.value }))} placeholder="Megjegyzés (opcionális, pl. ellenfél, állás)" />
          <button type="button" className="adm-btn" disabled={busy || !add.player.trim()} onClick={addBridge}>Hozzáadás</button>
        </div>
        <p className="adm-muted">A játékosnak az adott játékmódban legalább LT3 tierrel kell rendelkeznie. A bridge arra a tierre szól, amelyen a játékos most áll.</p>
      </section>

      <section className="adm-card lg-filters">
        <div className="adm-chips">
          {[['active', 'Aktív'], ['used', 'Felhasználva'], ['revoked', 'Visszavonva'], ['', 'Mind']].map(([k, label]) => (
            <button key={k || 'all'} type="button" className={'adm-chip' + (status === k ? ' on' : '')} onClick={() => setStatus(k)}>{label}{k ? ` (${counts[k] || 0})` : ''}</button>
          ))}
        </div>
        <div className="adm-chips">
          <button type="button" className={'adm-chip' + (!mode ? ' on' : '')} onClick={() => setMode('')}>Minden játékmód</button>
          {modes.map((m) => <button key={m} type="button" className={'adm-chip' + (mode === m ? ' on' : '')} onClick={() => setMode(m)}>{m}</button>)}
        </div>
        <input className="adm-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Keresés játékosra vagy kihívóra (név vagy Discord ID)…" />
      </section>

      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'}>{msg.text}</p>}
      <p className="adm-muted">{shown.length} bridge a szűrőben.</p>

      {shown.length === 0 ? <p className="adm-empty">Nincs megjeleníthető bridge.</p> : (
        <section className="adm-card">
          <div className="adm-scroll">
            <table className="adm-table">
              <thead><tr><th>Játékos</th><th>Játékmód</th><th>Tier</th><th>Honnan</th><th>Állapot</th><th>Kiadva</th><th /></tr></thead>
              <tbody>
                {shown.map((r) => {
                  const [label, cls] = STATUS[r.status] || [r.status, ''];
                  return (
                    <tr key={r.id}>
                      <td><span className="df-who"><img src={headUrl(r.uuid || r.name, 32)} alt="" width={26} height={26} onError={(e) => (e.currentTarget.style.visibility = 'hidden')} /><b>{r.name}</b></span></td>
                      <td>{r.gamemode}</td>
                      <td>
                        <span className="adm-tier" style={{ '--c': tierColor(r.tier) }}>{r.tier}</span>
                        {r.stale && <div className="adm-muted" title="A játékos tierje megváltozott, ezért ez a bridge nem használható fel.">most: {r.currentTier || 'nincs'} ⚠</div>}
                      </td>
                      <td>
                        {r.source === 'manual' ? 'Kézi' : `${r.challenger_name || 'ismeretlen'} ellen${r.score ? ` (${r.score})` : ''}`}
                        {r.note ? <div className="adm-muted">{r.note}</div> : null}
                      </td>
                      <td><span className={'adm-pill ' + cls}>{label}</span>{r.status === 'used' && r.used_at ? <div className="adm-muted">{fmt(r.used_at)}</div> : null}{r.status === 'revoked' && r.ended_by ? <div className="adm-muted">{r.ended_by}</div> : null}</td>
                      <td>{fmt(r.created_at)}<div className="adm-muted">{r.created_by || ''}</div></td>
                      <td style={{ textAlign: 'right' }}>{r.status === 'active' && <button type="button" className="adm-btn soft" disabled={busy} onClick={() => revoke(r)}>Visszavonás</button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
