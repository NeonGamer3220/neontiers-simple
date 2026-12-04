'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { confirmWithPasskey, passkeyError, passkeySupported } from './passkey-client';

// Megerősítő ablak érzékeny műveletekhez: passkey VAGY a hitelesítő app 6 jegyű kódja.
// const [reauth, reauthEl] = useReauth();  ...  const confirm = await reauth({ title, message });  // null, ha megszakította
export function useReauth() {
  const [opts, setOpts] = useState(null);
  const [methods, setMethods] = useState(null);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const resolver = useRef(null);

  const close = useCallback((v) => { resolver.current?.(v); resolver.current = null; setOpts(null); setMethods(null); setCode(''); setMsg(''); setBusy(false); }, []);
  const ask = useCallback((o = {}) => new Promise((resolve) => {
    resolver.current?.(null);
    resolver.current = resolve;
    setOpts(o); setMethods(null); setCode(''); setMsg('');
    fetch('/api/admin/confirm', { cache: 'no-store' })
      .then(async (r) => ({ ok: r.ok, ...(await r.json().catch(() => ({}))) }))
      .then((j) => (j.ok ? setMethods({ passkey: j.passkey, totp: j.totp }) : setMsg(j.error || 'Nem sikerült betölteni a megerősítési módokat.')))
      .catch(() => setMsg('Nem sikerült betölteni a megerősítési módokat.'));
  }), []);

  useEffect(() => {
    if (!opts) return undefined;
    const key = (e) => { if (e.key === 'Escape') close(null); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [opts, close]);

  const runPasskey = async () => {
    setBusy(true); setMsg('');
    try { close(await confirmWithPasskey()); } catch (e) { setMsg(passkeyError(e)); setBusy(false); }
  };
  const runCode = () => {
    const c = code.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(c)) return setMsg('Add meg a hitelesítő app aktuális 6 jegyű kódját.');
    close({ type: 'totp', code: c });
  };

  const el = opts ? (
    <div className="adm-modalBg" style={{ zIndex: 200 }} onMouseDown={(e) => e.target === e.currentTarget && close(null)}>
      <div className="adm-modal adm-reauth" role="dialog" aria-modal="true" aria-label="Megerősítés">
        <h2>{opts.title || 'Megerősítés'}</h2>
        <p className="adm-muted">{opts.message || 'A művelet megerősítéséhez használd a passkey-edet vagy a hitelesítő app 6 jegyű kódját.'}</p>
        {!methods && !msg && <p className="adm-muted">Betöltés...</p>}
        {methods?.totp && (
          <div>
            <label className="adm-label" htmlFor="adm-reauth-code">6 jegyű kód</label>
            <input id="adm-reauth-code" className="adm-input" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="123 456" autoFocus value={code}
              onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && runCode()} />
          </div>
        )}
        {msg && <p className="adm-err" style={{ marginTop: 12 }}>{msg}</p>}
        <div className="adm-prow">
          <button type="button" className="adm-btn soft" onClick={() => close(null)}>Mégse</button>
          {methods?.passkey && <button type="button" className={'adm-btn' + (methods.totp ? ' soft' : '')} disabled={busy || !passkeySupported()} onClick={runPasskey}>{busy ? 'Várakozás...' : 'Megerősítés passkey-jel'}</button>}
          {methods?.totp && <button type="button" className="adm-btn" onClick={runCode}>Megerősítés kóddal</button>}
        </div>
      </div>
    </div>
  ) : null;
  return [ask, el];
}
