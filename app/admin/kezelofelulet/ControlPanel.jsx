'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import MaintenanceNotice from '../MaintenanceNotice';
import { LOCKABLE_ROLES, lockText, scheduleText } from '../../../lib/settings';
import { postPanel } from './post';

const fmt = (iso) => new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function ControlPanel({ initial, maxHours, maxDays }) {
  const router = useRouter();
  const [st, setSt] = useState(initial);
  const [hours, setHours] = useState('2');
  const [from, setFrom] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const send = async (body, okText) => {
    setBusy(true); setMsg(null);
    const r = await postPanel(body);
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setSt(r.data); setMsg({ ok: true, text: okText });
    router.refresh();
  };

  const hrs = Number(String(hours).replace(',', '.'));
  const hoursOk = Number.isFinite(hrs) && hrs >= 0.25 && hrs <= maxHours;
  const fromMs = from ? new Date(from).getTime() : Date.now();
  const fromOk = !from || (Number.isFinite(fromMs) && fromMs > Date.now() - 60000 && fromMs < Date.now() + maxDays * 86400000);
  const previewState = { maintenance: true, from: new Date(fromMs).toISOString(), until: new Date((fromOk ? fromMs : Date.now()) + (hoursOk ? hrs : 2) * 3600000).toISOString(), note, loginRoles: {} };
  const isSched = from && fromMs > Date.now() + 60000;

  return (
    <>
      {st.missing && <p className="adm-err">A <code>site_settings</code> tábla még nincs létrehozva. Futtasd le az <code>sql/site_settings.sql</code> fájlt a Supabase SQL Editorban, addig a beállítások nem menthetők.</p>}
      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'}>{msg.text}</p>}
      {st.maintenance && <MaintenanceNotice {...lockText(st)} manager />}
      {st.scheduled && <MaintenanceNotice {...scheduleText(st)} manager />}

      <section className="adm-card">
        <h2 className="adm-h">Admin panel belépések</h2>
        <p className="adm-muted">Szerepkörönként kapcsolható. Kikapcsolva az adott szerepkör nem tud belépni (a már bent lévők a következő kérésnél kapnak egy értesítést). A manager mindig beléphet. Karbantartás alatt az admin sem tud belépni.</p>
        <div className="adm-roleRows">
          {LOCKABLE_ROLES.map(([role, label]) => {
            const on = st.loginRoles[role] !== false;
            return (
              <div key={role} className="adm-roleRow">
                <b>{label}</b>
                <span className={'adm-pill ' + (on ? 'active' : 'idle')}>{on ? 'Bekapcsolva' : 'Kikapcsolva'}</span>
                <button type="button" className={'adm-btn' + (on ? ' danger' : '')} disabled={busy || st.missing} onClick={() => send({ action: 'login_role', role, enabled: !on }, `${label} belépés: ${on ? 'kikapcsolva' : 'bekapcsolva'}.`)}>
                  {on ? 'Kikapcsolás' : 'Bekapcsolás'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className="adm-card">
        <div className="adm-ctl">
          <div>
            <h2 className="adm-h">Karbantartás</h2>
            <p className="adm-muted">Karbantartás alatt a regulátorok és a tesztelők nem tudnak belépni, helyette egy sárga értesítést látnak a lejárat idejével. Azonnal indítható, vagy későbbi időpontra ütemezhető: ilyenkor mindenki előre figyelmeztetést kap a panelban. A karbantartás a megadott idő után magától véget ér.</p>
          </div>
          <div className="adm-ctlSide">
            <span className={'adm-pill ' + (st.maintenance || st.scheduled ? 'warn' : 'active')}>
              {st.maintenance ? `Aktív, ${fmt(st.until)}-ig` : st.scheduled ? `Ütemezve: ${fmt(st.from)}` : 'Nincs karbantartás'}
            </span>
            {(st.maintenance || st.scheduled) && <button type="button" className="adm-btn" disabled={busy} onClick={() => send({ action: 'maintenance_stop' }, st.scheduled ? 'Az ütemezett karbantartás törölve.' : 'A karbantartás véget ért.')}>{st.scheduled ? 'Ütemezés törlése' : 'Karbantartás befejezése'}</button>}
          </div>
        </div>

        {!st.maintenance && !st.scheduled && (
          <>
            <form className="adm-ctlForm" onSubmit={(e) => { e.preventDefault(); if (hoursOk && fromOk) send({ action: 'maintenance_start', hours: hrs, from: from ? new Date(from).toISOString() : null, note }, isSched ? 'A karbantartás ütemezve.' : 'A karbantartás elindult.'); }}>
              <label>Kezdés (üres: most)
                <input className="adm-input" type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} aria-invalid={!fromOk} />
              </label>
              <label>Hossza (óra)
                <input className="adm-input" inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} aria-invalid={!hoursOk} />
              </label>
              <label className="grow">Megjegyzés (nem kötelező)
                <input className="adm-input" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Pl. frissítés, adatbázis költöztetés" />
              </label>
              <button type="submit" className="adm-btn" disabled={busy || !hoursOk || !fromOk || st.missing}>{isSched ? 'Karbantartás ütemezése' : 'Karbantartás indítása'}</button>
            </form>
            <div className="adm-ctlPrev">
              <span className="adm-muted">{isSched ? 'Előzetes figyelmeztetés, amit mindenki lát a panelban:' : 'Így fog kinézni a felhasználóknak:'}</span>
              <MaintenanceNotice {...(isSched ? scheduleText(previewState) : lockText(previewState))} />
            </div>
          </>
        )}
      </section>
      {st.updatedBy && <p className="adm-muted">Utoljára módosította: {st.updatedBy}{st.updatedAt && `, ${fmt(st.updatedAt)}`}</p>}
    </>
  );
}
