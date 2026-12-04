'use client';
import { useEffect, useMemo, useState } from 'react';
import GmIcon from '../../../components/GmIcon';
import DiscordText, { embedText } from '../../../components/DiscordText';
import { useConfirm } from '../Confirm';

const STATUS = [['all', 'Mind'], ['open', 'Nyitott'], ['closed', 'Lezárt']];
const TYPE_ORDER = ['high', 'test', 'help', 'partner', 'ban_appeal', 'tier_account', 'tgf', 'staff_report'];
const LABEL = { test: 'Várólista teszt', high: 'Magas teszt', help: 'Általános ticket', partner: 'Partnerségi ticket', ban_appeal: 'Kitiltás fellebbzés', tier_account: 'Tier és fiók', tgf: 'TGF', staff_report: 'Staff jelentés' };
const PAGE = 40;

function TypeIcon({ type, size = 16 }) {
  const p = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, style: { flex: '0 0 auto' } };
  if (type === 'high') return <svg {...p}><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z" /><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" /></svg>;
  if (type === 'test') return <svg {...p}><polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5" /><line x1="13" x2="19" y1="19" y2="13" /><line x1="16" x2="20" y1="16" y2="20" /><line x1="19" x2="21" y1="21" y2="19" /><polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5" /><line x1="5" x2="9" y1="14" y2="18" /><line x1="7" x2="4" y1="17" y2="20" /><line x1="3" x2="5" y1="19" y2="21" /></svg>;
  if (type === 'ban_appeal') return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="m5.7 5.7 12.6 12.6" /></svg>;
  if (type === 'tier_account') return <svg {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>;
  if (type === 'tgf') return <svg {...p}><path d="M4 21V4h12l-2 4 2 4H4" /></svg>;
  if (type === 'staff_report') return <svg {...p}><path d="M12 3 2 21h20L12 3Z" /><path d="M12 10v5M12 18v.01" /></svg>;
  if (type === 'partner') return <svg {...p}><path d="M11 17l2 2a1 1 0 0 0 3-3" /><path d="m14 14 2.5 2.5a1 1 0 0 0 3-3l-3.9-3.9a3 3 0 0 0-4.2 0l-.9.9a1.8 1.8 0 0 1-2.5 0 1.8 1.8 0 0 1 0-2.5l2.4-2.4a5.5 5.5 0 0 1 3.9-1.6H17" /><path d="m2 13 6 6" /><path d="m21 3-1 .1" /></svg>;
  return <svg {...p}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="3.5" /><path d="m5.6 5.6 3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9" /></svg>;
}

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

