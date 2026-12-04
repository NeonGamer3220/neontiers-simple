'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { tierColor } from '../../../lib/tiers';
import { useReauth } from '../Reauth';

const HEADERS = { 'Content-Type': 'application/json' };
const fmt = (iso) => new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'medium', timeStyle: 'short' });
const STATUS = {
  change: ['Visszaáll', '#5be08a'],
  first: ['Nincs korábbi', '#ffd86b'],
  conflict: ['Kimarad: újabb módosítás', '#ff5555'],
  same: ['Már így áll', '#8a93a3'],
};
const Tier = ({ t }) => (t ? <b style={{ color: tierColor(t) }}>{t}</b> : <span className="adm-muted">nincs</span>);

export default function RollbackManager({ modes = [], recent = [] }) {
  const router = useRouter();
  const [reauth, reauthEl] = useReauth();
  const [f, setF] = useState({ from: '', to: '', gamemode: '', includeFirst: false });
  const [plan, setPlan] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setPlan(null); setMsg(null); };
  const body = (action, extra = {}) => ({ action, from: f.from ? new Date(f.from).toISOString() : '', to: f.to ? new Date(f.to).toISOString() : '', gamemode: f.gamemode, includeFirst: f.includeFirst, ...extra });

  const call = async (payload) => {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch('/api/admin/tier-visszaallitas', { method: 'POST', headers: HEADERS, body: JSON.stringify(payload) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setMsg({ ok: false, text: j.error || 'Hiba.' }); return null; }
      return j;
    } catch { setMsg({ ok: false, text: 'Hálózati hiba.' }); return null; } finally { setBusy(false); }
  };

  const preview = async () => { const j = await call(body('preview')); if (j) setPlan(j); };
  const apply = async () => {
    const confirm = await reauth({ title: 'Tier visszaállítás', message: `${plan.summary.willApply} tier áll vissza a megadott tartomány előtti állapotra. Ezt a műveletet megerősítéssel kell jóváhagynod.` });
    if (!confirm) return;
    const j = await call(body('apply', { confirm }));
    if (!j) return;
    setMsg({ ok: !j.failed, text: `${j.done} tier visszaállítva${j.failed ? `, ${j.failed} sikertelen` : ''}.` });
    setPlan(null);
    router.refresh();
  };

  const s = plan?.summary;
  return (
    <>
      {reauthEl}
      <div>
        <p className="adm-lead">Egy dátumtól dátumig minden tier módosítás visszaállítása a <b>kezdő dátum előtti</b> állapotra. Először mindig előnézetet kapsz, a végrehajtáshoz passkey vagy 6 jegyű kód kell. Ha egy játékosnál a tartomány <b>után</b> is volt módosítás, az kimarad, hogy az újabb eredményt ne írjuk felül.</p>
      </div>

      <section className="adm-card">
        <h2 className="adm-h">Tartomány</h2>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div><label className="adm-label">Kezdő dátum</label><input className="adm-input" type="datetime-local" value={f.from} onChange={(e) => set('from', e.target.value)} /></div>
          <div><label className="adm-label">Záró dátum</label><input className="adm-input" type="datetime-local" value={f.to} onChange={(e) => set('to', e.target.value)} /></div>
          <div><label className="adm-label">Játékmód</label>
            <select className="adm-input" value={f.gamemode} onChange={(e) => set('gamemode', e.target.value)}>
              <option value="">Minden játékmód</option>
              {modes.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <button className="adm-btn" disabled={busy || !f.from || !f.to} onClick={preview}>{busy && !plan ? 'Számolás…' : 'Előnézet'}</button>
        </div>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 14, fontSize: 13 }}>
          <input type="checkbox" checked={f.includeFirst} onChange={(e) => set('includeFirst', e.target.checked)} />
          Az első eredmény is törlődjön, ha a játékosnak nem volt korábbi eredménye (a tier teljesen eltávolítva)
        </label>
      </section>

      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'}>{msg.text}</p>}

      {plan && (
        <section className="adm-card">
          <h2 className="adm-h">Előnézet</h2>
          <p className="adm-muted">{s.events} módosítás, {s.pairs} játékos–játékmód pár érintett: <b>{s.change}</b> visszaáll, <b>{s.first}</b> nincs korábbi eredmény{f.includeFirst ? ' (törlődik)' : ' (kimarad)'}, <b>{s.conflict}</b> kimarad (újabb módosítás), <b>{s.same}</b> már így áll.</p>
          {plan.rows.length === 0 ? <p className="adm-empty">Ebben a tartományban nem volt tier módosítás.</p> : (
            <div style={{ marginTop: 10, display: 'grid', gap: 6 }}>
              {plan.rows.map((r) => {
                const [label, color] = STATUS[r.status];
                const on = r.apply;
                return (
                  <div key={r.discord_id + r.gamemode} style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', padding: '8px 12px', borderRadius: 12, background: '#ffffff08', opacity: on ? 1 : 0.6 }}>
                    <b style={{ minWidth: 150 }}>{r.name}</b>
                    <span className="adm-muted" style={{ minWidth: 110 }}>{r.gamemode}</span>
                    <span><Tier t={r.current} /> → <Tier t={r.target} /></span>
                    <span className="adm-muted">{r.changes}× módosítva</span>
                    <span style={{ marginLeft: 'auto', color, fontSize: 12 }}>{label}</span>
                  </div>
                );
              })}
              {plan.truncated && <p className="adm-muted">Csak az első 400 sor látszik, a végrehajtás mindegyikre vonatkozik.</p>}
            </div>
          )}
          <div style={{ marginTop: 16 }}>
            <button className="adm-btn" disabled={busy || !s.willApply} onClick={apply}>{s.willApply} tier visszaállítása</button>
          </div>
        </section>
      )}

      <section className="adm-card">
        <h2 className="adm-h">Korábbi visszaállítások</h2>
        {recent.length === 0 ? <p className="adm-empty">Még nem volt visszaállítás.</p> : recent.map((x) => (
          <div key={x.id} style={{ padding: '8px 0', borderTop: '1px solid #ffffff10' }}><b>{x.actor}</b> <span className="adm-muted">· {fmt(x.created_at)}</span><div className="adm-muted">{x.detail}</div></div>
        ))}
      </section>
    </>
  );
}
