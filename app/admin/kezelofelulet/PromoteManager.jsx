'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { postPanel } from './post';

const fmt = (iso) => new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'medium', timeStyle: 'short' });

export default function PromoteManager({ staff, recent }) {
  const router = useRouter();
  const [who, setWho] = useState('');
  const [delta, setDelta] = useState('1');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const d = Number(delta);
  const ok = who && Number.isInteger(d) && d !== 0 && Math.abs(d) <= 20 && reason.trim().length >= 3;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const r = await postPanel({ action: 'promote_add', discord_id: who, delta: d, reason });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setMsg({ ok: true, text: 'A promote pont módosítás rögzítve.' });
    setReason(''); router.refresh();
  };

  return (
    <section className="adm-card">
      <h2 className="adm-h">Kézi promote pont</h2>
      <p className="adm-muted">Jóváírás (+) vagy levonás (−) egy staff tagnak, pl. jutalom, vagy TGF lezárása után a nullázás (−5). A módosítás a heti pontokból járó promote pontokhoz adódik hozzá.</p>
      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'} style={{ marginTop: 14 }}>{msg.text}</p>}
      <form className="adm-ctlForm" onSubmit={submit}>
        <label className="grow">Staff tag
          <select className="adm-input" value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">Válassz...</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.name}{s.tag ? ` (${s.tag})` : ''}</option>)}
          </select>
        </label>
        <label>Módosítás<input className="adm-input" inputMode="numeric" value={delta} onChange={(e) => setDelta(e.target.value)} aria-invalid={!Number.isInteger(d) || d === 0} /></label>
        <label className="grow">Indok<input className="adm-input" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="Pl. kiemelkedő munka, TGF lezárva" /></label>
        <button type="submit" className="adm-btn" disabled={busy || !ok}>Rögzítés</button>
      </form>
      {recent.length > 0 && (
        <div className="adm-scroll" style={{ marginTop: 18 }}>
          <table className="adm-table">
            <thead><tr><th>Mikor</th><th>Staff tag</th><th className="num">Módosítás</th><th>Indok</th><th>Rögzítette</th></tr></thead>
            <tbody>{recent.map((r) => (
              <tr key={r.id}><td>{fmt(r.created_at)}</td><td>{r.name}</td><td className="num key" style={{ color: r.delta > 0 ? 'var(--t-green)' : 'var(--t-red)' }}>{r.delta > 0 ? '+' : ''}{r.delta}</td><td>{r.reason}</td><td>{r.created_by || '-'}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}
