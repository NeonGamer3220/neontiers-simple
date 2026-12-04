'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Logo from './Logo';
import { clearData } from './dataCache';
import MaintenanceNotice from './MaintenanceNotice';
import { loginWithPasskey, passkeyError, passkeySupported, registerPasskey } from './passkey-client';

export default function LoginForm({ notice = null }) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [devCode, setDevCode] = useState('');
  const [devNote, setDevNote] = useState('');
  const [user, setUser] = useState('');
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  const [methods, setMethods] = useState({ passkey: true, totp: false });
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const auto = useRef(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    const r = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, password: pw }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setMsg(j.error || 'Hiba.');
    setPw('');
    if (j.device) { setDevCode(j.code || ''); setDevNote(''); setStep('device'); }
    else if (j.passkey || j.totp) { goSecond(j); } else router.refresh();
  };

  const goSecond = (j) => { auto.current = false; setCode(''); setMethods({ passkey: Boolean(j.passkey), totp: Boolean(j.totp) }); setStep(2); };

  useEffect(() => {
    if (step !== 'device') return undefined;
    let alive = true;
    const tick = async () => {
      try {
        const r = await fetch('/api/admin/device/status', { cache: 'no-store' });
        const j = await r.json().catch(() => ({}));
        if (!alive) return;
        if (!r.ok) { setMsg(j.error || 'Hiba.'); setStep(1); return; }
        if (j.status === 'pending') {
          if (j.code) setDevCode(j.code);
          setDevNote(j.notifyError || (j.notified ? (j.via === 'channel' ? 'Az értesítés a stáb Discord csatornájába ment, egy admin hagyhatja jóvá.' : 'Az értesítés privát üzenetben megérkezett a Discordodra.') : 'Az értesítés küldése folyamatban…'));
          return;
        }
        if (j.passkey || j.totp) goSecond(j); else router.refresh();
      } catch {}
    };
    const id = setInterval(tick, 2500);
    tick();
    return () => { alive = false; clearInterval(id); };
  }, [step]);

  const passkey = async (otherDevice = false) => {
    setBusy(true);
    setMsg('');
    try {
      await loginWithPasskey({ otherDevice });
      router.refresh();
    } catch (e) {
      setMsg(passkeyError(e));
      setBusy(false);
    }
  };

  const submitCode = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    const r = await fetch('/api/admin/totp/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setMsg(j.error || 'Hiba.'); setCode(''); setBusy(false); return; }
    router.refresh();
  };

  const addDevice = async () => {
    setBusy(true);
    setMsg('');
    try {
      await registerPasskey('', { platform: true });
      router.refresh();
    } catch (e) {
      setMsg(passkeyError(e));
      setBusy(false);
    }
  };

  useEffect(() => {
    if (step === 2 && methods.passkey && !auto.current && passkeySupported()) { auto.current = true; passkey(false); }
  }, [step, methods.passkey]);

  const back = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    clearData();
    setStep(1); setMsg(''); setBusy(false);
  };

  return (
    <div className="adm-loginPage">
      {step === 1 ? (
        <form className="adm-loginCard" onSubmit={submit}>
          {notice && <MaintenanceNotice {...notice} />}
          <div className="adm-loginLogo"><Logo size={84} /></div>
          <h1 className="adm-loginTitle"><span className="r">Neon</span><span className="g">Tiers</span> Admin</h1>
          <p className="adm-loginSub">Csak a stáb számára fenntartott terület</p>
          <label className="adm-label" htmlFor="adm-u">Felhasználónév</label>
          <input id="adm-u" className="adm-input" value={user} onChange={(e) => setUser(e.target.value)} placeholder="Add meg a neved..." autoFocus autoComplete="username" />
          <label className="adm-label" htmlFor="adm-p">Jelszó</label>
          <input id="adm-p" type="password" className="adm-input" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Jelszó..." autoComplete="current-password" />
          {msg && <p className="adm-err">{msg}</p>}
          <button className="adm-btn big" type="submit" disabled={busy || !user || !pw}>{busy ? 'Belépés...' : 'Belépés'}</button>
        </form>
      ) : step === 'device' ? (
        <div className="adm-loginCard">
          <div className="adm-loginLogo"><Logo size={84} /></div>
          <p className="adm-steps"><span className="done">1. Jelszó ✓</span><span className="on">2. Új eszköz</span><span>3. Passkey / kód</span></p>
          <h1 className="adm-loginTitle">Új eszköz jóváhagyása</h1>
          <p className="adm-loginSub">Ezt az eszközt még nem ismerjük. A NeonTiers bot értesítést küldött a Discordodra: nyisd meg, és nyomd meg a <b>Jóváhagyom</b> gombot. A belépés ezután folytatódik.</p>
          {devCode && <p className="adm-devCode" title="Ugyanezt a kódot kell látnod a Discord üzenetben">Kérés kódja: <b>{devCode}</b></p>}
          <p className="adm-loginSub">{devNote || 'Értesítés küldése…'}</p>
          <p className="adm-loginSub" style={{ opacity: 0.7 }}>Várakozás a jóváhagyásra… (10 percig érvényes)</p>
          <button className="adm-btn soft" type="button" style={{ marginTop: 10 }} onClick={back}>Mégse</button>
        </div>
      ) : (
        <div className="adm-loginCard">
          <div className="adm-loginLogo"><Logo size={84} /></div>
          <p className="adm-steps"><span className="done">1. Jelszó ✓</span><span className="on">2. {methods.passkey ? 'Passkey' : 'Kód'}</span></p>
          <h1 className="adm-loginTitle">{methods.passkey ? 'Passkey ellenőrzés' : 'Belépési kód'}</h1>
          <p className="adm-loginSub">{methods.passkey ? 'Erősítsd meg a belépést a passkey-eddel (ujjlenyomat, arc, PIN vagy biztonsági kulcs).' : 'Add meg a hitelesítő appod 6 jegyű kódját.'}</p>
          {methods.passkey && !passkeySupported() && <p className="adm-err">Ez a böngésző nem támogatja a passkey-t, vagy nem biztonságos (https) kapcsolaton vagy.</p>}
          {msg && <p className="adm-err">{msg}</p>}
          {methods.totp && !methods.passkey && (
            <form onSubmit={submitCode}>
              <input className="adm-input" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ''))} placeholder="123456" autoFocus />
              <button className="adm-btn big" type="submit" disabled={busy || code.replace(/\s/g, '').length !== 6}>{busy ? 'Ellenőrzés...' : 'Belépés kóddal'}</button>
            </form>
          )}
          {methods.passkey && <>
          <button className="adm-btn big" type="button" onClick={() => passkey(false)} disabled={busy || !passkeySupported()}>{busy ? 'Várakozás a passkey-re...' : 'Belépés passkey-jel'}</button>
          <button className="adm-btn soft" type="button" style={{ marginTop: 10 }} onClick={addDevice} disabled={busy || !passkeySupported()}>Ez az eszköz még nincs hozzáadva: hozzáadás (PIN / ujjlenyomat / arc)</button>
          <button className="adm-btn soft" type="button" style={{ marginTop: 10 }} onClick={() => passkey(true)} disabled={busy || !passkeySupported()}>Másik eszköz használata (QR-kód / biztonsági kulcs)</button>
          </>}
          {methods.totp && methods.passkey && (
            <form onSubmit={submitCode} style={{ marginTop: 14 }}>
              <label className="adm-label" htmlFor="adm-code">Vagy: 6 jegyű kód a hitelesítő appból</label>
              <input id="adm-code" className="adm-input" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ''))} placeholder="123456" />
              <button className="adm-btn soft" type="submit" disabled={busy || code.replace(/\s/g, '').length !== 6}>Belépés kóddal</button>
            </form>
          )}
          <button className="adm-btn soft" type="button" style={{ marginTop: 10 }} onClick={back} disabled={busy && !msg}>Vissza</button>
        </div>
      )}
    </div>
  );
}
