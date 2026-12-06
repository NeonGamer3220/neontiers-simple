'use client';
import { useMemo } from 'react';
import { useQuery } from './useQuery';
import { tierColor } from '../lib/tiers';
import { TIER_ICONS } from './tierIcons';
import Bust from './Bust';
import { usePlayerPopup } from './PlayerPopup';
import TierIcon from './TierIcon';

const COLS = [
  { n: 1, accent: '#d5b355', icon: TIER_ICONS[1] },
  { n: 2, accent: '#a4b3c7', icon: TIER_ICONS[2] },
  { n: 3, accent: '#dd8849', icon: TIER_ICONS[3] },
  { n: 4, accent: '#b7aadf' },
  { n: 5, accent: '#6f6389' },
];

export default function TierColumns({ players }) {
  const q = useQuery().trim().toLowerCase();
  const { open } = usePlayerPopup();
  const cols = useMemo(() => {
    const list = q ? players.filter((p) => p.name.toLowerCase().includes(q)) : players;
    return COLS.map((c) => ({ ...c, list: list.filter((p) => p.tier.replace(/^R/, '').slice(2) === String(c.n)) }));
  }, [players, q]);

  return (
    <div className="modeBoard">
      {cols.map((c) => (
        <section key={c.n} className="modeTierColumn" style={{ '--ca': c.accent, '--cs': c.accent + '38' }}>
          <header className="modeTierHead">
            {c.icon && <img src={c.icon} alt="" width="22" height="22" />}
            <span>Tier {c.n}</span>
          </header>
          <div className="modeTierList">
            {c.list.length ? c.list.map((p) => {
              const col = tierColor(p.tier);
              return (
                <button key={p.name} type="button" onClick={() => open({ name: p.name, uuid: p.uuid })} className="modeTierPlayer" style={{ '--pa': col }}>
                  <Bust className="modeTierSkin" id={p.uuid || p.name} size={64} width="38" height="38" loading="lazy" />
                  <span className="modeTierName">{p.name}</span>
                  <TierIcon tier={p.tier} size="sm" />
                </button>
              );
            }) : <div className="emptyTierList">Nincs játékos</div>}
          </div>
        </section>
      ))}
    </div>
  );
}
