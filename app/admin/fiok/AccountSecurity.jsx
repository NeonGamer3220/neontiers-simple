'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useConfirm } from '../Confirm';
import { useReauth } from '../Reauth';

const PW_MIN = 16;
const fmt = (iso) => (iso ? new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit', hour: 'numeric', minute: '2-digit', second: '2-digit' }) : '–');

async function api(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { window.location.reload(); return { ok: false, error: 'A munkamenet lejárt.' }; }
  return { ok: r.ok, ...j };
}
const Msg = ({ m }) => (m ? <p className={m.ok ? 'adm-ok' : 'adm-err'}>{m.text}</p> : null);

function PasswordCard({ reauth }) {
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const valid = a.length >= PW_MIN && a === b;

  const submit = async () => {
    if (a.length < PW_MIN) return setMsg({ ok: false, text: `A jelszó legalább ${PW_MIN} karakter legyen.` });
    if (a !== b) return setMsg({ ok: false, text: 'A két jelszó nem egyezik.' });
    const confirm = await reauth({ title: 'Jelszó módosítása', message: 'A jelszócsere megerősítéséhez használd a passkey-edet vagy a hitelesítő app 6 jegyű kódját.' });
    if (!confirm) return;
    setBusy(true); setMsg(null);
    const r = await api('/api/admin/self', { action: 'password', password: a, confirm });
    setBusy(false);
    if (r.ok) { setA(''); setB(''); setMsg({ ok: true, text: r.othersSignedOut === false ? 'A jelszó módosítva, de a többi eszköz kiléptetése nem sikerült. Használd az Eszközök és munkamenetek kártyát.' : 'A jelszó módosítva, a többi eszközön megszűnt a bejelentkezés.' }); } else setMsg({ ok: false, text: r.error || 'Hiba történt.' });
  };

  return (
    <section id="jelszocsere" className="adm-card pf-card">
      <h2 className="adm-h">Jelszócsere</h2>
      <ul className="pf-notes">
        <li>Legalább {PW_MIN} karakter. A csere után a többi eszközön megszűnik a bejelentkezés.</li>
        <li>A módosítás passkey-vel vagy a hitelesítő app 6 jegyű kódjával erősíthető meg.</li>
      </ul>
      <div className="pf-form">
        <div><label className="adm-label" htmlFor="pf-pw1">Új jelszó</label><input id="pf-pw1" className="adm-input" type="password" autoComplete="new-password" maxLength={100} value={a} onChange={(e) => setA(e.target.value)} /></div>
        <div><label className="adm-label" htmlFor="pf-pw2">Új jelszó még egyszer</label><input id="pf-pw2" className="adm-input" type="password" autoComplete="new-password" maxLength={100} value={b} onChange={(e) => setB(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && valid && submit()} /></div>
        <div><button type="button" className="adm-btn danger" disabled={busy || !valid} onClick={submit}>{busy ? 'Mentés...' : 'Jelszó módosítása'}</button></div>
      </div>
      <Msg m={msg} />
    </section>
  );
}

function SessionsCard({ confirmAsk, children }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const load = useCallback(async () => {
    const r = await fetch('/api/admin/sessions', { cache: 'no-store' });
    if (r.status === 401) return window.location.reload();
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setData({ list: [] }); return setMsg({ ok: false, text: j.error || 'A munkamenetek nem tölthetők be.' }); }
    setData(j);
  }, []);
  useEffect(() => { load(); }, [load]);

  const run = async (body, ok) => {
    setBusy(true); setMsg(null);
    const r = await api('/api/admin/sessions', body);
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: ok } : { ok: false, text: r.error || 'Hiba történt.' });
    await load();
  };
  const others = (data?.list || []).filter((x) => !x.current).length;

  return (
    <section id="eszkozok" className="adm-card pf-card">
      <div className="pf-head">
        <div>
          <h2 className="adm-h">Eszközök és munkamenetek</h2>
          <p className="adm-muted">Ezeken az eszközökön vagy most bejelentkezve. Ha valamelyiket nem ismered fel, léptesd ki, és cserélj jelszót.</p>
        </div>
        <button type="button" className="adm-btn soft pf-dangerText" disabled={busy || !data}
          onClick={async () => (await confirmAsk({ title: 'Minden más eszköz kiléptetése', message: 'Ezen az eszközön bent maradsz, az összes többin újra be kell jelentkezni.', confirmLabel: 'Kiléptetés' })) && run({ action: 'revoke_others' }, 'A többi eszköz kiléptetve.')}>
          Minden más eszköz kiléptetése
        </button>
      </div>
      <Msg m={msg} />
      {data?.missingTable && <p className="adm-note">A munkamenet lista még nincs bekapcsolva: futtasd le az <b>sql/admin_sessions.sql</b> fájlt a Supabase SQL Editorban. Addig a lista nem látszik, de a „Minden más eszköz kiléptetése” gomb így is működik.</p>}
      {!data ? <p className="adm-empty">Betöltés...</p> : (
        <div className="pf-rows">
          {data.list.map((x) => (
            <div key={x.sid} className={'pf-row' + (x.current ? ' on' : '')}>
              <div className="m"><b>{x.label}</b><small>{x.ip} · belépés: {fmt(x.createdAt)} · utoljára: {fmt(x.lastSeen)}</small></div>
              {x.current ? <span className="pf-here">Ez az eszköz</span> : (
                <button type="button" className="adm-btn soft" disabled={busy}
                  onClick={async () => (await confirmAsk({ title: 'Munkamenet kiléptetése', message: `${x.label} (${x.ip}) azonnal kijelentkezik.`, confirmLabel: 'Kiléptetés' })) && run({ action: 'revoke', sid: x.sid }, 'A munkamenet kiléptetve.')}>Kiléptetés</button>
              )}
            </div>
          ))}
          {!data.list.length && !data.missingTable && <p className="adm-empty">Nincs megjeleníthető munkamenet.</p>}
          {data.list.length > 0 && !data.hasCurrent && <p className="adm-muted">Ez a munkamenet még a lista bevezetése előtt indult, ezért nem látszik. A következő belépéskor már megjelenik.</p>}
        </div>
      )}
      {data && others === 0 && data.list.length > 0 && <p className="adm-muted">Más eszközön nincs aktív munkamenet.</p>}
      {children && <div className="pf-merged" style={{ marginTop: 22, paddingTop: 22, borderTop: '1px solid var(--adm-line, rgba(255,255,255,.08))' }}>{children}</div>}
    </section>
  );
}

