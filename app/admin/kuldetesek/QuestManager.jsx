'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CURRENCY } from '../../../lib/quests';
import { useConfirm } from '../Confirm';
import QuestPurchases from './QuestPurchases';

const day = (iso) => new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'medium', timeStyle: 'short' });

export default function QuestManager({ selfId = '', staff = [], items = [], soldBy = {}, pending = 0 }) {
  const router = useRouter();
  const [view, setView] = useState('Vásárlások');
  const [confirm, confirmEl] = useConfirm();
  const [id, setId] = useState(selfId);
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [adj, setAdj] = useState({ amount: '', source: '' });
  const [bal, setBal] = useState('');
  const [weeks, setWeeks] = useState('');
  const [reward, setReward] = useState(false);
  const [shop, setShop] = useState({});

  const call = async (body) => {
    const r = await fetch('/api/admin/quests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    return { ok: r.ok, j };
  };
  const load = async (target = id) => {
    const r = await call({ action: 'inspect', discord_id: target });
    if (r.ok) setData({ ...r.j, id: target }); else { setData(null); setMsg({ ok: false, text: r.j.error || 'Hiba.' }); }
  };
  const act = async (body, done = 'Kész.') => {
    setBusy(true); setMsg(null);
    const r = await call(body);
    if (r.ok) { setMsg({ ok: true, text: done }); if (body.discord_id) await load(body.discord_id); router.refresh(); }
    else setMsg({ ok: false, text: r.j.error || 'Hiba.' });
    setBusy(false);
    return r.ok;
  };
  const player = () => ({ discord_id: data?.id });
  const mismatch = data ? data.balance - data.derived : 0;
  const p = data?.progress;

  return (
    <>
      {confirmEl}
      <div className="adm-seg qs-views">
        {['Vásárlások', 'Játékosok', 'Bolt'].map((v) => <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>{v}{v === 'Vásárlások' && pending > 0 ? ` (${pending})` : ''}</button>)}
      </div>

      {view === 'Vásárlások' && <QuestPurchases />}

      {view === 'Játékosok' && <>
      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'}>{msg.text}</p>}

      <section className="adm-card qs">
        <h3>Játékos kiválasztása</h3>
        <div className="adm-prow" style={{ justifyContent: 'flex-start', gap: 10 }}>
          <select className="adm-input sm" style={{ minWidth: 200 }} value={staff.some((a) => a.id === id) ? id : ''} onChange={(e) => e.target.value && setId(e.target.value)}>
            <option value="">Staff a listából...</option>
            {staff.map((a) => <option key={a.id} value={a.id}>{a.username}</option>)}
          </select>
          <input className="adm-input sm" style={{ width: 220 }} value={id} onChange={(e) => setId(e.target.value.trim())} placeholder="Discord ID" inputMode="numeric" />
          <button className="adm-btn" disabled={busy || !/^\d{15,22}$/.test(id)} onClick={() => { setMsg(null); load(); }}>Betöltés</button>
        </div>
      </section>

      {data && (
        <>
          <section className="adm-card qs">
            <h3>Zseton</h3>
            <div className="qs-top">
              <div className="qs-tile"><small>EGYENLEG</small><b>{data.balance}</b><span>{CURRENCY.name} {CURRENCY.sign}</span></div>
              <div className="qs-tile"><small>NAPLÓ SZERINT</small><b>{data.derived}</b><span>jóváírások {data.ledgerSum} − költés {data.spent}</span></div>
            </div>
            {mismatch !== 0 && (
              <div className="qs-item">
                <p className="adm-err">Az egyenleg ({data.balance}) nem egyezik a naplóval ({data.derived}): {mismatch > 0 ? '+' : ''}{mismatch} {CURRENCY.name} eltérés.</p>
                <div><button className="adm-btn warn" disabled={busy} onClick={async () => { if (await confirm({ title: 'Egyenleg javítása', message: `Az egyenleg ${data.derived} lesz a napló szerint.`, confirmLabel: 'Javítás', danger: false })) act({ action: 'repair', ...player() }, 'Az egyenleg a napló szerint javítva.'); }}>Javítás a napló szerint</button></div>
              </div>
            )}
            <div className="qs-grant">
              <h4>Hozzáadás / levonás (negatív szám = levonás)</h4>
              <div className="adm-prow" style={{ justifyContent: 'flex-start', gap: 10 }}>
                <input className="adm-input sm" style={{ width: 120 }} value={adj.amount} onChange={(e) => setAdj({ ...adj, amount: e.target.value })} placeholder="pl. 10 vagy -5" inputMode="numeric" />
                <input className="adm-input sm" style={{ width: 240 }} value={adj.source} onChange={(e) => setAdj({ ...adj, source: e.target.value })} placeholder="Indok (a naplóban látszik)" maxLength={80} />
                <button className="adm-btn" disabled={busy || !adj.amount} onClick={async () => { if (await act({ action: 'adjust', ...player(), amount: Number(adj.amount), source: adj.source })) setAdj({ amount: '', source: '' }); }}>Mentés</button>
              </div>
            </div>
            <div className="qs-grant">
              <h4>Egyenleg beállítása / reset</h4>
              <div className="adm-prow" style={{ justifyContent: 'flex-start', gap: 10 }}>
                <input className="adm-input sm" style={{ width: 120 }} value={bal} onChange={(e) => setBal(e.target.value)} placeholder="Új egyenleg" inputMode="numeric" />
                <button className="adm-btn" disabled={busy || bal === ''} onClick={async () => { if (await act({ action: 'set_balance', ...player(), balance: Number(bal) })) setBal(''); }}>Beállítás</button>
                <button className="adm-btn danger" disabled={busy || data.balance === 0} onClick={async () => { if (await confirm({ title: 'Zseton reset', message: `A ${data.balance} zseton 0-ra áll (naplózva).`, confirmLabel: 'Reset' })) act({ action: 'reset_balance', ...player() }, 'Zseton nullázva.'); }}>Zseton reset</button>
              </div>
            </div>
          </section>

          <section className="adm-card qs">
            <h3>Küldetés-progress</h3>
            <div className="qs-item">
              <h3>Heti cél ({p.week})</h3>
              <p className="adm-muted">{p.weekDone ? 'Megjelölve / kiadva ezen a héten.' : p.weekVoided ? 'Érvénytelenítve ezen a héten.' : 'Ezen a héten még nincs megjelölve.'}</p>
              <div className="adm-prow" style={{ justifyContent: 'flex-start', gap: 10 }}>
                <label className="adm-muted"><input type="checkbox" checked={reward} onChange={(e) => setReward(e.target.checked)} /> jutalommal együtt</label>
                <button className="adm-btn" disabled={busy || p.weekDone} onClick={() => act({ action: 'set_week', ...player(), done: true, reward }, 'Heti cél megjelölve.')}>Megjelölés teljesítettnek</button>
                <button className="adm-btn soft" disabled={busy || p.weekVoided} onClick={() => act({ action: 'set_week', ...player(), done: false }, 'Heti cél érvénytelenítve (a kiadott zseton megmarad).')}>Érvénytelenítés</button>
              </div>
            </div>
            <div className="qs-item">
              <h3>Streak: {p.run} hét egymás után</h3>
              <p className="adm-muted">A beállítás az aktuális hetet is beleszámolja, és nem vált ki azonnali streak-jutalmat.</p>
              <div className="adm-prow" style={{ justifyContent: 'flex-start', gap: 10 }}>
                <input className="adm-input sm" style={{ width: 110 }} value={weeks} onChange={(e) => setWeeks(e.target.value)} placeholder="Hetek (0-52)" inputMode="numeric" />
                <button className="adm-btn" disabled={busy || weeks === ''} onClick={async () => { if (await act({ action: 'set_streak', ...player(), weeks: Number(weeks) })) setWeeks(''); }}>Streak beállítása</button>
                <button className="adm-btn danger" disabled={busy} onClick={async () => { if (await confirm({ title: 'Progress nullázása', message: 'A streak és az aktuális heti cél nullázódik. A kiadott zseton megmarad.', confirmLabel: 'Nullázás' })) act({ action: 'reset_progress', ...player() }, 'Küldetés-progress nullázva.'); }}>Progress nullázása</button>
              </div>
            </div>
            <p className="adm-muted">Tiszta hónap ({p.cleanKey}): {p.cleanPaid ? 'jutalom kiadva' : 'még nincs kiadva'}.</p>
          </section>

          <section className="adm-card qs">
            <h3>Utolsó mozgások</h3>
            {data.ledger.length === 0 && data.purchases.length === 0 ? <p className="adm-empty">Nincs előzmény.</p> : (
              <>
                {data.ledger.map((l) => <div key={'l' + l.id} className="qs-item"><h3>{l.amount > 0 ? '+' : ''}{l.amount} {CURRENCY.name} · {l.source}</h3><p>{l.note ? l.note + ' · ' : ''}{day(l.created_at)}</p></div>)}
                {data.purchases.map((x) => <div key={'p' + x.id} className="qs-item"><h3>-{x.price} {CURRENCY.name} · Vásárlás: {x.name}</h3><p>{day(x.created_at)}</p></div>)}
              </>
            )}
          </section>
        </>
      )}
      </>}

      {view === 'Bolt' && <>
      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'}>{msg.text}</p>}
      <section className="adm-card qs">
        <h3>Bolt: ár és készlet</h3>
        {items.map((i) => {
          const sold = soldBy[i.id] || 0;
          const left = Math.max(0, i.stock - sold);
          const v = shop[i.id] || {};
          return (
            <div key={i.id} className="qs-item">
              <h3>{i.name}</h3>
              <p className="adm-muted">Most: {i.price} {CURRENCY.name} · {left} db készleten · {sold} db eladva</p>
              <div className="adm-prow" style={{ justifyContent: 'flex-start', gap: 10 }}>
                <input className="adm-input sm" style={{ width: 110 }} value={v.price ?? ''} onChange={(e) => setShop({ ...shop, [i.id]: { ...v, price: e.target.value } })} placeholder="Új ár" inputMode="numeric" />
                <input className="adm-input sm" style={{ width: 140 }} value={v.remaining ?? ''} onChange={(e) => setShop({ ...shop, [i.id]: { ...v, remaining: e.target.value } })} placeholder="Készlet (db)" inputMode="numeric" />
                <button className="adm-btn" disabled={busy || (v.price ?? '') === '' && (v.remaining ?? '') === ''} onClick={async () => { if (await act({ action: 'shop_item', item: i.id, price: v.price, remaining: v.remaining })) setShop({ ...shop, [i.id]: {} }); }}>Mentés</button>
                <button className="adm-btn soft" disabled={busy} onClick={() => act({ action: 'shop_reset', item: i.id }, 'Visszaállítva az alapra.')}>Alap</button>
              </div>
            </div>
          );
        })}
      </section>
      </>}
    </>
  );
}
