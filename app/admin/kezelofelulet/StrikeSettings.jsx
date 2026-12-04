'use client';
import { useCallback, useEffect, useState } from 'react';

const call = (method, body) => fetch('/api/admin/strikes?status=active', { method, headers: { 'Content-Type': 'application/json' }, cache: 'no-store', ...(body ? { body: JSON.stringify(body) } : {}) })
  .then(async (r) => ({ ok: r.ok, status: r.status, ...(await r.json().catch(() => ({}))) }));
const toDraft = (r) => Object.fromEntries(r.defs.map((x) => [x.key, String(r.config[x.key])]));

export default function StrikeSettings() {
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const load = useCallback(async () => {
    const r = await call('GET');
    if (r.status === 401) return window.location.reload();
    if (!r.ok && !r.defs) return setMsg({ ok: false, text: r.error || 'Hiba a betöltésnél.' });
    setData(r);
    setDraft(toDraft(r));
    if (r.missing) setMsg({ ok: false, text: r.error });
  }, []);
  useEffect(() => { load(); }, [load]);

  const dirty = data && draft && data.defs.some((d) => String(data.config[d.key]) !== String(draft[d.key]).trim());
  const save = async () => {
    setBusy(true); setMsg(null);
    const r = await call('POST', { action: 'saveConfig', config: draft });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error || 'Hiba.' });
    setMsg({ ok: true, text: 'A Strike beállítások mentve.' });
    load();
  };

  return (
    <section className="adm-card">
      <h2 className="adm-h">Strike beállítások</h2>
      <p className="adm-muted">A Strike rendszer szabályai (a Strike oldalon a kezelés marad).</p>
      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'} style={{ marginTop: 12 }}>{msg.text}</p>}
      {!data ? <p className="adm-empty">Betöltés...</p> : (
        <>
          <div className="adm-scroll" style={{ marginTop: 12 }}>
            <table className="adm-table">
              <thead><tr><th>Szabály</th><th style={{ width: 150 }}>Érték</th></tr></thead>
              <tbody>
                {data.defs.map((d) => (
                  <tr key={d.key}>
                    <td>{d.label}</td>
                    <td><input className="adm-input sm" style={{ width: 90 }} type="number" step="1" min={d.min} max={d.max} value={draft?.[d.key] ?? ''} onChange={(e) => setDraft({ ...draft, [d.key]: e.target.value })} aria-label={d.label} /></td>
                  </tr>
                ))}
                <tr><td>Sikeres védés (győzelem alacsonyabb tierből induló kihívó ellen)</td><td><b>−1 strike</b></td></tr>
              </tbody>
            </table>
          </div>
          <div className="adm-prow" style={{ justifyContent: 'flex-start', marginTop: 12 }}>
            <button className="adm-btn" disabled={busy || !dirty} onClick={save}>Mentés</button>
            <button className="adm-btn soft" disabled={busy || !dirty} onClick={() => setDraft(toDraft(data))}>Visszavonás</button>
          </div>
        </>
      )}
    </section>
  );
}
