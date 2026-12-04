'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';

const LS_SEEN = 'lt_notif_seen', LS_BROWSER = 'lt_notif_browser', LS_PUSHED = 'lt_notif_pushed';
const ls = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
};
const ago = (iso) => { const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000)); return m < 1 ? 'most' : m < 60 ? `${m} perce` : m < 1440 ? `${Math.floor(m / 60)} órája` : `${Math.floor(m / 1440)} napja`; };

const I = (d) => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
// Típusonként: címke, szín, ikon. A rendszer és a biztonság sürgős (pulzál, ha új).
const KINDS = {
  high: { label: 'Magas teszt', c: '#ffd86b', icon: I(<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />) },
  ticket: { label: 'Ticket', c: '#7cc4ff', icon: I(<><path d="M3 9a2 2 0 0 0 0 4v3a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-3a2 2 0 0 1 0-4V6a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1z" /><path d="M13 5v2M13 11v2M13 17v-2" /></>) },
  application: { label: 'Jelentkezés', c: '#b7aadf', icon: I(<><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></>) },
  ban: { label: 'Ban', c: '#ff8a8a', icon: I(<><circle cx="12" cy="12" r="9" /><path d="m5.6 5.6 12.8 12.8" /></>) },
  system: { label: 'Üzemzavar', c: '#ff5c5c', urgent: true, icon: I(<><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></>) },
  security: { label: 'Biztonság', c: '#ffb454', urgent: true, icon: I(<path d="M12 3 4 6v5c0 5 3.4 8.5 8 10 4.6-1.5 8-5 8-10V6z" />) },
  bulk: { label: 'Tömeges művelet', c: '#ff8ad8', icon: I(<><path d="M4 7h16M4 12h16M4 17h10" /></>) },
};
const kindOf = (k) => KINDS[k] || { label: 'Egyéb', c: '#8f7cff', icon: I(<circle cx="12" cy="12" r="4" />) };
const hhmm = (iso) => new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function NotificationBell() {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  const [perm, setPerm] = useState('default');
  const [browserOn, setBrowserOn] = useState(false);
  const [localSeen, setLocalSeen] = useState(null);
  const [filter, setFilter] = useState('');
  const ref = useRef(null);
  const first = useRef(true);

  useEffect(() => {
    setPerm(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
    setBrowserOn(ls.get(LS_BROWSER) === '1');
    setLocalSeen(ls.get(LS_SEEN));
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/admin/notifications', { cache: 'no-store' });
      if (!r.ok) return;
      setData(await r.json());
    } catch {}
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 30000);
    const vis = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, [load]);

  const seenAt = data ? (data.serverSeen ? data.seenAt : localSeen) : null;
  const unread = data ? data.items.filter((i) => !seenAt || i.at > seenAt) : [];
  const counts = {};
  for (const i of data?.items || []) counts[i.kind] = (counts[i.kind] || 0) + 1;
  const urgent = unread.some((i) => kindOf(i.kind).urgent);

  useEffect(() => {
    if (!data) return;
    const pushed = new Set((ls.get(LS_PUSHED) || '').split(',').filter(Boolean));
    const fresh = unread.filter((i) => !pushed.has(i.id));
    if (browserOn && perm === 'granted' && !first.current && document.hidden !== undefined) {
      for (const i of fresh.slice(0, 3)) { try { new Notification(i.title, { body: i.text, tag: i.id, icon: '/logo.png' }); } catch {} }
    }
    if (fresh.length) ls.set(LS_PUSHED, [...pushed, ...fresh.map((i) => i.id)].slice(-200).join(','));
    first.current = false;
  }, [data]);

  useEffect(() => {
    if (!open) return undefined;
    const click = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', click); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', click); document.removeEventListener('keydown', key); };
  }, [open]);

  const markAll = async () => {
    const now = new Date().toISOString();
    ls.set(LS_SEEN, now); setLocalSeen(now);
    setData((d) => d && { ...d, seenAt: now });
    fetch('/api/admin/notifications', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'seen' }) }).catch(() => {});
  };
  // Ha megnyitod a harangot, ránézel, majd bezárod (kívülre kattintás, Esc vagy egy értesítésre kattintás),
  // az akkor látott új értesítések automatikusan olvasottak lesznek, nem kell külön rányomni.
  const unreadRef = useRef(0);
  const wasOpen = useRef(false);
  unreadRef.current = unread.length;
  useEffect(() => {
    if (!open && wasOpen.current && unreadRef.current > 0) markAll();
    wasOpen.current = open;
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleBrowser = async () => {
    if (browserOn) { ls.set(LS_BROWSER, '0'); return setBrowserOn(false); }
    let p = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
    if (p === 'default') p = await Notification.requestPermission();
    setPerm(p);
    if (p === 'granted') { ls.set(LS_BROWSER, '1'); setBrowserOn(true); try { new Notification('Böngésző értesítés bekapcsolva', { body: 'Új ticketről és jelentkezésről szólunk, amíg a panel nyitva van.', icon: '/logo.png' }); } catch {} }
  };

  const n = unread.length;
  return (
    <div className="adm-bell" ref={ref}>
      <button type="button" className={'adm-bellBtn' + (open ? ' on' : '')} aria-label={n ? `Értesítések, ${n} új` : 'Értesítések'} aria-haspopup="true" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
        {n > 0 && <span className={'adm-bellBadge' + (urgent ? ' urgent' : '')}>{n > 9 ? '9+' : n}</span>}
      </button>
      {open && (
        <div className="adm-bellMenu" role="dialog" aria-label="Értesítések">
          <div className="adm-bellHead"><b>Értesítések</b>{n > 0 && <button type="button" className="adm-bellLink" onClick={markAll}>Mind olvasott</button>}</div>
          {data && Object.keys(counts).length > 1 && (
            <div className="adm-bellFilters" role="tablist" aria-label="Szűrés típus szerint">
              <button type="button" role="tab" aria-selected={!filter} className={!filter ? 'on' : ''} onClick={() => setFilter('')}>Mind<em>{data.items.length}</em></button>
              {Object.keys(KINDS).filter((k) => counts[k]).map((k) => (
                <button key={k} type="button" role="tab" aria-selected={filter === k} className={filter === k ? 'on' : ''} style={{ '--k': KINDS[k].c }} onClick={() => setFilter(filter === k ? '' : k)}><i />{KINDS[k].label}<em>{counts[k]}</em></button>
              ))}
            </div>
          )}
          <div className="adm-bellList">
            {!data && <p className="adm-bellEmpty">Betöltés…</p>}
            {data && data.items.length === 0 && <p className="adm-bellEmpty">Nincs új értesítés.</p>}
            {(() => {
              const list = (data?.items || []).filter((i) => !filter || i.kind === filter);
              const isNew = (i) => !seenAt || i.at > seenAt;
              const groups = [['Új', list.filter(isNew)], ['Korábbi', list.filter((i) => !isNew(i))]].filter(([, l]) => l.length);
              return groups.map(([name, items]) => (
                <div key={name}>
                  {(groups.length > 1 || name === 'Új') && <div className="adm-bellGroup">{name}<span>{items.length}</span></div>}
                  {items.map((i) => {
                    const K = kindOf(i.kind);
                    const fresh = isNew(i);
                    return (
                      <Link key={i.id} href={i.href} className={'adm-bellItem' + (fresh ? ' new' : '') + (K.urgent ? ' urgent' : '')} style={{ '--k': K.c }} onClick={() => setOpen(false)}>
                        <span className="adm-bellIc" aria-hidden="true">{K.icon}</span>
                        <span className="adm-bellTxt">
                          <span className="adm-bellTop"><i className="adm-bellKind">{K.label}</i><em title={hhmm(i.at)}>{ago(i.at)}</em></span>
                          <b>{i.title}</b>{i.text && <small>{i.text}</small>}
                        </span>
                        {fresh && <span className="adm-bellDot" aria-hidden="true" />}
                      </Link>
                    );
                  })}
                </div>
              ));
            })()}
          </div>
          <div className="adm-bellFoot">
            {perm === 'unsupported' ? <small>Ez a böngésző nem támogatja az értesítéseket.</small> : perm === 'denied' ? <small>A böngésző értesítés le van tiltva, a böngésző címsorában engedélyezheted.</small> : (
              <label className="adm-bellSw"><input type="checkbox" checked={browserOn && perm === 'granted'} onChange={toggleBrowser} /><span>Böngésző értesítés</span></label>
            )}
            {browserOn && perm === 'granted' && <small>Csak akkor szól, amíg a panel egy lapja nyitva van.</small>}
          </div>
        </div>
      )}
    </div>
  );
}