function fmtFull(iso) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}. ${p.month}. ${p.day}. ${p.hour}:${p.minute}`;
}
const safeUrl = (u) => (/^https:\/\//.test(String(u || '')) ? u : null);

function LogPanel({ log }) {
  if (log.loading) return <p className="adm-muted">Napló betöltése...</p>;
  if (log.error) return <p className="adm-err">{log.error}</p>;
  return (
    <div className="adm-log">
      <p className="adm-muted">{log.count} üzenet{log.truncated ? ' (a napló csonkolva, túl hosszú volt)' : ''} · mentve: {fmtFull(log.savedAt)}</p>
      <div className="adm-logList">
        {log.messages.map((m) => (
          <div key={m.id} className={'adm-logMsg' + (m.bot ? ' bot' : '')}>
            <div className="adm-logAv" aria-hidden="true">{String(m.a || '?').trim().charAt(0).toUpperCase()}</div>
            <div className="adm-logBody">
              <div className="adm-logHead"><b>{m.a}</b>{m.bot && <span className="adm-pill">BOT</span>}<small>{fmtFull(m.t)}</small></div>
              {m.c && <DiscordText text={m.c} />}
              {(m.e || []).map((e, i) => <DiscordText key={i} className="dcEmbed" text={embedText(e)} />)}
              {(m.f || []).length > 0 && <div className="adm-logFiles">{m.f.map((f, i) => { const u = safeUrl(f.url); return u ? <a key={i} className="adm-logFile" href={u} target="_blank" rel="noreferrer noopener">📎 {f.name}</a> : <span key={i} className="adm-logFile">📎 {f.name}</span>; })}</div>}
            </div>
          </div>
        ))}
        {log.messages.length === 0 && <p className="adm-muted">Üres napló.</p>}
      </div>
    </div>
  );
}

const data0CanManage = (d) => d.canManage !== false;

export default function TicketList({ initial, guildId, roleName }) {
  const [data, setData] = useState(initial);
  const [view, setView] = useState('all');
  const [status, setStatus] = useState('all');
  const types = TYPE_ORDER.filter((k) => (initial.types || TYPE_ORDER).includes(k));
  const TYPES = types.length > 1 ? [['all', 'Minden típus'], ...types.map((k) => [k, LABEL[k]])] : types.map((k) => [k, LABEL[k]]);
  const canManage = data0CanManage(initial);
  const [type, setType] = useState(types.length > 1 ? 'all' : types[0] || 'all');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [now, setNow] = useState(null);
  const [err, setErr] = useState('');
  const [logs, setLogs] = useState({});
  const [reopen, setReopen] = useState({});
  const [confirm, confirmEl] = useConfirm();

  const refresh = async () => {
    try {
      const r = await fetch('/api/admin/tickets', { cache: 'no-store' });
      if (r.ok) setData(await r.json());
    } catch {}
  };

  const deleteTicket = async (t) => {
    if (!(await confirm({ title: 'Ticket törlése', danger: true, confirmLabel: 'Törlés',
      message: `${t.name} ticketje végleg törlődik az adatbázisból (a Discord csatornát nem érinti). Folytatod?` }))) return;
    try {
      const r = await fetch('/api/admin/tickets', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: t.id }) });
      if (r.status === 401) return window.location.reload();
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setErr(j.error || 'A törlés nem sikerült.');
      setErr('');
      setData((d) => ({ ...d, open: d.open.filter((x) => x.id !== t.id), closed: d.closed.filter((x) => x.id !== t.id) }));
    } catch { setErr('A törlés nem sikerült.'); }
  };

  const reopenTicket = async (t) => {
    if (!(await confirm({ title: 'Ticket újranyitása', danger: false, confirmLabel: 'Újranyitás',
      message: `Új Discord csatorna nyílik ${t.name} ticketjéhez, és a korábbi üzenetek mind bekerülnek. Folytatod?` }))) return;
    setReopen((s) => ({ ...s, [t.id]: 'pending' }));
    try {
      const r = await fetch(`/api/admin/tickets/${t.id}/reopen`, { method: 'POST' });
      if (r.status === 401) return window.location.reload();
      const j = await r.json();
      if (!r.ok) return setReopen((s) => ({ ...s, [t.id]: { error: j.error || 'Nem sikerült.' } }));
      for (let i = 0; i < 90; i++) {
        await new Promise((res) => setTimeout(res, 2000));
        const q = await fetch(`/api/admin/tickets/${t.id}/reopen`, { cache: 'no-store' }).then((x) => x.json()).catch(() => null);
        if (q?.state === 'done') { setReopen((s) => { const n = { ...s }; delete n[t.id]; return n; }); return refresh(); }
        if (q?.state === 'error') return setReopen((s) => ({ ...s, [t.id]: { error: q.error } }));
      }
      setReopen((s) => ({ ...s, [t.id]: { error: 'A bot még nem válaszolt. Fut a bot? Frissítsd az oldalt később.' } }));
    } catch {
      setReopen((s) => ({ ...s, [t.id]: { error: 'Nem sikerült elküldeni a kérést.' } }));
    }
  };

  const toggleLog = async (id) => {
    const cur = logs[id];
    if (cur) { setLogs((l) => ({ ...l, [id]: { ...cur, open: !cur.open } })); return; }
    setLogs((l) => ({ ...l, [id]: { open: true, loading: true } }));
    try {
      const r = await fetch(`/api/admin/tickets/${id}/log`, { cache: 'no-store' });
      if (r.status === 401) return window.location.reload();
      const j = await r.json();
      setLogs((l) => ({ ...l, [id]: { open: true, ...(r.ok ? j : { error: j.error || 'Nem sikerült betölteni a naplót.' }) } }));
    } catch {
      setLogs((l) => ({ ...l, [id]: { open: true, error: 'Nem sikerült betölteni a naplót.' } }));
    }
  };

  useEffect(() => {
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 30000);
    const poll = setInterval(async () => {
      try {
        const r = await fetch('/api/admin/tickets', { cache: 'no-store' });
        if (r.status === 401) return window.location.reload();
        const j = await r.json();
        if (r.ok) { setData(j); setErr(''); } else setErr(j.error || 'Hiba a frissítéskor.');
      } catch { setErr('Nem sikerült frissíteni.'); }
    }, 60000);
    return () => { clearInterval(tick); clearInterval(poll); };
  }, []);

  const all = useMemo(() => [...data.open, ...data.closed].sort((a, b) =>
    (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1)
    || TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type)
    || new Date(b.openedAt) - new Date(a.openedAt)), [data]);
  // A kérdező a legutóbbi staff üzenet óta írt: válaszra vár.
  const waiting = (t) => t.status === 'open' && t.lastPlayerAt && (!t.lastStaff || Date.parse(t.lastPlayerAt) > Date.parse(t.lastStaff.at));
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const base = view === 'mine' ? all.filter((t) => t.mine) : all;
    const out = base.filter((t) => (status === 'all' || t.status === status) && (type === 'all' || t.type === type)
      && (!s || t.name.toLowerCase().includes(s) || t.discord.toLowerCase().includes(s) || (t.claimedBy || '').toLowerCase().includes(s)
        || (t.lastStaff?.text || '').toLowerCase().includes(s)));
    // Saját ticketek: elöl a válaszra váró, azon belül a régebben várakozó.
    if (view === 'mine') out.sort((a, b2) => (a.status === 'open' ? 0 : 1) - (b2.status === 'open' ? 0 : 1)
      || Number(waiting(b2)) - Number(waiting(a)) || Date.parse(waiting(a) ? a.lastPlayerAt : a.openedAt) - Date.parse(waiting(b2) ? b2.lastPlayerAt : b2.openedAt));
    return out;
  }, [all, status, type, q, view]);

  const unclaimed = data.open.filter((t) => !t.claimedBy).length;
  const mineOpen = data.open.filter((t) => t.mine);
  const claimedOpen = data.open.length - unclaimed;
  const oldest = data.open.length ? Math.min(...data.open.map((t) => Date.parse(t.openedAt))) : null;
  const shown = list.slice(0, limit);

  return (
    <>
      <div>
        <h1 className="adm-title">Ticketek</h1>
      </div>
      <div className="adm-seg" role="tablist" aria-label="Ticket nézet">
        <button role="tab" aria-selected={view === 'all'} className={view === 'all' ? 'on' : ''} onClick={() => { setView('all'); setLimit(PAGE); }}>Összes ticket</button>
        <button role="tab" aria-selected={view === 'mine'} className={view === 'mine' ? 'on' : ''} onClick={() => { setView('mine'); setStatus('open'); setLimit(PAGE); }}>Saját ticketek ({mineOpen.length})</button>
      </div>

      {view === 'mine' ? (
        <div className="adm-stats">
          <div><span>Átvett nyitott</span><b style={{ color: 'var(--t-purple)' }}>{mineOpen.length}</b></div>
          <div><span>Válaszra vár</span><b style={{ color: 'var(--t-red)' }}>{mineOpen.filter(waiting).length}</b></div>
          <div><span>Lezárt · {data.days} nap</span><b>{data.closed.filter((t) => t.mine).length}</b></div>
        </div>
      ) : (
      <div className="adm-stats">
        <div><span>Nyitott</span><b style={{ color: 'var(--t-orange)' }}>{data.open.length}</b></div>
        <div><span>Általad átvett</span><b style={{ color: 'var(--t-purple)' }}>{mineOpen.length}</b></div>
        <div><span>Nincs átvéve</span><b style={{ color: 'var(--t-red)' }}>{unclaimed}</b></div>
        <div><span>Átvett nyitott</span><b style={{ color: 'var(--t-green)' }}>{claimedOpen}</b></div>
        <div><span>Legrégebbi nyitott</span><b>{oldest && now ? ago(new Date(oldest).toISOString(), now) : '–'}</b></div>
        <div><span>Lezárt · {data.days} nap</span><b>{data.closed.length}</b></div>
      </div>
      )}

      <div className="adm-filters">
        <div className="adm-seg">
          {STATUS.map(([k, l]) => <button key={k} className={status === k ? 'on' : ''} onClick={() => { setStatus(k); setLimit(PAGE); }}>{l}</button>)}
        </div>
        <div className="adm-chips">
          {TYPES.map(([k, l]) => <button key={k} className={'adm-chip' + (type === k ? ' on' : '')} onClick={() => { setType(k); setLimit(PAGE); }}>{k !== 'all' && <TypeIcon type={k} size={14} />}{l}</button>)}
        </div>
        <input className="adm-input adm-q" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} placeholder="Keresés játékos vagy átvevő neve szerint..." maxLength={32} />
      </div>
      {err && <p className="adm-err">{err}</p>}

      <div className="adm-tickets">
        {shown.map((t) => {
          const isOpen = t.status === 'open';
          const gm = t.type !== 'help' && t.gamemode;
          return (
            <article key={t.id} className={'adm-tk' + (isOpen ? ' isOpen' : '')}>
              <div className="adm-tkIcon">{gm ? <GmIcon slug={t.gamemode.toLowerCase()} label={t.gamemode} size={34} /> : <TypeIcon type={t.type} size={28} />}</div>
              <div className="adm-tkBody">
                <div className="adm-pills">
                  <span className={'adm-pill type-' + t.type}><TypeIcon type={t.type} size={14} />{LABEL[t.type] || t.type}</span>
                  {gm && <span className="adm-pill"><GmIcon slug={t.gamemode.toLowerCase()} label={t.gamemode} size={16} />{t.gamemode}</span>}
                  <span className={'adm-pill ' + (isOpen ? 'open' : 'closed')}>{isOpen ? 'Nyitott' : 'Lezárt'}</span>
                  {isOpen && t.mine && <span className="adm-pill active">Általad átvett</span>}
                  {waiting(t) && <span className="adm-pill type-ban_appeal">Válaszra vár</span>}
                </div>
                <h3>{t.name}{t.discord && t.discord !== t.name && <small> · {t.discord}</small>}</h3>
                {t.answers?.length > 0
                  ? <details className="adm-qa">
                    <summary>Kérdések és válaszok ({t.answers.length})</summary>
                    <dl>{t.answers.map((x, i) => <div key={i}><dt>{x.q}</dt><dd>{x.a}</dd></div>)}</dl>
                  </details>
                  : t.subject && <p className="adm-subject">{t.subject}</p>}
                {isOpen && (t.lastStaff || t.lastPlayerAt || (view === 'mine' && t.claimedAt)) && (
                  <div className={'adm-lastmsg' + (waiting(t) ? ' wait' : '')}>
                    {t.lastStaff
                      ? <><span className="who">{t.lastStaff.by}{now ? ` · ${ago(t.lastStaff.at, now)}` : ''}</span><p>{t.lastStaff.text}</p></>
                      : <span className="who">Staff még nem írt a ticketben{t.claimedAt && now ? ` (átvéve ${ago(t.claimedAt, now)})` : ''}</span>}
                    {t.lastPlayerAt && now && <small>{waiting(t) ? '⏳ Válaszra vár: ' : 'A játékos utoljára: '}{ago(t.lastPlayerAt, now)} írt</small>}
                  </div>
                )}
                <p className="adm-meta">
                  Nyitva: {fmt(t.openedAt)}{now && isOpen ? ` (${ago(t.openedAt, now)})` : ''}
                  {!isOpen && t.closedAt && <> · Lezárva: {fmt(t.closedAt)}{t.closedBy ? ` (${t.closedBy})` : ''}</>}
                  {t.claimedBy ? <span className="claimed"> · Átvette: {t.mine ? `${t.claimedBy} (te)` : t.claimedBy}</span> : isOpen && <span className="unclaimed"> · Még senki nem vette át</span>}
                </p>
              </div>
              <div className="adm-tkSide">
                {isOpen && guildId
                  ? <a className="adm-btn discord" href={`https://discord.com/channels/${guildId}/${t.id}`} target="_blank" rel="noreferrer">Megnyitás Discordban</a>
                  : !isOpen && canManage && <>
                    <button className={'adm-btn soft' + (logs[t.id]?.open ? ' on' : '')} onClick={() => toggleLog(t.id)}>{logs[t.id]?.open ? 'Napló elrejtése ▴' : 'Napló ▾'}</button>
                    {t.reopenedTo
                      ? (guildId ? <a className="adm-btn discord" href={`https://discord.com/channels/${guildId}/${t.reopenedTo}`} target="_blank" rel="noreferrer">Újranyitva · Megnyitás</a> : <span className="adm-pill open">Újranyitva</span>)
                      : <button className="adm-btn" disabled={reopen[t.id] === 'pending'} onClick={() => reopenTicket(t)}>{reopen[t.id] === 'pending' ? 'Újranyitás folyamatban...' : 'Ticket újranyitás'}</button>}
                    {reopen[t.id]?.error && <small className="adm-err">{reopen[t.id].error}</small>}
                  </>}
                {initial.canDelete && <button className="adm-btn soft" onClick={() => deleteTicket(t)}>Törlés</button>}
              </div>
              {!isOpen && logs[t.id]?.open && <div className="adm-tkLog"><LogPanel log={logs[t.id]} /></div>}
            </article>
          );
        })}
        {list.length === 0 && <p className="adm-empty">{view === 'mine' ? 'Nincs általad átvett ticket ebben a nézetben.' : 'Nincs megjeleníthető ticket.'}</p>}
      </div>
      {list.length > shown.length && <button className="adm-btn soft" style={{ alignSelf: 'center' }} onClick={() => setLimit(limit + PAGE)}>Továbbiak ({list.length - shown.length})</button>}
      {confirmEl}
      {!guildId && <p className="adm-note">A „Megnyitás” gombhoz add meg a <code>DISCORD_GUILD_ID</code> környezeti változót.</p>}
    </>
  );
}
