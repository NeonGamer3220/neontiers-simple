'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import TierBadge from './TierBadge';
import TierIcon from './TierIcon';
import TitleTag from './TitleTag';
import WalkingBust from './WalkingBust';
import { usePlayerPopup } from './PlayerPopup';
import { useQuery } from './useQuery';
import { GAMEMODES, POINTS, fmtPoints } from '../lib/tiers';

const STEP = 40;

// 3D játékos: csak akkor épül fel, amikor a sor a képernyő közelébe ér (sok sornál így marad gyors a lista).
function Walk3D({ id }) {
  const ref = useRef(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') return setOn(true);
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) { setOn(true); io.disconnect(); } }, { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <span ref={ref} className="skinWalk">{on && <WalkingBust id={id} size={62} />}</span>;
}

export default function Board({ players }) {
  const q = useQuery().trim().toLowerCase();
  const [count, setCount] = useState(STEP);
  const sentinel = useRef(null);
  const { open } = usePlayerPopup();

  const list = useMemo(() => {
    let n = 0;
    const l = players.map((p) => ({ p, pos: ++n }));
    return q ? l.filter(({ p }) => p.name.toLowerCase().includes(q)) : l;
  }, [players, q]);

  useEffect(() => setCount(STEP), [q]);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && setCount((c) => c + STEP), { rootMargin: '400px' });
    io.observe(el);
    return () => io.disconnect();
  }, [list.length]);

  return (
    <section>
      <div className="head">
        <span>#</span><span /><span>Játékos</span>
        <span>Tierek</span>
      </div>
      {list.slice(0, count).map(({ p, pos }, i) => (
        <button key={p.name} type="button" onClick={() => open({ ...p, rank: pos })} className={'row' + (pos && pos <= 3 ? ` top${pos}` : '') + (p.banned ? ' isBanned' : '')}>
          <span className="pos"><i>{pos}</i></span>
          <Walk3D id={p.uuid || p.name} />
          <span className="who"><span className="name">{p.name}{p.banned && <> <TierIcon tier="BANNED" size="sm" /></>}</span><span className="pts">{fmtPoints(p.points)} pont <TitleTag points={p.points} /></span></span>
          <span className="tiers">
            {GAMEMODES.filter((g) => p.tiers[g.slug])
              .sort((a, b) => POINTS[p.tiers[b.slug]] - POINTS[p.tiers[a.slug]])
              .map((g) => <TierBadge key={g.slug} gm={g} tier={p.tiers[g.slug]} />)}
            {GAMEMODES.filter((g) => !p.tiers[g.slug]).map((g) => <TierBadge key={g.slug} gm={g} tier={null} />)}
          </span>
        </button>
      ))}
      {list.length === 0 && <p className="none">Nincs találat.</p>}
      <div ref={sentinel} style={{ height: 1 }} aria-hidden="true" />
    </section>
  );
}
