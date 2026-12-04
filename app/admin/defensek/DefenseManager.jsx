'use client';
import { Fragment, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { headUrl } from '../../../lib/head';
import { tierColor } from '../../../lib/tiers';
import { useConfirm } from '../Confirm';

const fmt = (iso) => new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'medium', timeStyle: 'short' });
const HEADERS = { 'Content-Type': 'application/json' };

export default function DefenseManager({ rows, expired = 0, canManage = false, modes = [] }) {
  const router = useRouter();
  const [confirm, confirmEl] = useConfirm();
  const [mode, setMode] = useState('');
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [openKey, setOpenKey] = useState(null);
  const [add, setAdd] = useState({ player: '', gamemode: modes[0] || '', note: '' });
  const [mv, setMv] = useState(null);

  const post = async (body, okText) => {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch('/api/admin/defenses', { method: 'POST', headers: HEADERS, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setMsg({ ok: false, text: j.error || 'Hiba.' }); return false; }
      setMsg({ ok: true, text: okText });
      router.refresh();
      return true;
    } catch { setMsg({ ok: false, text: 'Hálózati hiba.' }); return false; } finally { setBusy(false); }
  };

  const addDefense = async () => {
    if (await post({ action: 'add', ...add }, 'Defense hozzáadva.')) setAdd((a) => ({ ...a, player: '', note: '' }));
  };
  const remove = async (rec, row) => {
    if (!(await confirm({ title: 'Defense törlése', message: `${row.name} (${row.gamemode}) egyik defense-e törlődik. A törlés bekerül a Defensek naplóba. Folytatod?`, confirmLabel: 'Törlés', danger: true }))) return;
    await post({ action: 'delete', id: rec.id }, 'Defense törölve.');
  };
  const move = async () => {
    if (await post({ action: 'move', id: mv.id, player: mv.player, gamemode: mv.gamemode }, 'Defense áthelyezve.')) setMv(null);
  };

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((r) => (!mode || r.gamemode === mode) && (!s || r.name.toLowerCase().includes(s) || r.discord_id.includes(s)));
  }, [rows, mode, q]);
  const total = shown.reduce((n, r) => n + r.count, 0);

  return (
    <>
      {confirmEl}
      <div>
        <h1 className="adm-title">Defensek</h1>
        <p className="adm-lead">Defense-t a kipörgetett játékos kap, ha megnyeri a fightot. <b>LT2-től</b> számít, <b>játékmódonként</b>, és <b>tierváltáskor nullázódik</b> (a retired jelölés nem számít váltásnak).{canManage ? ' Hozzáadni, törölni és áthelyezni a vezetőség tud.' : ' Kezelni a vezetőség tudja, hibát nekik jelezz.'}</p>
      </div>

      {canManage && (
        <section className="adm-card df-add">
          <h2 className="adm-h">Defense hozzáadása</h2>
          <div className="lg-row">
            <input className="adm-input" style={{ flex: 1, minWidth: 220 }} value={add.player} onChange={(e) => setAdd((a) => ({ ...a, player: e.target.value }))} placeholder="Minecraft név vagy Discord ID" />
            <select className="adm-input" value={add.gamemode} onChange={(e) => setAdd((a) => ({ ...a, gamemode: e.target.value }))} aria-label="Játékmód">
              {modes.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <input className="adm-input" style={{ flex: 1, minWidth: 200 }} value={add.note} maxLength={200} onChange={(e) => setAdd((a) => ({ ...a, note: e.target.value }))} placeholder="Megjegyzés (opcionális, pl. ellenfél, állás)" />
            <button type="button" className="adm-btn" disabled={busy || !add.player.trim()} onClick={addDefense}>Hozzáadás</button>
          </div>
          <p className="adm-muted">A játékosnak az adott játékmódban legalább LT2 tierrel kell rendelkeznie.</p>
        </section>
      )}

      <section className="adm-card lg-filters">
        <div className="adm-chips">
          <button type="button" className={'adm-chip' + (!mode ? ' on' : '')} onClick={() => setMode('')}>Minden játékmód</button>
          {modes.map((m) => <button key={m} type="button" className={'adm-chip' + (mode === m ? ' on' : '')} onClick={() => setMode(m)}>{m}</button>)}
        </div>
        <input className="adm-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Keresés játékosra (név vagy Discord ID)…" />
      </section>

      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'}>{msg.text}</p>}
      <p className="adm-muted">{shown.length} játékos, összesen {total} defense{expired > 0 ? ` · ${expired} defense tierváltás miatt nullázódott, ezek nem látszanak` : ''}.</p>

      {shown.length === 0 ? <p className="adm-empty">Nincs megjeleníthető defense.</p> : (
        <section className="adm-card">
          <div className="adm-scroll">
            <table className="adm-table">
              <thead><tr><th>Játékos</th><th>Játékmód</th><th>Tier</th><th className="num">Defense</th><th>Utolsó</th>{canManage && <th />}</tr></thead>
              <tbody>
                {shown.map((r) => {
                  const key = `${r.discord_id}|${r.gamemode}`;
                  const open = openKey === key;
                  return (
                    <Fragment key={key}>
                      <tr>
                        <td><span className="df-who"><img src={headUrl(r.uuid || r.name, 32)} alt="" width={26} height={26} onError={(e) => (e.currentTarget.style.visibility = 'hidden')} /><b>{r.name}</b></span></td>
                        <td>{r.gamemode}</td>
                        <td><span className="adm-tier" style={{ '--c': tierColor(r.tier) }}>{r.tier}</span></td>
                        <td className="num key df-count">{r.count}</td>
                        <td>{fmt(r.last)}</td>
                        {canManage && <td style={{ textAlign: 'right' }}><button type="button" className="adm-btn soft" onClick={() => { setOpenKey(open ? null : key); setMv(null); }}>{open ? 'Bezár' : 'Kezelés'}</button></td>}
                      </tr>
                      {canManage && open && (
                        <tr><td colSpan={6} className="df-recs">
                          {r.records.map((rec) => (
                            <div key={rec.id} className="df-rec">
                              <span className="df-recInfo"><b>{fmt(rec.at)}</b> · {rec.by}{rec.note ? ` · ${rec.note}` : ''}</span>
                              <span className="df-recBtns">
                                <button type="button" className="adm-btn soft" disabled={busy} onClick={() => setMv({ id: rec.id, player: '', gamemode: r.gamemode })}>Áthelyezés</button>
                                <button type="button" className="adm-btn soft" disabled={busy} onClick={() => remove(rec, r)}>Törlés</button>
                              </span>
                              {mv?.id === rec.id && (
                                <div className="lg-row df-move">
                                  <input className="adm-input" style={{ flex: 1, minWidth: 220 }} value={mv.player} onChange={(e) => setMv((m) => ({ ...m, player: e.target.value }))} placeholder="Másik játékos (üresen: ugyanaz)" />
                                  <select className="adm-input" value={mv.gamemode} onChange={(e) => setMv((m) => ({ ...m, gamemode: e.target.value }))} aria-label="Játékmód">
                                    {modes.map((m) => <option key={m} value={m}>{m}</option>)}
                                  </select>
                                  <button type="button" className="adm-btn" disabled={busy} onClick={move}>Áthelyezés</button>
                                  <button type="button" className="adm-btn soft" onClick={() => setMv(null)}>Mégse</button>
                                </div>
                              )}
                            </div>
                          ))}
                        </td></tr>
                      )}
                    </Fragment>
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
