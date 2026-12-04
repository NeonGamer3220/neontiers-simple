'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useConfirm } from '../Confirm';
import { postPanel } from './post';

const RANKS = [['tester', 'Teszter'], ['regulator', 'Regulátor']];
const RULES = [['goal', 'Heti cél (pont)'], ['test', 'Teszt'], ['kiiras', 'Kiírás (LT5–LT3)'], ['kiirasHigh', 'Kiírás (HT3 és fölötte)'], ['ticket', 'Jól kezelt ticket'], ['partner', 'Jól kezelt partnerségi ticket']];

export default function PointsSettings({ initial, custom }) {
  const router = useRouter();
  const [confirm, confirmEl] = useConfirm();
  const [s, setS] = useState(() => JSON.parse(JSON.stringify(initial)));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const setRank = (rank, k, v) => setS((x) => ({ ...x, ranks: { ...x.ranks, [rank]: { ...x.ranks[rank], [k]: v } } }));
  const setTop = (k, v) => setS((x) => ({ ...x, [k]: v }));
  const setTicket = (k, v) => setS((x) => ({ ...x, ticket: { ...x.ticket, [k]: v } }));

  const run = async (body, okText) => {
    setBusy(true); setMsg(null);
    const r = await postPanel(body);
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setMsg({ ok: true, text: okText });
    router.refresh();
  };
  const reset = async () => {
    if (!(await confirm({ title: 'Visszaállítás az alapértékekre?', message: 'Minden pontrendszer-beállítás visszaáll a kódban megadott alapértékekre.', confirmLabel: 'Visszaállítás' }))) return;
    await run({ action: 'points_reset' }, 'Visszaállítva az alapértékekre.');
    window.location.reload();
  };

  return (
    <section className="adm-card">
      {confirmEl}
      <h2 className="adm-h">Pontrendszer beállításai</h2>
      <p className="adm-muted">A heti célok és a pontértékek azonnal érvényesek a ranglistákon és a pontozás leírásában. A már kapott promote pontokat nem érinti, de a heti pontok (és az ebből járó promote pontok) az új szabályok szerint számolódnak újra.{custom && ' Jelenleg módosított értékek vannak érvényben.'}</p>
      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'} style={{ marginTop: 14 }}>{msg.text}</p>}
      <form onSubmit={(e) => { e.preventDefault(); run({ action: 'points', settings: s }, 'A pontrendszer beállításai elmentve.'); }}>
        <div className="adm-scroll" style={{ marginTop: 14 }}>
          <table className="adm-table adm-setTable">
            <thead><tr><th>Szabály</th>{RANKS.map(([, l]) => <th key={l} className="num">{l}</th>)}</tr></thead>
            <tbody>
              {RULES.map(([k, label]) => (
                <tr key={k}><td>{label}</td>{RANKS.map(([rank]) => <td key={rank} className="num"><input className="adm-input adm-numIn" inputMode="decimal" value={s.ranks[rank][k]} onChange={(e) => setRank(rank, k, e.target.value)} aria-label={`${label} (${rank})`} /></td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="adm-ctlForm" style={{ borderTop: 0, paddingTop: 6 }}>
          <label>Promote pont a TGF-hez<input className="adm-input" inputMode="numeric" value={s.promoteNeeded} onChange={(e) => setTop('promoteNeeded', e.target.value)} /></label>
          <label>Figyelmeztetés levonása<input className="adm-input" inputMode="decimal" value={s.warnPenalty} onChange={(e) => setTop('warnPenalty', e.target.value)} /></label>
          <label>Duplikáció-védelem (óra)<input className="adm-input" inputMode="numeric" value={s.dedupeHours} onChange={(e) => setTop('dedupeHours', e.target.value)} /></label>
          <label>Ticket: min. üzenet<input className="adm-input" inputMode="numeric" value={s.ticket.minMessages} onChange={(e) => setTicket('minMessages', e.target.value)} /></label>
          <label>Ticket: min. perc<input className="adm-input" inputMode="numeric" value={s.ticket.minMinutes} onChange={(e) => setTicket('minMinutes', e.target.value)} /></label>
          <label>Pontgyűjtés kezdete<input className="adm-input" type="date" value={s.startsAt} onChange={(e) => setTop('startsAt', e.target.value)} /></label>
        </div>
        <div className="adm-prow" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
          <button type="submit" className="adm-btn" disabled={busy}>Mentés</button>
          <button type="button" className="adm-btn soft" disabled={busy} onClick={reset}>Alapértékek</button>
        </div>
      </form>
    </section>
  );
}
