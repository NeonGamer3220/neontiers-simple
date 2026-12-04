'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useConfirm } from '../Confirm';
import { api, post, fmt } from './tmApi';
import ChannelManager from './ChannelManager';
import TierPredict from './TierPredict';

const PILL = { created: '', open: 'open', closed: 'closed', running: 'active', finished: 'type-test', cancelled: 'idle' };
const CMD_PILL = { pending: 'open', processing: 'open', done: 'active', failed: 'idle' };
const CMD_TEXT = { pending: 'Vár a botra', processing: 'Feldolgozás', done: 'Kész', failed: 'Hiba' };
const ACTION_TEXT = {
  create: 'Létrehozás', edit: 'Szerkesztés', open: 'Jelentkezés megnyitása', close: 'Jelentkezés lezárása', start: 'Indítás', cancel: 'Megszakítás',
  delete: 'Törlés', kick: 'Játékos eltávolítása', reopen: 'Meccs újranyitása', retickets: 'Csatornák újragenerálása', chdelete: 'Csatornák törlése', result: 'Eredmény rögzítése', walkover: 'Walkover',
};
const PRE = ['created', 'open', 'closed'];
const done = (c) => c.status === 'done' || c.status === 'failed';
const EMPTY_FORM = { name: '', mode: '', max_players: '16', bracket_type: 'single_random', channel_id: '', open_now: true };