function UnlinkCard({ reauth, mcName, discordName, discordId }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const linked = Boolean(mcName);

  const submit = async () => {
    const confirm = await reauth({ title: 'Összekötés bontása', message: 'A Minecraft fiók leválasztásához használd a passkey-edet vagy a hitelesítő app 6 jegyű kódját.' });
    if (!confirm) return;
    setBusy(true); setMsg(null);
    const r = await api('/api/admin/self', { action: 'unlink', confirm });
    setBusy(false);
    if (r.ok) { setMsg({ ok: true, text: 'Az összekötés megszűnt.' }); router.refresh(); } else setMsg({ ok: false, text: r.error || 'Hiba történt.' });
  };

  return (
    <section className="adm-card pf-card">
      <h2 className="adm-h">Összekötés bontása</h2>
      <div className="pf-rows">
        <div className="pf-row">
          <div className="m">
            <b>{linked ? mcName : 'Nincs összekötött Minecraft fiók'}</b>
            <small>{linked ? 'összekötve' : 'nincs összekötve'}{discordId ? ` · Discord: ${discordName ? `@${discordName}` : discordId}` : ''}</small>
          </div>
          {linked && <button type="button" className="adm-btn soft pf-dangerText" disabled={busy} onClick={submit}>Összekötés bontása</button>}
        </div>
      </div>
      <Msg m={msg} />
      <ul className="pf-notes">
        <li>Bontás után a Discordos staff funkciók (ticketek, /paneljelszo, teszter rangok) nem működnek, amíg a fiók újra össze nincs kötve.</li>
        <li>A módosítás passkey-vel vagy a hitelesítő app 6 jegyű kódjával erősíthető meg.</li>
      </ul>
    </section>
  );
}

function DeleteCard({ reauth, username, displayName }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const ok = name.trim().toLowerCase() === username;

  const submit = async () => {
    const confirm = await reauth({ title: 'Fiók végleges törlése', message: 'A fiók törlésének megerősítéséhez használd a passkey-edet vagy a hitelesítő app 6 jegyű kódját. Ez nem vonható vissza.' });
    if (!confirm) return;
    setBusy(true); setMsg(null);
    const r = await api('/api/admin/self', { action: 'delete', name, confirm });
    if (r.ok) return window.location.assign('/admin');
    setBusy(false);
    setMsg({ ok: false, text: r.error || 'Hiba történt.' });
  };

  return (
    <section className="adm-card pf-card">
      <h2 className="adm-h">Fiók törlése</h2>
      <ul className="pf-notes">
        <li>A staff fiók véglegesen törlődik: megszűnik a panel hozzáférés, a passkey, a 6 jegyű kód és a staff rangok.</li>
        <li>A korábbi tesztek és a napló bejegyzései megmaradnak.</li>
        <li>A módosítás passkey-vel vagy a hitelesítő app 6 jegyű kódjával erősíthető meg.</li>
      </ul>
      <div className="pf-form">
        <div><label className="adm-label" htmlFor="pf-del">A megerősítéshez a fiók nevét kell beírni: {displayName}</label><input id="pf-del" className="adm-input" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div><button type="button" className="adm-btn soft pf-dangerText" disabled={busy || !ok} onClick={submit}>{busy ? 'Törlés...' : 'Fiók végleges törlése'}</button></div>
      </div>
      <Msg m={msg} />
    </section>
  );
}

export default function AccountSecurity({ username, displayName, mcName, discordName, discordId, children, devices }) {
  const [reauth, reauthEl] = useReauth();
  const [confirmAsk, confirmEl] = useConfirm();
  return (
    <div className="pf-stack">
      {reauthEl}{confirmEl}
      <PasswordCard reauth={reauth} />
      {children}
      <SessionsCard confirmAsk={confirmAsk}>{devices}</SessionsCard>
      <UnlinkCard reauth={reauth} mcName={mcName} discordName={discordName} discordId={discordId} />
      <DeleteCard reauth={reauth} username={username} displayName={displayName} />
    </div>
  );
}
