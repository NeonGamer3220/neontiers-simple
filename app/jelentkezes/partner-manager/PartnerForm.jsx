'use client';
import { useState } from 'react';
import { AGREEMENTS, AVAILABILITY, QUESTIONS } from '../../../lib/partnerForm';

export default function PartnerForm() {
  const [f, setF] = useState({ discord: '', mc: '', availability: [], availNote: '', answers: {}, agree: {}, website: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const set = (patch) => setF((p) => ({ ...p, ...patch }));
  const setAns = (id, v) => setF((p) => ({ ...p, answers: { ...p.answers, [id]: v } }));
  const setAgree = (id, v) => setF((p) => ({ ...p, agree: { ...p.agree, [id]: v } }));
  const allAgreed = AGREEMENTS.every((a) => f.agree[a.id]);
  const toggle = (a) => set({ availability: f.availability.includes(a) ? f.availability.filter((x) => x !== a) : [...f.availability, a] });

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try {
      const r = await fetch('/api/jelentkezes/partner-manager', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Nem sikerült beküldeni.');
      setDone(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (x) { setError(x.message); } finally { setBusy(false); }
  }

  if (done) {
    return (
      <section className="pfCard pfDone">
        <h2>Köszönjük a jelentkezést! 🎉</h2>
        <p>A jelentkezésed megérkezett. A staff átnézi, és Discordon fogunk felvenni veled a kapcsolatot, ezért figyeld az üzeneteidet.</p>
      </section>
    );
  }

  return (
    <form className="pfForm" onSubmit={submit}>
      <section className="pfCard">
        <h2><span className="pfNum">1</span>Kapcsolat</h2>
        <label className="pfField"><span>Discord neved <i>*</i></span>
          <input value={f.discord} onChange={(e) => set({ discord: e.target.value })} maxLength={40} placeholder="pl. neon123" required />
        </label>
        <label className="pfField"><span>Minecraft neved <i>*</i></span>
          <input value={f.mc} onChange={(e) => set({ mc: e.target.value })} maxLength={16} placeholder="pl. Steve" required />
        </label>
      </section>

      <section className="pfCard">
        <h2><span className="pfNum">2</span>Elérhetőség</h2>
        <div className="pfField">
          <span>Mikor vagy általában elérhető? <i>*</i> <em>(többet is bejelölhetsz)</em></span>
          <div className="pfChips">
            {AVAILABILITY.map((a) => (
              <label key={a} className={'pfChip' + (f.availability.includes(a) ? ' on' : '')}>
                <input type="checkbox" checked={f.availability.includes(a)} onChange={() => toggle(a)} />{a}
              </label>
            ))}
          </div>
        </div>
        <label className="pfField"><span>Pontosabb időpontok <em>(nem kötelező)</em></span>
          <input value={f.availNote} onChange={(e) => set({ availNote: e.target.value })} maxLength={300} placeholder="pl. hétköznap 15–18 óra között, hétvégén bármikor" />
        </label>
      </section>

      <section className="pfCard">
        <h2><span className="pfNum">3</span>Kérdések</h2>
        {QUESTIONS.map((q) => (
          <div className="pfField" key={q.id}>
            <span>{q.label} {!q.optional && <i>*</i>}</span>
            {q.type === 'textarea' && <>
              <textarea rows={4} value={f.answers[q.id] || ''} onChange={(e) => setAns(q.id, e.target.value)} maxLength={q.max || 1000} placeholder={q.placeholder || ''} />
              <small className="pfCount">{(f.answers[q.id] || '').length}/{q.max || 1000}{q.min ? ` · legalább ${q.min} karakter` : ''}</small>
            </>}
            {q.type === 'text' && <input className={q.short ? 'short' : ''} value={f.answers[q.id] || ''} onChange={(e) => setAns(q.id, e.target.value)} maxLength={q.max || 100} placeholder={q.placeholder || ''} inputMode={q.id === 'age' ? 'numeric' : undefined} />}
            {q.type === 'select' && (
              <select value={f.answers[q.id] || ''} onChange={(e) => setAns(q.id, e.target.value)}>
                <option value="">Válassz…</option>
                {q.options.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            )}
            {q.type === 'radio' && (
              <div className="pfChips">
                {q.options.map((o) => (
                  <label key={o} className={'pfChip' + (f.answers[q.id] === o ? ' on' : '')}>
                    <input type="radio" name={q.id} checked={f.answers[q.id] === o} onChange={() => setAns(q.id, o)} />{o}
                  </label>
                ))}
              </div>
            )}
          </div>
        ))}
      </section>

      <section className="pfCard pfAgree">
        <h2><span className="pfNum">4</span>Nyilatkozatok</h2>
        {AGREEMENTS.map((a) => (
          <label key={a.id} className={'pfCheck' + (f.agree[a.id] ? ' on' : '')}>
            <input type="checkbox" checked={Boolean(f.agree[a.id])} onChange={(e) => setAgree(a.id, e.target.checked)} />
            <span className="pfBox" aria-hidden="true">✓</span>
            <span>{a.text} <i>*</i>{a.link && <> <a href={a.link.href} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>{a.link.label} ↗</a></>}</span>
          </label>
        ))}
      </section>

      <input className="pfHp" tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" value={f.website} onChange={(e) => set({ website: e.target.value })} />
      {error && <p className="pfErr" role="alert">{error}</p>}
      <button className="pfSubmit" type="submit" disabled={busy || !allAgreed}>{busy ? 'Küldés…' : 'Jelentkezés beküldése'}</button>
    </form>
  );
}
