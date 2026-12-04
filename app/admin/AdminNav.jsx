'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import Logo from './Logo';
import NotificationBell from './NotificationBell';
import { headUrl } from '../../lib/head';
import { NAV_COOKIE } from '../../lib/theme';
import { DATA_URL, clearData, warm } from './dataCache';

const ICONS = {
  dashboard: <><rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" /></>,
  account: <><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></>,
  ticket: <><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" /><path d="M13 5v2" /><path d="M13 17v2" /><path d="M13 11v2" /></>,
  search: <><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></>,
  flask: <><path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2" /><path d="M8.5 2h7" /><path d="M7 16h10" /></>,
  file: <><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" /><path d="M14 2v4a2 2 0 0 0 2 2h4" /><path d="M10 9H8" /><path d="M16 13H8" /><path d="M16 17H8" /></>,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  log: <><path d="M4 6h16" /><path d="M4 12h16" /><path d="M4 18h10" /></>,
  link: <><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></>,
  sliders: <><path d="M4 21v-7" /><path d="M4 10V3" /><path d="M12 21v-9" /><path d="M12 8V3" /><path d="M20 21v-5" /><path d="M20 12V3" /><path d="M1 14h6" /><path d="M9 8h6" /><path d="M17 16h6" /></>,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" /></>,
  book: <><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" /><path d="M8 7h8" /><path d="M8 11h6" /></>,
  shield: <><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /></>,
  trophy: <><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" /><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" /><path d="M4 22h16" /><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" /><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" /><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" /></>,
  device: <><rect x="2" y="4" width="14" height="11" rx="2" /><path d="M6 19h6" /><path d="M9 15v4" /><rect x="18" y="8" width="4" height="9" rx="1" /></>,
  gift: <><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M12 8v13" /><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" /><path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5" /></>,
  bolt: <><path d="M13 2 3 14h9l-1 8 10-12h-9z" /></>,
  pulse: <><path d="M3 12h4l3-8 4 16 3-8h4" /></>,
  key: <><path d="m21 2-9.6 9.6" /><circle cx="7.5" cy="15.5" r="5.5" /><path d="m15.5 7.5 3 3L22 7l-3-3" /></>,
  ban: <><circle cx="12" cy="12" r="9" /><path d="m5.6 5.6 12.8 12.8" /></>,
  eye: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
  out: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5" /><path d="M21 12H9" /></>,
};
const Icon = ({ name }) => (
  <svg className="adm-ico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>
);

// Rámutatásra (vagy érintésre) a teljes oldal és az adatai előre betöltődnek, így a kattintás után már csak meg kell jeleníteni.
function NavLink({ href, className, current, children }) {
  const [hot, setHot] = useState(false);
  const heat = () => { setHot(true); if (DATA_URL[href]) warm(DATA_URL[href]); };
  return <Link href={href} prefetch={hot ? true : false} className={className} aria-current={current} onMouseEnter={heat} onFocus={heat} onTouchStart={heat}>{children}</Link>;
}

const DOCS_ITEM = ['/admin/dokumentumok', 'Dokumentumok', 'book'];
const TICKETS_ITEM = ['/admin/ticketek', 'Ticketek', 'ticket'];
const GROUPS = [
  { title: 'Áttekintés', items: [['/admin', 'Irányítópult', 'dashboard', true], TICKETS_ITEM, DOCS_ITEM] },
  { title: 'Moderáció', items: [['/admin/jatekosok', 'Keresés és tierek', 'search'], ['/admin/bannok', 'Bannok', 'ban', false, 'bans'], ['/admin/varolistak', 'Várólisták', 'clock'], ['/admin/defensek', 'Defensek', 'shield'], ['/admin/bridgek', 'Bridgek', 'link'], ['/admin/strikek', 'Strike', 'bolt']] },
  { title: 'Staff', need: 'manager', items: [['/admin/jelentkezesek', 'Jelentkezések', 'file'], ['/admin/tournament', 'Tournament', 'trophy'], ['/admin/fiokok', 'Staffok', 'users'], ['/admin/gyanus', 'Gyanús aktivitás', 'eye', false, 'control'], ['/admin/logok', 'Logok', 'log', false, 'logs']] },
  { title: 'Panel', items: [['/admin/kezelofelulet', 'Kezelőfelület', 'sliders', false, 'control'], ['/admin/rendszer', 'Rendszer', 'pulse', false, 'control']] },
  { title: 'Küldetések', quests: true, items: [['/admin/kuldetesek', 'Küldetések', 'gift']] },
];

function UserBadge({ user, role, head }) {
  return (
    <span className="adm-user">
      <img className="adm-avatar" src={headUrl(head || user, 64)} alt="" width={34} height={34} onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
      <span className="adm-userInfo"><span className="adm-userName">{user}</span><strong className="adm-userRole">{role}</strong></span>
    </span>
  );
}

