'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Logo from './Logo';
import TotpSetup from './TotpSetup';
import { passkeyError, passkeySupported, registerPasskey } from './passkey-client';

export default function PasskeySetup({ name }) {
  const router = useRouter();
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const supported = passkeySupported();

  const add = async (platform) => {
    setBusy(true); setMsg('');
    try {
      await registerPasskey('', { platform });
      router.refresh();
    } catch (e) {
      setMsg(passkeyError(e));
      setBusy(false);
    }
  };
  const logout = async () => { await fetch('/api/admin/logout', { method: 'POST' }); router.refresh(); };

  return (
    <div className="adm-loginPage">
      <div className="adm-loginCard">
        <div className="adm-loginLogo"><Logo size={84} /></div>
        <p className="adm-steps"><span className="done">1. Jelszó ✓</span><span className="on">2. Passkey beállítása</span></p>
        <h1 className="adm-loginTitle">Második lépés szükséges</h1>
        <p className="adm-loginSub">Szia {name}! Az admin panelhez kötelező a második lépés: passkey (ujjlenyomat, arc, PIN, telefon vagy biztonsági kulcs), vagy ha az nem jó neked, egy 6 jegyű kód egy hitelesítő appból. Állítsd be most, ez egyszeri lépés. Érdemes a passkey-t választani, a kód mellé később is felvehető. Gépen ez a Windows Hello PIN / jelszó, telefonon a képernyőzár, ujjlenyomat vagy arc, másik eszköz nélkül. Más eszközön belépéskor a jelszó után egy koppintással hozzáadhatod azt is.</p>
        {!supported && <p className="adm-err">Ez a böngésző nem támogatja a passkey-t, vagy nem biztonságos (https) kapcsolaton vagy.</p>}
        {msg && <p className="adm-err">{msg}</p>}
        <button className="adm-btn big" type="button" onClick={() => add(true)} disabled={busy || !supported}>{busy ? 'Várakozás a passkey-re...' : 'Passkey beállítása ezen az eszközön'}</button>
        <button className="adm-btn soft" type="button" style={{ marginBottom: 10 }} onClick={() => add(false)} disabled={busy || !supported}>Jelszókezelő / biztonsági kulcs használata</button>
        <TotpSetup onDone={() => router.refresh()} />
        <button className="adm-btn soft" type="button" style={{ marginTop: 10 }} onClick={logout} disabled={busy}>Kilépés</button>
      </div>
    </div>
  );
}
