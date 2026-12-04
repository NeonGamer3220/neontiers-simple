'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useConfirm } from '../Confirm';
import { dur } from '../../../lib/systemStatus';
import { peek, stash } from '../dataCache';

const fmt = (iso) => (iso ? new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'medium', timeStyle: 'short' }) : '–');
const LV = { ok: 'Rendben', warn: 'Figyelem', crit: 'Súlyos', down: 'Leállt', unknown: 'Ismeretlen' };
const gb = (b) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} GB` : `${Math.round(b / 1024 ** 2)} MB`);
const upt = (s) => (s == null ? '–' : dur(s * 1000));
const lvl = (p) => (p >= 95 ? 'crit' : p >= 85 ? 'warn' : 'ok');
const KIND = { bot_down: 'Discord bot', web_down: 'Weboldal', db_down: 'Adatbázis', db_slow: 'Adatbázis', server_errors: 'Szerverhibák', bot_errors: 'Bot hibák', attack: 'Támadás', cert: 'Tanúsítvány', sync: 'Szinkron', resources: 'Erőforrás' };

function Bar({ label, p, extra }) {
  const n = Number.isFinite(p);
  return (
    <div className={'sys-bar ' + (n ? lvl(p) : 'na')} title={extra || undefined}>
      <span>{label}</span><i><em style={{ width: n ? `${Math.min(100, p)}%` : 0 }} /></i><b>{n ? `${Math.round(p)}%` : 'n/a'}</b>
    </div>
  );
}

export default function SystemDashboard() {
  const [confirm, confirmEl] = useConfirm();
  const [d, setD] = useState(() => peek('/api/admin/system'));
  const [err, setErr] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/admin/system', { cache: 'no-store' });
      if (r.status === 401) return window.location.reload();
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setErr(j.error || 'A rendszer adatai nem tölthetők be.');
      setErr(null); stash('/api/admin/system', j); setD(j);
    } catch { setErr('A kapcsolat megszakadt, újrapróbálom…'); }
  }, []);
  useEffect(() => {
    load();
    timer.current = setInterval(() => { if (!document.hidden) load(); }, 30000); // 30 másodpercenként frissül, ha az oldal látszik
    return () => clearInterval(timer.current);
  }, [load]);

  const resolve = async (i) => {
    if (!(await confirm({ title: 'Üzemzavar lezárása?', message: `„${i.title}” lezárása kézzel. Ha a gond még fennáll, a következő ellenőrzés újra megnyitja.`, confirmLabel: 'Lezárás', danger: false }))) return;
    setBusy(true); setMsg(null);
    const r = await fetch('/api/admin/system', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'resolve', id: i.id }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: 'Az üzemzavar lezárva.' } : { ok: false, text: j.error || 'Hiba történt.' });
    if (r.ok) load();
  };

  if (err && !d) return <p className="adm-err">{err}</p>;
  if (!d) return <p className="adm-empty">Betöltés…</p>;

  const crit = d.alerts.filter((a) => a.level === 'crit').length;
  const top = crit ? 'crit' : d.alerts.length ? 'warn' : 'ok';
  const open = d.incidents.filter((i) => !i.resolved_at);
  const closed = d.incidents.filter((i) => i.resolved_at);
  const res = (svc) => d.resources.filter((r) => r.svc === svc && r.key !== 'disk');
  const bot = d.bot?.data, web = d.web?.data;

  return (
    <>
      {confirmEl}
      {d.missing && <p className="adm-note">A Rendszer oldal táblái még nincsenek létrehozva: futtasd le az <code>sql/system.sql</code> fájlt a Supabase SQL Editorban (a botnál a <code>sql/migrations/023_system.sql</code> ugyanez). Addig csak a most mért adatok látszanak.</p>}
      {err && <p className="adm-err">{err}</p>}
      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'}>{msg.text}</p>}

      <div className={'sys-banner ' + top} role="status">
        <span className={'sys-dot ' + top} />
        <div>
          {top === 'ok' ? 'Minden rendben.' : `${d.alerts.length} aktív riasztás${crit ? `, ebből ${crit} súlyos` : ''}.`}
          <div className="adm-muted" style={{ fontWeight: 600, marginTop: 2 }}>Frissítve: {fmt(d.now)} · 30 másodpercenként automatikusan{open.length ? ` · ${open.length} nyitott üzemzavar` : ''}</div>
        </div>
      </div>

      {d.alerts.length > 0 && (
        <section className="adm-card">
          <h2 className="adm-h">Aktív riasztások</h2>
          {d.alerts.map((a, i) => (
            <div key={a.kind + i} className={'sys-alert ' + a.level}>
              <span className={'sys-dot ' + a.level} />
              <div><b>{a.title}</b><p>{a.text}</p></div>
            </div>
          ))}
        </section>
      )}

      {(!d.bot || !d.botUp) && (
        <section className="adm-card">
          <h2 className="adm-h">Diagnosztika: a bot nem jelentkezik</h2>
          <p className="adm-muted">A weboldal ezt az adatbázist olvassa: <b>{d.dbHost || 'ismeretlen'}</b>. A bot a logjába ugyanezt írja ki az első sikeres életjelnél („Az életjel megérkezett az adatbázisba (…)”). Ha ott más név áll, vagy a bot logjában nincs ilyen sor, innen indulj ki:</p>
          <ol className="adm-muted" style={{ margin: '8px 0 0 18px', lineHeight: 1.6 }}>
            <li>A bot és a weboldal <b>ugyanazt a Supabase projektet</b> használja-e (<code>SUPABASE_URL</code>), és a botnál a <code>SUPABASE_SERVICE_KEY</code> a <b>service_role</b> kulcs-e, nem az anon.</li>
            <li>Az SQL futtatása után a bot logjában ne legyen „tábla hiányzik / schema cache” üzenet. Ha mégis, futtasd le a Supabase SQL Editorban: <code>notify pgrst, 'reload schema';</code></li>
            <li>A bot <b>újra lett indítva</b> az új verzióval (a <code>cogs/system/monitor.py</code> kell hozzá), és a logban látszik az „Életjel írása sikertelen” sor, ha valami elutasítja az írást.</li>
          </ol>
        </section>
      )}

      <section className="adm-card">
        <h2 className="adm-h">Szolgáltatások</h2>
        <div className="sys-grid">
          {d.services.map((s) => (
            <div key={s.key} className={'sys-tile ' + s.state}>
              <span><i className={'sys-dot ' + (s.state === 'unknown' ? '' : s.state)} />{s.label}</span>
              <b>{LV[s.state] || s.state}</b>
              <small>{s.text}</small>
            </div>
          ))}
        </div>
        <p className="adm-muted" style={{ marginTop: 12 }}>Rendelkezésre állás (30 nap): weboldal és adatbázis <b>{d.uptime.web.toFixed(2)}%</b> · Discord bot <b>{d.uptime.bot.toFixed(2)}%</b></p>
      </section>

      <section className="adm-card">
        <h2 className="adm-h">Memória és CPU terhelés</h2>
        <div className="sys-res" style={{ marginTop: 10 }}>
          <div>
            <h3>Weboldal {web && <span className="adm-muted">· fut: {upt(web.uptime_s)}</span>}</h3>
            {res('web').length ? res('web').map((r) => <Bar key={r.key} label={r.label} p={r.p} />) : <p className="adm-muted">Nincs adat (a környezet nem ad ilyen mérést).</p>}
            {web?.mem && <p className="adm-muted">Memória: {gb(web.mem.used)} / {gb(web.mem.total)}</p>}
          </div>
          <div>
            <h3>Discord bot {bot && d.botUp && <span className="adm-muted">· fut: {upt(bot.uptime_s)}</span>}</h3>
            {!d.botUp ? <p className="adm-muted">A bot nem jelentkezik, ezért nincs friss mérés.</p> : <>
              {res('bot').map((r) => <Bar key={r.key} label={r.label} p={r.p} />)}
              {!res('bot').some((r) => r.key === 'cpu') && <p className="adm-muted">CPU terhelés: a bot nem küld megbízható mérést (cpu_proc).</p>}
              {bot?.mem && <p className="adm-muted">Memória: {gb(bot.mem.used)} / {gb(bot.mem.total)}</p>}
            </>}
          </div>
          <div>
            <h3>Adatbázis</h3>
            {d.db?.ms != null ? <p className="adm-muted">Válaszidő: {d.db.ms} ms</p> : <p className="adm-muted">{d.db?.ok === false ? d.db.error : 'Nincs adat.'}</p>}
          </div>
        </div>
        <p className="adm-muted" style={{ marginTop: 10 }}>A CPU a folyamat / konténer tényleges használata a CPU korláthoz mérve, csak tájékoztató érték (nem riaszt). Konténerben (Railway, Docker) a memóriánál a konténer korlátja számít.</p>
      </section>

      <section className="adm-card">
        <h2 className="adm-h">Figyelők</h2>
        <div className="sys-grid">
          {d.watch.map((w) => (
            <div key={w.key} className={'sys-tile ' + w.level}>
              <span><i className={'sys-dot ' + w.level} />{w.label}</span>
              <b>{LV[w.level]}</b>
              <small>{w.text}</small>
            </div>
          ))}
        </div>
        {d.jobs.length > 0 && (
          <div className="adm-scroll" style={{ marginTop: 14 }}>
            <table className="adm-table">
              <thead><tr><th>Feladat</th><th>Állapot</th><th>Utolsó futás</th><th>Utolsó siker</th><th>Üzenet</th></tr></thead>
              <tbody>
                {d.jobs.map((j) => (
                  <tr key={j.job}>
                    <td>{j.label || j.job}</td>
                    <td><span className={'adm-pill ' + (j.status === 'ok' ? 'lv-ok' : 'lv-crit')}>{j.status === 'ok' ? 'Sikeres' : 'Sikertelen'}</span></td>
                    <td>{fmt(j.last_run_at)}</td><td>{fmt(j.last_ok_at)}</td><td>{j.message || '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {d.cert && !d.cert.error && <p className="adm-muted" style={{ marginTop: 12 }}>Tanúsítvány ({d.cert.host}): lejár {fmt(d.cert.validTo)}{d.cert.issuer ? ` · kiállító: ${d.cert.issuer}` : ''}</p>}
      </section>

      <section className="adm-card">
        <h2 className="adm-h">Üzemzavar és helyreállás</h2>
        <p className="adm-muted">A súlyos riasztások üzemzavarként kerülnek ide, és automatikusan lezáródnak, amikor a gond megszűnik. A Discord bot a nyitást és a helyreállást a staff hibák csatornába is kiírja.</p>
        <div className="adm-scroll" style={{ marginTop: 12 }}>
          <table className="adm-table">
            <thead><tr><th>Állapot</th><th>Mi</th><th>Kezdete</th><th>Helyreállt</th><th>Időtartam</th><th /></tr></thead>
            <tbody>
              {[...open, ...closed].map((i) => (
                <tr key={i.id}>
                  <td>{i.resolved_at ? <span className="adm-pill lv-ok">Helyreállt</span> : <span className="adm-pill lv-crit">Nyitott</span>}</td>
                  <td><b>{KIND[i.kind] || i.kind}</b>: {i.title}{i.detail && <div className="adm-muted" style={{ fontSize: 12 }}>{i.detail}</div>}</td>
                  <td>{fmt(i.started_at)}</td>
                  <td>{i.resolved_at ? <>{fmt(i.resolved_at)}{i.resolved_by && <div className="adm-muted" style={{ fontSize: 12 }}>kézzel: {i.resolved_by}</div>}</> : '–'}</td>
                  <td>{dur((i.resolved_at ? Date.parse(i.resolved_at) : Date.parse(d.now)) - Date.parse(i.started_at))}</td>
                  <td className="num">{!i.resolved_at && <button type="button" className="adm-btn soft" disabled={busy} onClick={() => resolve(i)}>Lezárás</button>}</td>
                </tr>
              ))}
              {d.incidents.length === 0 && <tr><td colSpan={6} className="adm-empty">Az elmúlt 30 napban nem volt üzemzavar.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
