'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import DocBody from './DocBody';

const strip = (t) => String(t || '').toLowerCase();

export default function DocsBrowser({ groups }) {
  const [q, setQ] = useState('');
  const [group, setGroup] = useState('all');
  const [openSlug, setOpenSlug] = useState(null);

  const all = useMemo(() => groups.flatMap((g) => g.docs.map((d) => ({ ...d, groupKey: g.key, groupTitle: g.title }))), [groups]);
  const current = openSlug ? all.find((d) => d.slug === openSlug) : null;
  const idx = current ? all.findIndex((d) => d.slug === current.slug) : -1;

  const open = useCallback((slug) => {
    setOpenSlug(slug);
    if (slug) history.replaceState(null, '', `#${slug}`); else history.replaceState(null, '', window.location.pathname + window.location.search);
  }, []);

  // A #dokumentum-slug cím közvetlenül megnyitja a dokumentumot (pl. a profil oldalról érkező link).
  useEffect(() => {
    const go = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (id && all.some((d) => d.slug === id)) setOpenSlug(id);
    };
    go();
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, [all]);

  useEffect(() => {
    if (!current) return undefined;
    const key = (e) => { if (e.key === 'Escape') open(null); };
    document.addEventListener('keydown', key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = prev; };
  }, [current, open]);

  const needle = strip(q).trim();
  const shown = groups
    .filter((g) => group === 'all' || g.key === group)
    .map((g) => ({ ...g, docs: g.docs.filter((d) => !needle || strip(d.title).includes(needle) || strip(d.summary).includes(needle) || strip(d.text).includes(needle)) }))
    .filter((g) => g.docs.length);
  const count = shown.reduce((n, g) => n + g.docs.length, 0);
  const step = (dir) => { const n = all[idx + dir]; if (n) open(n.slug); };

  return (
    <>
      <section className="dk2-hero">
        <div className="dk2-heroTxt">
          <h1 className="adm-title">Dokumentumok</h1>
          <p className="adm-lead">Útmutatók a staff munkájához, csak azok, amelyek a te rangodnak szólnak.</p>
        </div>
        <div className="dk2-search">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
          <input className="adm-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Keresés a dokumentumok szövegében..." maxLength={60} aria-label="Keresés a dokumentumokban" />
        </div>
        {groups.length > 1 && (
          <div className="adm-chips">
            <button className={'adm-chip' + (group === 'all' ? ' on' : '')} onClick={() => setGroup('all')}>Mind ({all.length})</button>
            {groups.map((g) => <button key={g.key} className={'adm-chip' + (group === g.key ? ' on' : '')} onClick={() => setGroup(g.key)}>{g.title} ({g.docs.length})</button>)}
          </div>
        )}
      </section>

      {shown.map((g) => (
        <section key={g.key} className="dk2-group">
          <div className="dk2-gh"><h2>{g.title}</h2><p>{g.hint}</p></div>
          <div className="dk2-grid">
            {g.docs.map((d, i) => (
              <button key={d.slug} type="button" className="dk2-card" onClick={() => open(d.slug)}>
                <span className="dk2-num">{String(i + 1).padStart(2, '0')}</span>
                <span className="dk2-ct"><b>{d.title}</b><span>{d.summary}</span></span>
                <span className="dk2-go" aria-hidden="true">Olvasás →</span>
              </button>
            ))}
          </div>
        </section>
      ))}
      {count === 0 && <p className="adm-empty">Nincs a keresésnek megfelelő dokumentum.</p>}

      {current && (
        <div className="dk2-ov" onMouseDown={(e) => { if (e.target === e.currentTarget) open(null); }}>
          <article className="dk2-panel" role="dialog" aria-modal="true" aria-label={current.title}>
            <header className="dk2-ph">
              <div>
                <span className="dk2-tag">{current.groupTitle}</span>
                <h2>{current.title}</h2>
                <p>{current.summary}</p>
                {current.edited && <small>Utoljára szerkesztette: {current.edited}</small>}
              </div>
              <button type="button" className="dk2-x" onClick={() => open(null)} aria-label="Bezárás">✕</button>
            </header>
            <div className="dk2-pb"><DocBody text={current.text} /></div>
            <footer className="dk2-pf">
              <button type="button" className="adm-btn soft" disabled={idx <= 0} onClick={() => step(-1)}>← Előző</button>
              <button type="button" className="adm-btn soft" disabled={idx >= all.length - 1} onClick={() => step(1)}>Következő →</button>
            </footer>
          </article>
        </div>
      )}
    </>
  );
}
