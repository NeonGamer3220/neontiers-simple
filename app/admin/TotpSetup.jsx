'use client';
import { useState } from 'react';

const post = async (body) => {
  const r = await fetch('/api/admin/totp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { ok: r.ok, ...(await r.json().catch(() => ({}))) };
};

// 6 jegyű kód (hitelesítő app) beállítása: titok megjelenítése + megerősítés egy első kóddal.
export default function TotpSetup({ onDone, label = '6 jegyű kód beállítása (hitelesítő app)', soft = true }) {
  const [info, setInfo] = useState(null);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true); setMsg('');
    const j = await post({ action: 'start' });
    setBusy(false);
    if (!j.ok) return setMsg(j.error || 'Hiba.');
    setInfo(j);
  };
  const confirm = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg('');
    const j = await post({ action: 'confirm', code });
    setBusy(false);
    if (!j.ok) return setMsg(j.error || 'Hiba.');
    setInfo(null); setCode('');
    onDone?.();
  };

  if (!info) {
    return (
      <>
        {msg && <p className="adm-err">{msg}</p>}
        <button className={'adm-btn' + (soft ? ' soft' : '')} type="button" onClick={start} disabled={busy}>{busy ? 'Egy pillanat...' : label}</button>
      </>
    );
  }
  return (
    <form onSubmit={confirm} className="adm-totp">
      <p className="adm-loginSub">1. Nyiss meg egy hitelesítő appot (Google Authenticator, Microsoft Authenticator, Authy, 1Password, Aegis...), és adj hozzá új fiókot ezzel a kulccsal (időalapú / „time-based”):</p>
      <p className="adm-devCode" style={{ userSelect: 'all', wordBreak: 'break-all' }}><b>{info.secret}</b></p>
      <p className="adm-loginSub"><a href={info.uri} className="dk-back">Megnyitás a telefonos appban</a> (ha ezen a telefonon vagy)</p>
      <label className="adm-label" htmlFor="adm-totp-c">2. Az app által mutatott 6 jegyű kód</label>
      <input id="adm-totp-c" className="adm-input" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ''))} placeholder="123456" autoFocus />
      {msg && <p className="adm-err">{msg}</p>}
      <button className="adm-btn" type="submit" disabled={busy || code.replace(/\s/g, '').length !== 6}>{busy ? 'Ellenőrzés...' : 'Megerősítés'}</button>
      <button className="adm-btn soft" type="button" style={{ marginTop: 10 }} onClick={() => { setInfo(null); setCode(''); setMsg(''); }} disabled={busy}>Mégse</button>
    </form>
  );
}
