'use client';
import { useCallback, useEffect, useState } from 'react';
import { useConfirm } from '../Confirm';
import TotpSetup from '../TotpSetup';
import { passkeyError, passkeySupported, registerPasskey } from '../passkey-client';

const fmt = (iso) => (iso ? new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'medium', timeStyle: 'short' }) : 'még nem használt');

export default function PasskeyManager({ name, bare = false }) {
  const [confirm, confirmEl] = useConfirm();
  const [list, setList] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [supported, setSupported] = useState(true);
  const [totp, setTotp] = useState(null);

  const load = useCallback(async () => {
    const r = await fetch('/api/admin/passkey', { cache: 'no-store' });
    if (r.status === 401) return window.location.reload();
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setList([]); return setMsg({ ok: false, text: j.error || 'Hiba a betöltésnél.' }); }
    setList(j.passkeys);
    const t = await fetch('/api/admin/totp', { cache: 'no-store' });
    setTotp(t.ok ? await t.json().catch(() => null) : null);
  }, []);
  useEffect(() => { setSupported(passkeySupported()); load(); }, [load]);

  const add = async (platform) => {
    setBusy(true); setMsg(null);
    try {
      const { synced } = await registerPasskey('', { platform });
      setMsg(synced
        ? { ok: true, text: 'A passkey beállítva. Szinkronizálható, így a jelszókezelődön / fiókodon keresztül más eszközökön is használhatod. Mostantól a jelszó után ezzel kell megerősítened a belépést.' }
        : { ok: true, text: 'A passkey beállítva, de ez csak ehhez az eszközhöz / kulcshoz kötött. Más eszközön a belépéskor a „másik eszköz / telefon” (QR-kód) lehetőséggel használhatod. Ha mindenhol működjön, töröld, és újat hozz létre iCloud kulcstartóval, Google jelszókezelővel vagy 1Passworddel.' });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: passkeyError(e) });
    }
    setBusy(false);
  };

  const remove = async (p) => {
    if (!(await confirm({ title: 'Passkey törlése', message: `Ha ez az utolsó passkey-ed, a panel addig zárva marad, amíg újat nem regisztrálsz. Másik passkey-jel (más eszközön) továbbra is be tudsz lépni.`, confirmLabel: 'Törlés' }))) return;
    const r = await fetch(`/api/admin/passkey?id=${p.id}`, { method: 'DELETE' });
    const j = await r.json().catch(() => ({}));
    setMsg(r.ok ? { ok: true, text: 'Passkey törölve.' } : { ok: false, text: j.error || 'Hiba.' });
    if (r.ok) await load();
  };

  const removeTotp = async () => {
    const only = list && list.length === 0;
    if (!(await confirm({ title: '6 jegyű kód törlése', message: only ? 'Nincs passkey-ed, ezért a kód törlése után a panel zárva marad, amíg újat nem állítasz be.' : 'A kód törlése után csak a passkey-jeddel tudsz belépni.', confirmLabel: 'Törlés' }))) return;
    const r = await fetch('/api/admin/totp', { method: 'DELETE' });
    const j = await r.json().catch(() => ({}));
    if (r.ok && only) return window.location.reload();
    setMsg(r.ok ? { ok: true, text: '6 jegyű kód törölve.' } : { ok: false, text: j.error || 'Hiba.' });
    if (r.ok) await load();
  };

  return (
    <>
      {confirmEl}
      {!bare && (
        <div>
          <h1 className="adm-title">Fiókom</h1>
          <p className="adm-lead">Passkey (ujjlenyomat, arc, PIN vagy biztonsági kulcs) mint 2. belépési lépés a fiókodhoz ({name}).</p>
        </div>
      )}
      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'}>{msg.text}</p>}
      {!supported && <p className="adm-err">Ez a böngésző nem támogatja a passkey-t, vagy nem biztonságos (https) kapcsolaton vagy.</p>}

      <section className="adm-card">
        <h2 className="adm-h">Passkey-ek</h2>
        <p className="adm-muted" style={{ marginBottom: 14 }}>
          {list && list.length ? 'A passkey kötelező: a fiókodba jelszóval és passkey-jel lehet belépni.' : 'Még nincs passkey-ed. A panel használatához kötelező beállítani.'}
        </p>
        <p className="adm-muted" style={{ marginBottom: 14 }}>Eszközönként egy passkey (legfeljebb 5): gépen Windows Hello PIN / jelszó, telefonon képernyőzár, ujjlenyomat vagy arc. Új eszközön a belépéskor, a jelszó után is hozzáadhatod.</p>
        {!list ? <p className="adm-empty">Betöltés...</p> : (
          <div className="adm-pkList">
            {list.map((p) => (
              <div key={p.id} className="adm-pk">
                <span className="adm-pkIc" aria-hidden="true">🔑</span>
                <div className="m"><b>{p.name || 'Passkey'}</b><small>Hozzáadva: {fmt(p.created_at)} · Utoljára: {fmt(p.last_used_at)}</small></div>
                <button className="adm-btn danger" onClick={() => remove(p)}>Törlés</button>
              </div>
            ))}
            {list.length === 0 && <p className="adm-empty">Nincs passkey.</p>}
          </div>
        )}
        {list && list.length < 5 && (
          <div className="adm-prow" style={{ marginTop: 14 }}>
            <button className="adm-btn" onClick={() => add(true)} disabled={busy || !supported}>{busy ? 'Várakozás...' : 'Ez az eszköz hozzáadása'}</button>
            <button className="adm-btn soft" onClick={() => add(false)} disabled={busy || !supported}>Jelszókezelő / biztonsági kulcs</button>
          </div>
        )}
      </section>

      <section className="adm-card">
        <h2 className="adm-h">6 jegyű kód (hitelesítő app)</h2>
        <p className="adm-muted" style={{ marginBottom: 14 }}>A passkey mellett választható másik lehetőség: ha a passkey épp nem használható (másik gép, elveszett eszköz), a jelszó után egy hitelesítő app 6 jegyű kódjával is beléphetsz.</p>
        {totp?.missingTable && <p className="adm-err">A tábla még nincs létrehozva: futtasd le az sql/admin_totp.sql fájlt a Supabase SQL Editorban.</p>}
        {totp?.enabled ? (
          <div className="adm-pkList">
            <div className="adm-pk">
              <span className="adm-pkIc" aria-hidden="true">🔢</span>
              <div className="m"><b>Hitelesítő app</b><small>Beállítva: {fmt(totp.createdAt)} · Utoljára: {fmt(totp.lastUsedAt)}</small></div>
              <button className="adm-btn danger" onClick={removeTotp}>Törlés</button>
            </div>
          </div>
        ) : !totp?.missingTable && <TotpSetup soft={false} onDone={() => { setMsg({ ok: true, text: '6 jegyű kód beállítva. A jelszó után mostantól ezzel is megerősítheted a belépést.' }); load(); }} />}
      </section>
    </>
  );
}
