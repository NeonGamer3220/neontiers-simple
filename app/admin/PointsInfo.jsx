'use client';
import { useEffect, useState } from 'react';

export default function PointsInfo({ rules, showPromote = false }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const key = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open]);

  return (
    <>
      <button type="button" className="adm-btn soft adm-infoBtn" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <span aria-hidden="true" className="adm-infoDot">i</span>Pontozás
      </button>
      {open && (
        <div className="adm-modalBg" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="adm-modal adm-pointsModal" role="dialog" aria-modal="true" aria-labelledby="adm-points-t">
            <h2 id="adm-points-t">Hogyan működik a pontozás?</h2>
            <p className="adm-muted">{showPromote ? 'Ha egy héten eléred a rangodhoz tartozó heti célt, kapsz egy promote (zöld) pontot. A heti pont minden hétfőn 00:00-kor nullázódik, a promote pontok megmaradnak.' : 'A heti pont minden hétfőn 00:00-kor nullázódik.'}</p>
            {rules.map((r) => (
              <div key={r.rank} className="adm-pointsRank">
                <h3>{r.label}</h3>
                <div className="adm-scroll">
                  <table className="adm-table">
                    <thead><tr><th>Tevékenység</th><th className="num">Pont</th></tr></thead>
                    <tbody>{r.lines.map(([name, pts]) => <tr key={name}><td>{name}</td><td className="num key">{pts > 0 ? '+' : ''}{pts}</td></tr>)}</tbody>
                  </table>
                </div>
                <p className="adm-note"><b>Heti cél:</b> {r.goal} pont.{showPromote && <> <b>{r.needed} promote pont</b> után részt vehetsz egy TGF-en (Discord ticket).</>}</p>
                {r.ticketNote && <p className="adm-note"><b>Ticket pont:</b> {r.ticketNote}</p>}
              </div>
            ))}
            <p className="adm-note">Ugyanaz a játékos + játékmód + művelet {rules[0]?.dedupeHours ?? 24} órán belül csak egyszer ér pontot.</p>
            <div className="adm-prow"><button type="button" className="adm-btn" autoFocus onClick={() => setOpen(false)}>Bezárás</button></div>
          </div>
        </div>
      )}
    </>
  );
}
