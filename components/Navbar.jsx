'use client';
import Bust from './Bust';
import { usePlayerPopup } from './PlayerPopup';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fmtPoints } from '../lib/tiers';
import { notifyQuery, useQuery } from './useQuery';

const Home = () => <svg className="navLinkIcon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3.2 3.8 9.8a1 1 0 0 0-.38.78V20a1 1 0 0 0 1 1h5.1a1 1 0 0 0 1-1v-4.8h3V20a1 1 0 0 0 1 1h5.08a1 1 0 0 0 1-1v-9.42a1 1 0 0 0-.37-.78L12 3.2Z" /></svg>;
const Doc = () => <svg className="navLinkIcon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 2a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6H6Zm7 1.5L18.5 9H13V3.5ZM7 12h10v1.5H7V12Zm0 4h10v1.5H7V16Zm0-8h4v1.5H7V8Z" /></svg>;
const Cup = () => <svg className="navLinkIcon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.9V17h3v2H8v-2h3v-2.1A5 5 0 0 1 8.3 12H8a4 4 0 0 1-4-4V5h3V3Zm-1 4v1a2 2 0 0 0 1.2 1.8A8 8 0 0 1 7 7H6Zm12 0h-1a8 8 0 0 1-.2 2.8A2 2 0 0 0 18 8V7Z" /></svg>;

export default function Navbar() {
  const router = useRouter();
  const { open } = usePlayerPopup();
  const path = usePathname();
  const urlQ = useQuery();
  const [players, setPlayers] = useState([]);
  const loaded = useRef(false);
  const input = useRef(null);
  const wrap = useRef(null);
  const [query, setQuery] = useState('');
  const [focus, setFocus] = useState(false);

  useEffect(() => setQuery(urlQ), [urlQ]);

  const loadPlayers = () => {
    if (loaded.current) return;
    loaded.current = true;
    fetch('/api/players').then((r) => r.json()).then((rows) => setPlayers(rows.map(([name, uuid, points]) => ({ name, uuid, points })))).catch(() => { loaded.current = false; });
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    const onDown = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setFocus(false); };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => { window.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown); };
  }, []);

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? players.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 6) : [];
  }, [query, players]);

  const submit = (e) => {
    e.preventDefault();
    const v = query.trim();
    setFocus(false);
    const url = v ? `/?q=${encodeURIComponent(v)}` : '/';
    if (path === '/') { window.history.pushState(null, '', url); notifyQuery(); }
    else router.push(url);
  };

  return (
    <header className="navbar">
      <nav className="navInner">
        <Link href="/" className="navLogo" aria-label="NeonTiers főoldal">
          <img src="/logo.png" alt="" fetchPriority="high" decoding="async" onError={(e) => (e.currentTarget.style.display = 'none')} />
          <span><span className="r">Neon</span><span className="g">Tiers</span></span>
        </Link>
        <ul className="navLinks">
          <li><Link className={'navLink' + (path === '/' ? ' active' : '')} href="/"><Home /><span className="navLinkText">Főoldal</span></Link></li>
          <li><Link className={'navLink' + (path?.startsWith('/tournament') ? ' active' : '')} href="/tournament"><Cup /><span className="navLinkText">Tournament</span></Link></li>
          <li><Link className={'navLink' + (path?.startsWith('/dokumentumok') ? ' active' : '')} href="/dokumentumok"><Doc /><span className="navLinkText">Dokumentumok</span></Link></li>
        </ul>
        <div className="searchWrap" ref={wrap}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M10 18a7.952 7.952 0 0 0 4.897-1.688l4.396 4.396 1.414-1.414-4.396-4.396A7.952 7.952 0 0 0 18 10c0-4.411-3.589-8-8-8s-8 3.589-8 8 3.589 8 8 8zm0-14c3.309 0 6 2.691 6 6s-2.691 6-6 6-6-2.691-6-6 2.691-6 6-6z" /></svg>
          <form onSubmit={submit}>
            <input ref={input} className="searchInput" value={query} onChange={(e) => setQuery(e.target.value)} onFocus={() => { setFocus(true); loadPlayers(); }}
                   placeholder="Játékos keresése..." maxLength={32} spellCheck={false} autoComplete="off" aria-label="Játékos keresése" />
          </form>
          <kbd className="searchKbd">/</kbd>
          {focus && suggestions.length > 0 && (
            <div className="searchDropdown">
              {suggestions.map((p) => (
                <button key={p.name} type="button" className="searchDropdownItem" onClick={() => { setFocus(false); open({ name: p.name, uuid: p.uuid, points: p.points }); }}>
                  <Bust id={p.uuid || p.name} size={64} width="22" height="22" />
                  <span>{p.name}</span><span className="searchDropdownPoints">{fmtPoints(p.points)} pont</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </nav>
    </header>
  );
}