export default function AdminNav({ user, head = '', role, canManage = false, canControl = false, canLogs = false, canQuests = false, canBans = false, limited = false, moderator = false }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef(null);
  const [shut, setShut] = useState([]);
  useEffect(() => { try { setShut(JSON.parse(localStorage.getItem('adm-nav-shut') || '[]')); } catch {} }, []);
  const toggleGroup = (t) => setShut((cur) => { const n = cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]; try { localStorage.setItem('adm-nav-shut', JSON.stringify(n)); } catch {} return n; });
  useEffect(() => { setOpen(false); setMenu(false); }, [path]);
  useEffect(() => {
    if (!open && !menu) return undefined;
    const key = (e) => { if (e.key === 'Escape') { setOpen(false); setMenu(false); } };
    const click = (e) => { if (menu && menuRef.current && !menuRef.current.contains(e.target)) setMenu(false); };
    document.addEventListener('keydown', key);
    document.addEventListener('mousedown', click);
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('mousedown', click); };
  }, [open, menu]);

  const toggleNav = () => {
    if (window.matchMedia('(max-width: 960px)').matches) return setOpen((v) => !v);
    const el = document.querySelector('.adm');
    const closed = el?.dataset.nav === 'closed';
    if (el) el.dataset.nav = closed ? 'open' : 'closed';
    document.cookie = `${NAV_COOKIE}=${closed ? 'open' : 'closed'}; path=/; max-age=31536000; samesite=lax`;
  };
  const logout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    clearData();
    router.refresh();
  };
  const groups = limited
    ? [
        { title: 'Áttekintés', items: GROUPS[0].items.filter((it) => it !== TICKETS_ITEM || moderator) },
        GROUPS[GROUPS.length - 1],
      ]
    : GROUPS.filter((g) => !g.need || canManage).map((g) => ({ ...g, items: g.items.filter((it) => !it[4] || (it[4] === 'control' ? canControl : it[4] === 'logs' ? canLogs : it[4] === 'bans' ? canBans : canManage)) }));

  return (
    <>
      <header className="adm-bar">
        <button type="button" className="adm-burger" aria-label="Oldalsáv megnyitása / bezárása" aria-expanded={open} onClick={toggleNav}><span /><span /><span /></button>
        <Link href="/admin" className="adm-brand"><Logo size={36} /><span className="adm-brandTitle sm"><span className="r">Neon</span><span className="g">Tiers</span></span><em className="adm-brandTag">Admin</em></Link>
        <NotificationBell />
        <div className="adm-um" ref={menuRef}>
          <button type="button" className={'adm-umBtn' + (menu ? ' on' : '')} aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
            <UserBadge user={user} role={role} head={head} />
            <span className="adm-caret" aria-hidden="true">▾</span>
          </button>
          <div className={'adm-umMenu' + (menu ? ' open' : '')} role="menu" aria-hidden={!menu}>
            <Link href="/admin/fiok" className="adm-umHead" role="menuitem" style={{ '--i': 0 }}>
              <img className="adm-umAvatar" src={headUrl(head || user, 96)} alt="" width={48} height={48} onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
              <span className="adm-umWho"><strong>{user}</strong><em>{role}</em></span>
            </Link>
            <hr className="adm-umSep" />
            <Link href="/admin/fiok#jelszocsere" className="adm-ddItem" role="menuitem" style={{ '--i': 1 }}><Icon name="key" />Jelszócsere</Link>
            <Link href="/admin/fiok#hitelesites" className="adm-ddItem" role="menuitem" style={{ '--i': 2 }}><Icon name="shield" />Passkey és kód</Link>
            <hr className="adm-umSep" />
            <Link href="/admin/fiok#eszkozok" className="adm-ddItem" role="menuitem" style={{ '--i': 3 }}><Icon name="device" />Eszközök és munkamenetek</Link>
            <hr className="adm-umSep" />
            <button type="button" className="adm-ddItem out" role="menuitem" style={{ '--i': 4 }} onClick={logout}><Icon name="out" />Kilépés</button>
          </div>
        </div>
      </header>
      {open && <div className="adm-scrim" onClick={() => setOpen(false)} />}

      <aside className={'adm-side' + (open ? ' open' : '')} aria-label="Admin navigáció">
        <nav className="adm-sideNav">
          {groups.map((g) => {
            const here = g.items.some(([href, , , exact]) => (exact ? path === href : path.startsWith(href)));
            const closed = shut.includes(g.title) && !here; // ahol éppen vagy, azt nem lehet becsukni
            return (
              <div key={g.title} className={'adm-sideGroup' + (closed ? ' shut' : '')}>
                <button type="button" className="adm-sideLabel adm-sideToggle" aria-expanded={!closed} disabled={here} onClick={() => toggleGroup(g.title)}>
                  <span>{g.title}</span>{!here && <span className="adm-sideCaret" aria-hidden="true">▾</span>}
                </button>
                {!closed && g.items.map(([href, label, icon, exact]) => {
                  const on = exact ? path === href : path.startsWith(href);
                  return <NavLink key={href} href={href} className={'adm-sideLink' + (on ? ' on' : '')} current={on ? 'page' : undefined}><Icon name={icon} />{label}</NavLink>;
                })}
              </div>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
