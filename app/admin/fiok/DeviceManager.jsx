'use client';
import { useCallback, useEffect, useState } from 'react';
import { useConfirm } from '../Confirm';

const fmt = (iso) => (iso ? new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'medium', timeStyle: 'short' }) : '–');

export default function DeviceManager({ manager }) {
  const [confirm, confirmEl] = useConfirm();
  const [all, setAll] = useState(false);
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setErr(null);
    const r = await fetch(`/api/admin/devices${all ? '?all=1' : ''}`, { cache: 'no-store' });
    if (r.status === 401) return window.location.reload();
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setErr(j.error || 'Az eszközök nem tölthetők be.');
    setData(j);
  }, [all]);
  useEffect(() => { load(); }, [load]);

  const post = async (body, okText) => {
    setBusy(true); setMsg(null);
    const r = await fetch('/api/admin/devices', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.status === 401) return window.location.reload();
    if (!r.ok) return setMsg({ ok: false, text: j.error || 'Hiba történt.' });
    if (j.signedOut) return window.location.reload();
    setMsg({ ok: true, text: okText });
    load();
  };

  const remove = async (d) => {
    const own = d.username === data.me;
    const ok = await confirm({
      title: own ? 'Eszköz eltávolítása?' : `${d.name} eszközének eltávolítása?`,
      message: `${d.label || 'Ismeretlen eszköz'}: onnan a következő belépéskor újra Discord jóváhagyás kell. Ha ez az eszköz el van veszve vagy nem a tiéd, kérd a kijelentkeztetést is (a munkamenetek fiókhoz kötöttek, ezért ez az összes bejelentkezett eszközt kilépteti).`,
      confirmLabel: 'Eltávolítás',
    });
    if (!ok) return;
    const signOut = await confirm({ title: 'Kijelentkeztetés is?', message: own ? 'Ha igen, te is kilépsz, és újra be kell lépned.' : `${d.name} fiókja is azonnal kijelentkezik.`, confirmLabel: 'Igen, jelentkeztessen ki', danger: false });
    post({ action: 'remove', id: d.id, signOut }, 'Az eszköz eltávolítva.');
  };
  const removeAll = async (username, name) => {
    const own = username === data.me;
    if (!(await confirm({ title: own ? 'Minden eszköz eltávolítása?' : `${name} összes eszközének eltávolítása?`, message: 'Minden eszközről újra Discord jóváhagyás kell a következő belépéskor. A munkamenetek azonnal megszűnnek.', confirmLabel: 'Összes eltávolítása' }))) return;
    post({ action: 'remove_all', username, signOut: true }, 'Az összes eszköz eltávolítva.');
  };

  const list = data?.devices || [];
  const users = [...new Set(list.map((d) => d.username))];
  return (
    <>
      {confirmEl}
      {manager && (
        <div className="adm-pills" style={{ marginBottom: 14 }}>
          <button type="button" className={'adm-chip' + (!all ? ' on' : '')} aria-pressed={!all} onClick={() => setAll(false)}>Saját eszközeim</button>
          <button type="button" className={'adm-chip' + (all ? ' on' : '')} aria-pressed={all} onClick={() => setAll(true)}>Minden fiók (manager)</button>
        </div>
      )}
      {err && <p className="adm-err">{err}</p>}
      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'}>{msg.text}</p>}
      {data?.missing && <p className="adm-note">Az eszköz-jóváhagyás táblája még nincs létrehozva: futtasd le az sql/admin_devices.sql fájlt a Supabase SQL Editorban.</p>}
      {!err && !data && <p className="adm-empty">Betöltés…</p>}
      {data && !data.missing && (
        <div>
          <div className="adm-ctl">
            <div>
              <h3 className="adm-h">{all ? 'Minden jóváhagyott eszköz' : 'Jóváhagyott eszközeim'}</h3>
              <p className="adm-muted">{list.length} eszköz. Az „Ez az eszköz” jelzés arra a böngészőre kerül, amiben most ezt az oldalt nézed.</p>
            </div>
            {!all && list.length > 0 && <div className="adm-ctlSide"><button type="button" className="adm-btn danger" disabled={busy} onClick={() => removeAll(data.me)}>Összes eltávolítása</button></div>}
          </div>
          <div className="adm-scroll" style={{ marginTop: 14 }}>
            <table className="adm-table">
              <thead><tr>{all && <th>Fiók</th>}<th>Eszköz</th><th>IP-cím (jóváhagyáskor)</th><th>Jóváhagyva</th><th>Utoljára használva</th><th /></tr></thead>
              <tbody>
                {list.map((d) => (
                  <tr key={d.id}>
                    {all && <td>{d.name}{d.username === data.me && ' (te)'}</td>}
                    <td>{d.label || 'Ismeretlen eszköz'} {d.current && <span className="adm-pill active">Ez az eszköz</span>}</td>
                    <td><code>{d.ip || '–'}</code></td>
                    <td>{fmt(d.approved_at)}</td>
                    <td>{fmt(d.last_seen_at)}</td>
                    <td className="num"><button type="button" className="adm-btn soft" disabled={busy} onClick={() => remove(d)}>Eltávolítás</button></td>
                  </tr>
                ))}
                {list.length === 0 && <tr><td colSpan={all ? 6 : 5} className="adm-empty">Még nincs jóváhagyott eszköz. Az első belépéskor az eszköz automatikusan ide kerül.</td></tr>}
              </tbody>
            </table>
          </div>
          {all && users.length > 0 && (
            <div className="adm-pills" style={{ marginTop: 14 }}>
              {users.filter((u) => u !== data.me).map((u) => <button key={u} type="button" className="adm-btn soft" disabled={busy} onClick={() => removeAll(u, list.find((d) => d.username === u)?.name || u)}>{list.find((d) => d.username === u)?.name || u} összes eszköze</button>)}
            </div>
          )}
        </div>
      )}
    </>
  );
}