export default function TournamentManager() {
  const [confirm, confirmEl] = useConfirm();
  const [data, setData] = useState(null);
  const [chan, setChan] = useState({ configured: true, channels: [] });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showNew, setShowNew] = useState(false);
  const [sel, setSel] = useState(null);
  const [detail, setDetail] = useState(null);
  const [edit, setEdit] = useState(null);
  const [mm, setMm] = useState(null);
  const [chm, setChm] = useState(null);
  const [pred, setPred] = useState(null);
  const [tracked, setTracked] = useState({});
  const seen = useRef(new Set());

  const load = useCallback(async () => {
    const r = await api('/api/admin/tournaments');
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setData(r);
  }, []);
  const loadDetail = useCallback(async (id) => {
    if (!id) return setDetail(null);
    const r = await api(`/api/admin/tournaments?id=${id}`);
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return setDetail(null); }
    setDetail(r);
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { api('/api/admin/tournaments?channels=1').then((r) => r.ok && setChan(r)); }, []);
  useEffect(() => { loadDetail(sel); }, [sel, loadDetail]);
  useEffect(() => {
    if (data && !form.mode) setForm((f) => ({ ...f, mode: data.modes[0] || '' }));
  }, [data]);

  const pendingIds = Object.keys(tracked).filter((id) => !tracked[id].final);
  useEffect(() => {
    if (!pendingIds.length) return undefined;
    const t = setInterval(async () => {
      const r = await api(`/api/admin/tournaments?cmds=${pendingIds.join(',')}`);
      if (!r.ok) return;
      let changed = false;
      for (const c of r.commands) {
        if (!done(c) || seen.current.has(c.id)) continue;
        seen.current.add(c.id);
        changed = true;
        setMsg({ ok: c.status === 'done', text: `${ACTION_TEXT[c.type] || c.type}: ${c.result || (c.status === 'done' ? 'kész.' : 'sikertelen.')}` });
        setTracked((tr) => ({ ...tr, [c.id]: { ...tr[c.id], final: true } }));
      }
      if (changed) { load(); if (sel) loadDetail(sel); }
    }, 2000);
    return () => clearInterval(t);
  }, [pendingIds.join(','), sel]);

  const waiting = pendingIds.some((id) => Date.now() - tracked[id].sent > 20000);

  const run = async (body) => {
    setBusy(true); setMsg(null);
    const r = await post(body);
    setBusy(false);
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return false; }
    setTracked((tr) => ({ ...tr, [r.id]: { sent: Date.now() } }));
    setMsg({ ok: true, text: 'Elküldve a botnak, a művelet pár másodpercen belül lefut.' });
    load();
    return true;
  };

  const ask = async (opts, body) => { if (await confirm(opts)) await run(body); };

  const create = async (e) => {
    e.preventDefault();
    if (await run({ action: 'create', ...form, max_players: Number(form.max_players) })) { setForm({ ...EMPTY_FORM, mode: form.mode }); setShowNew(false); }
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    const t = edit.t, body = { action: 'edit', tournament_id: t.id };
    if (edit.name.trim() !== t.name) body.name = edit.name.trim();
    if (edit.mode !== t.mode) body.mode = edit.mode;
    if (edit.bracket_type !== t.bracket_type) body.bracket_type = edit.bracket_type;
    if (Number(edit.max_players) !== t.max_players) body.max_players = Number(edit.max_players);
    if (Object.keys(body).length === 2) return setEdit(null);
    if (await run(body)) setEdit(null);
  };

  const saveMatch = async (e) => {
    e.preventDefault();
    const base = { match_id: mm.match.id, winner: mm.winner };
    const ok = mm.kind === 'result'
      ? await run({ action: 'result', ...base, score_winner: Number(mm.sw), score_loser: Number(mm.sl) })
      : await run({ action: 'walkover', ...base });
    if (ok) setMm(null);
  };

  const names = useMemo(() => Object.fromEntries((detail?.entries || []).map((x) => [x.discord_id, x.mc_name])), [detail]);
  const nm = (id) => (id ? names[id] || `#${id}` : '—');
  const rounds = useMemo(() => {
    const out = {};
    for (const m of detail?.matches || []) (out[m.round] ||= []).push(m);
    return Object.entries(out).sort((a, b) => a[0] - b[0]);
  }, [detail]);

  const lock = busy || undefined;
  const label = (s) => data?.statusLabels?.[s] || s;
  const channelName = (id) => chan.channels.find((c) => c.id === id)?.name;

  const rowActions = (t) => {
    const b = (text, onClick, cls = 'soft') => <button key={text} type="button" className={`adm-btn ${cls}`} style={{ padding: '7px 13px', fontSize: 13 }} disabled={lock} onClick={onClick}>{text}</button>;
    const out = [];
    if (t.status === 'created' || t.status === 'closed') out.push(b('Jelentkezés megnyitása', () => run({ action: 'open', tournament_id: t.id }), 'green'));
    if (t.status === 'open') out.push(b('Jelentkezés lezárása', () => run({ action: 'close', tournament_id: t.id })));
    if (PRE.includes(t.status)) {
      out.push(b('Szerkesztés', () => setEdit({ t, name: t.name, mode: t.mode, bracket_type: t.bracket_type, max_players: String(t.max_players) })));
      out.push(b('Indítás', () => ask({ title: 'Tournament indítása', message: `${t.name}: a jelentkezők sorsolása és az első kör ticketjeinek létrehozása azonnal megtörténik (${t.players} jelentkező). Indítás után a létszám nem módosítható.`, confirmLabel: 'Indítás', danger: false }, { action: 'start', tournament_id: t.id }), 'green'));
    }
    if (!PRE.includes(t.status)) out.push(b('Csatorna kezelés', () => setChm(t)));
    if (t.status === 'finished') out.push(b('Tier javaslat', () => setPred(t), 'green'));
    if (!['finished', 'cancelled'].includes(t.status)) out.push(b('Megszakítás', () => ask({ title: 'Tournament megszakítása', message: `${t.name}: a nyitott ticketek lezárulnak, a tournament nem folytatható.`, confirmLabel: 'Megszakítás' }, { action: 'cancel', tournament_id: t.id }), 'danger'));
    if (t.status === 'created' || t.status === 'cancelled') out.push(b('Törlés', () => ask({ title: 'Tournament törlése', message: `${t.name} véglegesen törlődik a jelentkezőkkel együtt, a jelentkezési üzenet is eltűnik a Discordról.`, confirmLabel: 'Törlés' }, { action: 'delete', tournament_id: t.id }), 'danger'));
    return out;
  };

  const curT = data?.tournaments.find((t) => t.id === sel);

  return (
    <>
      {confirmEl}
      <div className="adm-top">
        <div>
          <h1 className="adm-title">Tournament</h1>
          <p className="adm-lead">Tournamentek létrehozása, szerkesztése és vezetése. A műveleteket a Discord bot hajtja végre (üzenetek, csatornák, ticketek), ezért csak innen, manager jogosultsággal indíthatók.</p>
        </div>
        <div className="adm-prow">
          <button type="button" className="adm-btn soft" onClick={() => { load(); if (sel) loadDetail(sel); }}>Frissítés</button>
          <button type="button" className="adm-btn" onClick={() => setShowNew((v) => !v)}>{showNew ? 'Bezár' : 'Új tournament'}</button>
        </div>
      </div>

      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'}>{msg.text}</p>}
      {waiting && <p className="adm-note">A bot még nem vette fel a parancsot. Ha ez tovább tart, ellenőrizd, hogy a bot fut-e.</p>}
      {data?.commandsMissing && <p className="adm-err">A tt_commands tábla hiányzik: futtasd le az <code>sql/tournament_commands.sql</code> fájlt a Supabase SQL Editorban.</p>}

      {showNew && (
        <section className="adm-card">
          <h2 className="adm-h">Új tournament</h2>
          <form onSubmit={create}>
            <label className="adm-label">Név</label>
            <input className="adm-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={80} placeholder="pl. Őszi Axe Kupa" required />
            <div className="adm-two" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 14 }}>
              <div>
                <label className="adm-label">Játékmód</label>
                <select className="adm-input" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
                  {(data?.modes || []).map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div>
                <label className="adm-label">Létszámlimit</label>
                <input className="adm-input" type="number" min="2" max={data?.maxPlayers || 128} value={form.max_players} onChange={(e) => setForm({ ...form, max_players: e.target.value })} required />
              </div>
              <div>
                <label className="adm-label">Bracket</label>
                <select className="adm-input" value={form.bracket_type} onChange={(e) => setForm({ ...form, bracket_type: e.target.value })}>
                  {Object.entries(data?.bracketTypes || {}).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div>
                <label className="adm-label">Jelentkezési üzenet csatornája</label>
                {chan.channels.length ? (
                  <select className="adm-input" value={form.channel_id} onChange={(e) => setForm({ ...form, channel_id: e.target.value })} required>
                    <option value="">Válassz csatornát...</option>
                    {chan.channels.map((c) => <option key={c.id} value={c.id}>#{c.name}{c.category ? ` (${c.category})` : ''}</option>)}
                  </select>
                ) : (
                  <input className="adm-input" value={form.channel_id} onChange={(e) => setForm({ ...form, channel_id: e.target.value.replace(/\D/g, '') })} placeholder="Csatorna ID" inputMode="numeric" required />
                )}
                {!chan.channels.length && <small className="adm-muted">{chan.error || 'A csatornák listája nem érhető el (DISCORD_BOT_TOKEN), add meg a csatorna ID-ját.'}</small>}
              </div>
            </div>
            <label className="adm-prow" style={{ marginTop: 16, cursor: 'pointer' }}>
              <input type="checkbox" className="adm-check" checked={form.open_now} onChange={(e) => setForm({ ...form, open_now: e.target.checked })} />
              <span>A jelentkezés azonnal nyíljon meg</span>
            </label>
            <div className="adm-prow" style={{ marginTop: 18 }}>
              <button type="submit" className="adm-btn" disabled={busy || !form.name.trim() || !form.mode || !form.channel_id}>Létrehozás</button>
            </div>
          </form>
        </section>
      )}

      <section className="adm-card">
        <h2 className="adm-h">Tournamentek</h2>
        {!data ? <p className="adm-muted">Betöltés...</p> : data.tournaments.length === 0 ? <p className="adm-empty">Még nincs tournament. Hozz létre egyet az „Új tournament” gombbal.</p> : (
          <div className="adm-scroll">
            <table className="adm-table">
              <thead><tr><th>#</th><th>Név</th><th>Mód</th><th className="num">Létszám</th><th>Állapot</th><th>Kör</th><th>Műveletek</th></tr></thead>
              <tbody>
                {data.tournaments.map((t) => (
                  <tr key={t.id} className={sel === t.id ? 'me' : ''}>
                    <td className="num">{t.id}</td>
                    <td className="key">{t.name}{t.winner_name && <small className="adm-muted" style={{ display: 'block' }}>Nyertes: {t.winner_name}</small>}</td>
                    <td>{t.mode}</td>
                    <td className="num">{t.players}/{t.max_players}</td>
                    <td><span className={'adm-pill ' + (PILL[t.status] || '')}>{label(t.status)}</span></td>
                    <td className="num">{t.total_rounds ? `${t.current_round}/${t.total_rounds}` : '—'}</td>
                    <td>
                      <div className="adm-prow" style={{ gap: 6 }}>
                        <button type="button" className="adm-btn soft" style={{ padding: '7px 13px', fontSize: 13 }} onClick={() => setSel(sel === t.id ? null : t.id)}>{sel === t.id ? 'Elrejt' : 'Részletek'}</button>
                        {rowActions(t)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {sel && detail && curT && (
        <section className="adm-card">
          <h2 className="adm-h">{detail.tournament.name} (#{detail.tournament.id})</h2>
          <p className="adm-muted">{detail.tournament.mode} · {data.bracketTypes[detail.tournament.bracket_type]} · {label(detail.tournament.status)}{detail.tournament.signup_channel_id && channelName(detail.tournament.signup_channel_id) ? ` · #${channelName(detail.tournament.signup_channel_id)}` : ''}</p>

          <h3 className="adm-label">Jelentkezők ({detail.entries.length}/{detail.tournament.max_players})</h3>
          {detail.entries.length === 0 ? <p className="adm-empty">Még nincs jelentkező.</p> : (
            <div className="adm-scroll">
              <table className="adm-table">
                <thead><tr><th className="num">Mag</th><th>Minecraft név</th><th>Discord ID</th><th>Jelentkezett</th><th>Kiesett</th><th /></tr></thead>
                <tbody>
                  {detail.entries.map((x) => (
                    <tr key={x.discord_id}>
                      <td className="num">{x.seed ?? '—'}</td><td className="key">{x.mc_name}</td><td className="adm-muted">{x.discord_id}</td><td>{fmt(x.joined_at)}</td>
                      <td>{x.eliminated_round ? `${x.eliminated_round}. kör` : '—'}</td>
                      <td className="num">{PRE.includes(detail.tournament.status) && <button type="button" className="adm-btn danger" style={{ padding: '6px 12px', fontSize: 12 }} disabled={lock} onClick={() => ask({ title: 'Játékos eltávolítása', message: `${x.mc_name} kikerül a tournamentből.`, confirmLabel: 'Eltávolítás' }, { action: 'kick', tournament_id: detail.tournament.id, discord_id: x.discord_id })}>Eltávolít</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {rounds.map(([r, ms]) => (
            <div key={r}>
              <h3 className="adm-label">{r}. kör{Number(r) === detail.tournament.total_rounds ? ' (döntő)' : ''}</h3>
              <div className="adm-scroll">
                <table className="adm-table">
                  <tbody>
                    {ms.map((m) => {
                      const live = ['open', 'reported', 'disputed'].includes(m.status);
                      const canRe = ['confirmed', 'closed'].includes(m.status) && ['running', 'finished'].includes(detail.tournament.status);
                      return (
                        <tr key={m.id}>
                          <td className="num">#{m.id}</td>
                          <td className={m.winner === m.p1 ? 'key' : ''}>{nm(m.p1)}</td>
                          <td className="adm-muted" style={{ textAlign: 'center' }}>{m.score1 != null ? `${m.score1} : ${m.score2}` : 'vs'}</td>
                          <td className={m.winner && m.winner === m.p2 ? 'key' : ''}>{m.p2 ? nm(m.p2) : <span className="adm-muted">bye</span>}</td>
                          <td><span className="adm-pill">{m.status}{m.result_type && m.result_type !== 'normal' && m.result_type !== 'bye' ? ` · ${m.result_type}` : ''}</span></td>
                          <td>
                            <div className="adm-prow" style={{ gap: 6, justifyContent: 'flex-end' }}>
                              {m.status !== 'bye' && m.status !== 'pending' && detail.tournament.status === 'running' && <button type="button" className="adm-btn soft" style={{ padding: '6px 12px', fontSize: 12 }} disabled={lock} onClick={() => setMm({ match: m, kind: 'result', winner: m.p1, sw: '1', sl: '0' })}>Eredmény</button>}
                              {live && detail.tournament.status === 'running' && <button type="button" className="adm-btn soft" style={{ padding: '6px 12px', fontSize: 12 }} disabled={lock} onClick={() => setMm({ match: m, kind: 'walkover', winner: m.p1 })}>Walkover</button>}
                              {m.status === 'pending' && m.p2 && detail.tournament.status === 'running' && <button type="button" className="adm-btn soft" style={{ padding: '6px 12px', fontSize: 12 }} disabled={lock} onClick={() => ask({ title: 'Csatorna újragenerálása', message: `#${m.id}: ${nm(m.p1)} vs ${nm(m.p2)}. Új privát csatorna készül a meccshez.`, confirmLabel: 'Újragenerálás', danger: false }, { action: 'retickets', tournament_id: detail.tournament.id, match_id: m.id })}>Csatorna újragenerálása</button>}
                              {canRe && <button type="button" className="adm-btn soft" style={{ padding: '6px 12px', fontSize: 12 }} disabled={lock} onClick={() => ask({ title: 'Meccs újranyitása', message: `#${m.id}: ${nm(m.p1)} vs ${nm(m.p2)}. Új ticket jön létre, az eredményt újra rögzíteni kell.`, confirmLabel: 'Újranyitás', danger: false }, { action: 'reopen', match_id: m.id })}>Újranyitás</button>}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}

          {detail.events.length > 0 && (
            <>
              <h3 className="adm-label">Napló</h3>
              <div className="adm-logList">
                {detail.events.map((e, i) => <div key={i} className="adm-muted" style={{ padding: '4px 0' }}><small>{fmt(e.created_at)}</small> · {e.text}</div>)}
              </div>
            </>
          )}
        </section>
      )}

      {data?.commands?.length > 0 && (
        <section className="adm-card">
          <h2 className="adm-h">Legutóbbi műveletek</h2>
          <div className="adm-scroll">
            <table className="adm-table">
              <thead><tr><th>Időpont</th><th>Művelet</th><th>Indította</th><th>Állapot</th><th>Eredmény</th></tr></thead>
              <tbody>
                {data.commands.map((c) => (
                  <tr key={c.id}>
                    <td>{fmt(c.created_at)}</td><td>{ACTION_TEXT[c.type] || c.type}{c.tournament_id ? ` · #${c.tournament_id}` : ''}</td><td>{c.requested_by}</td>
                    <td><span className={'adm-pill ' + (CMD_PILL[c.status] || '')}>{CMD_TEXT[c.status] || c.status}</span></td>
                    <td className="adm-muted">{c.result || ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {chm && <ChannelManager t={chm} onClose={() => setChm(null)} run={run} busy={busy} confirm={confirm} />}
      {pred && <TierPredict t={pred} onClose={() => setPred(null)} confirm={confirm} onDone={() => load()} />}

      {edit && (
        <div className="adm-modalBg" onMouseDown={(e) => e.target === e.currentTarget && setEdit(null)}>
          <form className="adm-modal" onSubmit={saveEdit}>
            <h2>Szerkesztés</h2>
            <p className="adm-muted">Csak az indulás előtti tournament módosítható. A jelentkezési üzenet automatikusan frissül.</p>
            <label className="adm-label">Név</label>
            <input className="adm-input" value={edit.name} maxLength={80} onChange={(e) => setEdit({ ...edit, name: e.target.value })} required />
            <label className="adm-label">Játékmód</label>
            <select className="adm-input" value={edit.mode} onChange={(e) => setEdit({ ...edit, mode: e.target.value })}>
              {[...new Set([edit.t.mode, ...(data?.modes || [])])].map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <label className="adm-label">Bracket</label>
            <select className="adm-input" value={edit.bracket_type} onChange={(e) => setEdit({ ...edit, bracket_type: e.target.value })}>
              {Object.entries(data?.bracketTypes || {}).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <label className="adm-label">Létszámlimit (jelenleg {edit.t.players} jelentkező)</label>
            <input className="adm-input" type="number" min={Math.max(2, edit.t.players)} max={data?.maxPlayers || 128} value={edit.max_players} onChange={(e) => setEdit({ ...edit, max_players: e.target.value })} required />
            <div className="adm-prow">
              <button type="button" className="adm-btn soft" onClick={() => setEdit(null)}>Mégse</button>
              <button type="submit" className="adm-btn" disabled={busy}>Mentés</button>
            </div>
          </form>
        </div>
      )}

      {mm && (
        <div className="adm-modalBg" onMouseDown={(e) => e.target === e.currentTarget && setMm(null)}>
          <form className="adm-modal" onSubmit={saveMatch}>
            <h2>{mm.kind === 'result' ? 'Eredmény rögzítése' : 'Walkover'}</h2>
            <p className="adm-muted">#{mm.match.id}: {nm(mm.match.p1)} vs {nm(mm.match.p2)}</p>
            <label className="adm-label">{mm.kind === 'result' ? 'Győztes' : 'Aki továbbjut'}</label>
            <select className="adm-input" value={mm.winner} onChange={(e) => setMm({ ...mm, winner: e.target.value })}>
              <option value={mm.match.p1}>{nm(mm.match.p1)}</option>
              <option value={mm.match.p2}>{nm(mm.match.p2)}</option>
            </select>
            {mm.kind === 'result' && (
              <div className="adm-prow" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
                <div><label className="adm-label">Győztes pontja</label><input className="adm-input sm" type="number" min="1" max="99" value={mm.sw} onChange={(e) => setMm({ ...mm, sw: e.target.value })} required /></div>
                <div><label className="adm-label">Vesztes pontja</label><input className="adm-input sm" type="number" min="0" max="98" value={mm.sl} onChange={(e) => setMm({ ...mm, sl: e.target.value })} required /></div>
              </div>
            )}
            <div className="adm-prow">
              <button type="button" className="adm-btn soft" onClick={() => setMm(null)}>Mégse</button>
              <button type="submit" className="adm-btn" disabled={busy}>Rögzítés</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
