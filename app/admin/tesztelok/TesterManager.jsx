'use client';
import { useCallback, useEffect, useState } from 'react';
import { GAMEMODES } from '../../../lib/tiers';
import { peek, stash } from '../dataCache';

const call = (method, body, qs = '') => fetch('/api/admin/testers' + qs, { method, headers: { 'Content-Type': 'application/json' }, cache: 'no-store', ...(body ? { body: JSON.stringify(body) } : {}) })
  .then(async (r) => ({ ok: r.ok, status: r.status, ...(await r.json().catch(() => ({}))) }));

export default function TesterManager() {
  const [data, setData] = useState(() => peek('/api/admin/testers'));
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    const r = await call('GET');
    if (r.status === 401) return window.location.reload();
    if (!r.ok) return setMsg({ ok: false, text: r.error || 'Hiba a betöltésnél.' });
    stash('/api/admin/testers', r);
    setData(r);
  }, []);
  useEffect(() => { load(); }, [load]);

  const search = async () => {
    const t = q.trim();
    if (!t) return setResults(null);
    setMsg(null);
    const r = await call('GET', null, `?q=${encodeURIComponent(t)}`);
    if (!r.ok) return setMsg({ ok: false, text: r.error || 'Hiba a keresésnél.' });
    setResults(r.results || []);
  };

  const toggle = async (p, gm, enabled) => {
    setBusy(`${p.id}:${gm}`); setMsg(null);
    const r = await call('POST', { discord_id: p.id, gamemode: gm, enabled });
    setBusy(null);
    if (!r.ok) return setMsg({ ok: false, text: r.error || 'Hiba.' });
    setMsg({ ok: true, text: `${p.name}: ${gm} Tester rang ${enabled ? 'megadva' : 'elvéve'}.` });
    const patch = (list) => list && list.map((x) => (x.id === p.id ? { ...x, modes: { ...x.modes, [gm]: enabled } } : x));
    setResults(patch);
    load();
  };

  const rolesSet = data?.rolesSet || {};
  const missing = GAMEMODES.filter((g) => data && !rolesSet[g.label]);

  const Row = ({ p }) => (
    <tr>
      <td><div className="adm-who">{p.avatar ? <img src={p.avatar} alt="" width={34} height={34} style={{ borderRadius: '50%' }} /> : null}<div>{p.name}<small>{p.id}{p.inGuild === false ? ' · nincs a szerveren' : ''}</small></div></div></td>
      <td>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {GAMEMODES.map((g) => {
            const on = Boolean(p.modes?.[g.label]);
            const key = `${p.id}:${g.label}`;
            return (
              <button key={g.slug} type="button" className={'adm-btn' + (on ? '' : ' soft')} style={{ padding: '4px 10px', fontSize: 12 }}
                disabled={busy === key || !rolesSet[g.label] || p.inGuild === false}
                title={on ? 'Rang elvétele' : 'Rang megadása'} aria-pressed={on}
                onClick={() => toggle(p, g.label, !on)}>{g.label}</button>
            );
          })}
        </div>
      </td>
      {p.warns !== undefined && <td className="adm-muted">{p.warns} figy. · {p.verbals} szóbeli</td>}
    </tr>
  );

  return (
    <>
      <div className="adm-top">
        <div>
          <h1 className="adm-title">Tesztelők</h1>
          <p className="adm-lead">Játékmódonkénti Tester rangok kezelése a Discordon. A rang megadása a staff listára is felveszi a személyt. Magadnak nem adhatsz és nem vehetsz el rangot.</p>
        </div>
        <button className="adm-btn soft" onClick={() => { setResults(null); load(); }}>Frissítés</button>
      </div>
      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'}>{msg.text}</p>}
      {missing.length > 0 && <p className="adm-err">Nincs beállítva Tester rang ehhez: {missing.map((g) => g.label).join(', ')}. Futtasd a /setup parancsot a Discordon.</p>}

      <section className="adm-card">
        <h2 className="adm-h">Keresés a szerveren</h2>
        <form className="adm-prow" style={{ justifyContent: 'flex-start', gap: 10, flexWrap: 'wrap' }} onSubmit={(e) => { e.preventDefault(); search(); }}>
          <input className="adm-input sm" style={{ width: 260 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Discord név vagy ID..." maxLength={32} />
          <button className="adm-btn" type="submit" disabled={!q.trim()}>Keresés</button>
          {results && <button className="adm-btn soft" type="button" onClick={() => { setResults(null); setQ(''); }}>Törlés</button>}
        </form>
        {results && (results.length === 0 ? <p className="adm-empty">Nincs találat.</p> : (
          <div className="adm-scroll" style={{ marginTop: 12 }}>
            <table className="adm-table"><thead><tr><th>Személy</th><th>Tester rangok</th></tr></thead><tbody>{results.map((p) => <Row key={p.id} p={p} />)}</tbody></table>
          </div>
        ))}
      </section>

      <section className="adm-card">
        <h2 className="adm-h">Staff tagok</h2>
        {!data?.people ? <p className="adm-empty">Betöltés...</p> : data.people.length === 0 ? <p className="adm-empty">Nincs staff tag.</p> : (
          <div className="adm-scroll">
            <table className="adm-table"><thead><tr><th>Személy</th><th>Tester rangok</th><th>Figyelmeztetések</th></tr></thead><tbody>{data.people.map((p) => <Row key={p.id} p={p} />)}</tbody></table>
          </div>
        )}
      </section>
    </>
  );
}
