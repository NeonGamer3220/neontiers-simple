'use client';
import { useCallback, useEffect, useState } from 'react';

const MAX_WARNS = 5;
const fmtFull = (iso) => (iso ? new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'medium', timeStyle: 'short' }) : '–');

export default function WarnModal({ target, confirm, onClose, onChanged }) {
  const tester = Boolean(target.discord_id);
  const query = tester ? `discord_id=${encodeURIComponent(target.discord_id)}` : `username=${encodeURIComponent(target.username)}`;
  const [list, setList] = useState(null);
  const [kind, setKind] = useState('');
  const [reason, setReason] = useState('');
  const [suggestion, setSuggestion] = useState('');
  const [months, setMonths] = useState(2);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const loadList = useCallback(async () => {
    const r = await fetch(`/api/admin/warnings?${query}`, { cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setList([]); return setMsg({ ok: false, text: j.error || 'Hiba a betöltésnél.' }); }
    setList(j.warnings);
  }, [query]);
  useEffect(() => { loadList(); }, [loadList]);

  const isActive = (w) => w.kind === 'warn' && w.expires_at && new Date(w.expires_at).getTime() > Date.now();
  const active = (list || []).filter(isActive).length;
  const next = active + 1;

  const submit = async () => {
    setBusy(true); setMsg(null);
    const r = await fetch('/api/admin/warnings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'create', ...(tester ? { scope: 'tester', discord_id: target.discord_id, name: target.name } : { username: target.username }), kind, reason, suggestion, months }) })
      .then(async (x) => ({ ok: x.ok, ...(await x.json().catch(() => ({}))) }));
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error || 'Hiba.' });
    setMsg(r.discord === false
      ? { ok: false, text: `A figyelmeztetés elmentve, de a Discordra nem ment ki: ${r.discordError}` }
      : { ok: true, text: kind === 'verbal' ? 'Szóbeli figyelmeztetés kiküldve.' : `Figyelmeztetés (${r.n}/${r.max}) kiküldve.` });
    setKind(''); setReason(''); setSuggestion('');
    await loadList(); onChanged?.();
  };
  const del = async (w) => {
    if (!(await confirm({ title: 'Figyelmeztetés törlése', message: 'A figyelmeztetés törlődik a weboldalról és nem számít bele az X/5-be. A Discordra már kiküldött üzenet nem törlődik.', confirmLabel: 'Törlés' }))) return;
    const r = await fetch('/api/admin/warnings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'delete', id: w.id, ...(tester ? { scope: 'tester' } : {}) }) })
      .then(async (x) => ({ ok: x.ok, ...(await x.json().catch(() => ({}))) }));
    setMsg(r.ok ? { ok: true, text: 'Figyelmeztetés törölve.' } : { ok: false, text: r.error || 'Hiba.' });
    if (r.ok) { await loadList(); onChanged?.(); }
  };

  return (
    <div className="adm-modalBg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="adm-modal wn">
        <h2>Figyelmeztetés · {target.label}</h2>
        <p className="adm-muted">Aktív figyelmeztetések: <b>{active}/{MAX_WARNS}</b>{active >= MAX_WARNS ? ' – elérte a határt!' : ''}. A kiküldött üzenet a Discord figyelmeztetések csatornába kerül.</p>

        <div className="wn-opts">
          <button type="button" className={'wn-opt yellow' + (kind === 'verbal' ? ' sel' : '')} onClick={() => setKind('verbal')}>
            <b>Szóbeli figyelmeztetés!</b><span>Nem kerül figyelmeztetési pont beszámításra</span>
          </button>
          <button type="button" className={'wn-opt red' + (kind === 'warn' ? ' sel' : '')} onClick={() => setKind('warn')}>
            <b>Figyelmeztetés {next}/{MAX_WARNS}</b><span>Beleszámít az 5 figyelmeztetésbe</span>
          </button>
        </div>

        {kind && (
          <>
            <label className="adm-label">Indok</label>
            <textarea className="adm-input" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="Miért kapja a figyelmeztetést?" />
            <label className="adm-label">Javaslat</label>
            <textarea className="adm-input" style={{ minHeight: 64 }} value={suggestion} onChange={(e) => setSuggestion(e.target.value)} maxLength={500} placeholder="Mit javasolsz, hogyan javítson rajta? (nem kötelező)" />
            {kind === 'warn' && (
              <>
                <label className="adm-label">Lejárat</label>
                <select className="adm-input" value={months} onChange={(e) => setMonths(Number(e.target.value))}>
                  {[1, 2, 3, 6].map((m) => <option key={m} value={m}>{m} hónap múlva</option>)}
                </select>
              </>
            )}
          </>
        )}
        {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'} style={{ marginTop: 14 }}>{msg.text}</p>}
        <div className="adm-prow">
          <button className="adm-btn soft" onClick={onClose}>Bezárás</button>
          <button className={'adm-btn ' + (kind === 'warn' ? 'danger' : 'warn')} disabled={busy || !kind || reason.trim().length < 3} onClick={submit}>{busy ? 'Küldés…' : 'Figyelmeztetés kiküldése'}</button>
        </div>

        <h3 className="adm-h" style={{ marginTop: 26 }}>Előzmények</h3>
        {!list ? <p className="adm-empty">Betöltés...</p> : list.length === 0 ? <p className="adm-muted">Még nincs figyelmeztetés.</p> : (
          <div className="wn-list">
            {list.map((w) => (
              <div key={w.id} className={'wn-item ' + (w.kind === 'verbal' ? 'yellow' : isActive(w) ? 'red' : 'old')}>
                <div className="wn-head">
                  <b>{w.kind === 'verbal' ? 'Szóbeli figyelmeztetés' : isActive(w) ? 'Figyelmeztetés' : 'Figyelmeztetés (lejárt)'}</b>
                  <span className="adm-muted">{fmtFull(w.created_at)} · {w.issued_by}</span>
                  <button className="adm-btn soft" style={{ marginLeft: 'auto', padding: '5px 12px', fontSize: 12 }} onClick={() => del(w)}>Törlés</button>
                </div>
                <p><b>Indok:</b> {w.reason}</p>
                {w.suggestion && <p><b>Javaslat:</b> {w.suggestion}</p>}
                {w.kind === 'warn' && <p className="adm-muted">Lejár: {fmtFull(w.expires_at)}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
