'use client';
import Link from 'next/link';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Bust from './Bust';
import CopyLink from './CopyLink';
import GmIcon from './GmIcon';
import TierIcon from './TierIcon';
import TitleProgress from './TitleProgress';
import TitleTag from './TitleTag';
import { GAMEMODES, POINTS, fmtPoints, tierColor, titleOf } from '../lib/tiers';

const Ctx = createContext({ open: () => {} });
export const usePlayerPopup = () => useContext(Ctx);

const FOCUSABLE = 'a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"])';

// A kártya tartalma (a betöltéstől és a modáltól függetlenül, hogy külön is megjeleníthető legyen).
export function PlayerCard({ player, loading, failed, onClose, titleId }) {
  const loaded = Boolean(player.tiers);
  const title = player.points != null ? titleOf(player.points) : null;
  // a módok: az API részletes listája, vagy (régi / hiányos adatnál) a tierekből összerakott
  const modes = useMemo(() => {
    if (player.modes) return player.modes;
    if (!player.tiers) return [];
    return GAMEMODES.map((g) => ({ slug: g.slug, label: g.label, tier: player.tiers[g.slug] || null, points: POINTS[player.tiers[g.slug]] || 0 }));
  }, [player.modes, player.tiers]);
  const have = modes.filter((m) => m.tier).sort((a, b) => b.points - a.points || a.label.localeCompare(b.label));
  const without = modes.length - have.length;
  const best = have[0];
  return (
    <div className="pqCard" role="dialog" aria-modal="true" aria-labelledby={titleId} style={title ? { '--tc': title.color } : undefined}>
      <button type="button" className="pqClose" onClick={onClose} aria-label="Bezárás">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
      <div className="pqSide">
      <header className="pqHead">
        <div className="pqBust"><Bust id={player.uuid || player.name} size={128} width="96" height="96" /></div>
        <div className="pqWho">
          <h2 id={titleId} className="pqName">{player.name}</h2>
          <div className="pqChips">
            {player.points != null && <TitleTag points={player.points} />}
            {player.banned && <TierIcon tier="BANNED" size="md" />}
          </div>
        </div>
      </header>

      {player.points != null && (
        <div className="pqStats">
          <div><b>{player.rank ? `#${player.rank}` : '–'}</b><span>Ranglista</span></div>
          <div><b>{fmtPoints(player.points)}</b><span>Pont</span></div>
          <div><b>{loaded ? `${have.length}` : '–'}<em>/{GAMEMODES.length}</em></b><span>Játékmód</span></div>
        </div>
      )}
      {player.points != null && <TitleProgress points={player.points} compact />}

      <footer className="pqFoot">
        <Link className="pqBtn" href={`/jatekosok/${encodeURIComponent(player.name)}`} onClick={onClose}>Teljes profil</Link>
        <CopyLink name={player.name} className="pqCopy" label="Link" />
      </footer>
      </div>
      <div className="pqMain">
      {loaded ? (
        <>
          {best && (
            <div className="pqBest" style={{ '--c': tierColor(best.tier) }}>
              <GmIcon slug={best.slug} size={26} />
              <div><small>Legjobb eredmény</small><b>{best.label}</b></div>
              <TierIcon tier={best.tier} size="lg" />
            </div>
          )}
          {have.length > 1 ? (
            <ul className="pqModes">
              {have.slice(1).map((m) => (
                <li key={m.slug} style={{ '--c': tierColor(m.tier) }} title={m.rank ? `${m.label}: ${m.tier} · #${m.rank} / ${m.total} játékos` : `${m.label}: ${m.tier}`}>
                  <GmIcon slug={m.slug} size={20} /><span>{m.label}</span><TierIcon tier={m.tier} size="sm" />
                </li>
              ))}
            </ul>
          ) : have.length === 0 ? <p className="pqNote">Még egy játékmódban sincs tierje.</p> : null}
          {without > 0 && have.length > 0 && <p className="pqNone">{without} játékmódban még nincs tier.</p>}
        </>
      ) : failed ? <p className="pqNote">Nem sikerült betölteni a játékos adatait.</p> : (
        <div className="pqSk" aria-hidden="true"><i /><i /><i /></div>
      )}
      {loading && <span className="sr" role="status">Betöltés…</span>}

      </div>
    </div>
  );
}

export default function PlayerPopupProvider({ children }) {
  const [player, setPlayer] = useState(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const cardRef = useRef(null);
  const returnTo = useRef(null);

  const close = useCallback(() => setPlayer(null), []);
  const open = useCallback((p) => { returnTo.current = document.activeElement; setFailed(false); setPlayer(p); }, []);

  useEffect(() => {
    if (!player || player.tiers) { setLoading(false); return undefined; }
    let alive = true;
    setLoading(true);
    fetch(`/api/player/${encodeURIComponent(player.name)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => { if (alive) setPlayer((cur) => (cur && cur.name === player.name ? { ...cur, ...j } : cur)); })
      .catch(() => { if (alive) setFailed(true); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [player?.name, !!player?.tiers]);

  // Esc zár, a fókusz a pop-upban marad (Tab körbejár), bezáráskor visszakerül oda, ahonnan nyitották; a háttér nem görgethető.
  useEffect(() => {
    if (!player) return undefined;
    const key = (e) => {
      if (e.key === 'Escape') return close();
      if (e.key !== 'Tab' || !cardRef.current) return undefined;
      const items = [...cardRef.current.querySelectorAll(FOCUSABLE)];
      if (!items.length) return undefined;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      return undefined;
    };
    document.addEventListener('keydown', key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cardRef.current?.querySelector('.pqBtn')?.focus();
    const back = returnTo.current;
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = prev; back?.focus?.(); };
  }, [!!player, close]);

  const ctx = useMemo(() => ({ open }), [open]);
  return (
    <Ctx.Provider value={ctx}>
      {children}
      {player && (
        <div className="pqBg" onMouseDown={(e) => e.target === e.currentTarget && close()}>
          <div ref={cardRef} className="pqWrap"><PlayerCard player={player} loading={loading} failed={failed} onClose={close} titleId="pq-title" /></div>
        </div>
      )}
    </Ctx.Provider>
  );
}
