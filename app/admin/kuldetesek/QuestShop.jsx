'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CURRENCY, QUEST_DEFS, itemName, itemById } from '../../../lib/quests';
import QuestManager from './QuestManager';

const TABS = ['Bolt', 'Küldetések', 'Vásárlásaim', 'Zsetonjaim', 'Figyelmeztetéseim', 'Kezelés'];
const SORTS = [['cheap', 'Olcsók elöl'], ['pricey', 'Drágák elöl'], ['name', 'Név szerint'], ['can', 'Megvehető'], ['stock', 'Készleten']];
const day = (iso) => new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'medium', timeStyle: 'short' });
const IC = {
  spark: <><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></>,
  palette: <><circle cx="13.5" cy="6.5" r=".6" /><circle cx="17.5" cy="10.5" r=".6" /><circle cx="8.5" cy="7.5" r=".6" /><circle cx="6.5" cy="12.5" r=".6" /><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.6-.7 1.6-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1a1.6 1.6 0 0 1 1.7-1.7H16c3 0 5.6-2.5 5.6-5.6C21.9 6 17.5 2 12 2z" /></>,
  badge: <><path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" /><path d="m9 12 2 2 4-4" /></>,
  zap: <path d="M13 2 3 14h9l-1 8 10-12h-9z" />,
  gift: <><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M12 8v13" /><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" /><path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5" /></>,
  shield: <><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><path d="m9 12 2 2 4-4" /></>,
  coin: <><circle cx="12" cy="12" r="9" /><path d="M12 7v10" /><path d="M9.5 9.5h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4" /></>,
};
const Ico = ({ name }) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{IC[name] || IC.spark}</svg>;

export default function QuestShop({ isManager = false, pending = 0, balance, purchases, ledger = [], run = 0, cleanNow = true, warns, soldBy, items: shopItems = [], staff = [], me, missing, hasDiscord, selfId }) {
  const router = useRouter();
  const [tab, setTab] = useState('Bolt');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('cheap');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const post = async (body) => {
    setBusy(true); setMsg(null);
    const r = await fetch('/api/admin/quests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: 'Kész.' } : { ok: false, text: j.error || 'Hiba.' });
    if (r.ok) router.refresh();
  };

  const items = useMemo(() => {
    const list = shopItems.map((i) => ({ ...i, left: Math.max(0, i.stock - (soldBy[i.id] || 0)) }))
      .filter((i) => !q.trim() || (i.name + ' ' + i.desc).toLowerCase().includes(q.trim().toLowerCase()));
    const by = { cheap: (a, b) => a.price - b.price, pricey: (a, b) => b.price - a.price, name: (a, b) => a.name.localeCompare(b.name, 'hu'), can: (a, b) => (b.price <= balance) - (a.price <= balance) || a.price - b.price, stock: (a, b) => b.left - a.left };
    return list.sort(by[sort]);
  }, [q, sort, soldBy, balance, shopItems]);

  const history = useMemo(() => [
    ...ledger.map((l) => ({ key: 'l' + l.id, amount: l.amount, title: l.source, note: l.note, at: l.created_at })),
    ...purchases.map((p) => ({ key: 'p' + p.id, amount: -p.price, title: 'Vásárlás: ' + itemName(p.item), note: '', at: p.created_at })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at)), [ledger, purchases]);
  const promote = me?.promote ?? 0;
  const needed = 5;
  return (
    <>
      <div className="adm-top">
        <div><h1 className="adm-title">Küldetések</h1><p className="adm-lead">A zseton ({CURRENCY.sign}) a bolt valutája.</p></div>
      </div>
      {missing && <p className="adm-err">A Küldetés táblák hiányoznak: futtasd le egyszer az sql/quests.sql fájlt a Supabase SQL Editorban.</p>}
      {!hasDiscord && <p className="adm-note">Ehhez a fiókhoz nincs Discord ID rendelve, ezért az egyenleged nem látszik.</p>}

      <section className="adm-card qs">
        <div className="qs-top">
          <div className="qs-tile"><small>EGYENLEG</small><b>{balance}</b><span>{CURRENCY.name} {CURRENCY.sign}</span></div>
          {me?.promote !== undefined && <div className="qs-tile"><small>PROMOTE PONT</small><div className="adm-dots">{Array.from({ length: needed }, (_, i) => <i key={i} className={i < Math.min(promote, needed) ? 'on' : ''} />)}</div><span>{promote} / {needed}</span></div>}
          <div className="qs-tile wide"><small>EZEN A HÉTEN</small>
            <div className="qs-chips">{me ? <span className="qs-chip"><b>{me.pts}</b> / {me.goal} heti pont{me.done ? ' · megvan a heti cél' : ''}</span> : <span className="adm-muted">Nem szerepelsz a staff listán.</span>}</div>
          </div>
        </div>
        <div className="qs-tabs">
          {TABS.filter((t) => t !== 'Kezelés' || isManager).map((t) => <button key={t} className={'qs-tab' + (tab === t ? ' on' : '')} onClick={() => setTab(t)}>{t}{t === 'Figyelmeztetéseim' ? ` (${warns.length}/5)` : ''}{t === 'Kezelés' && pending > 0 ? <span className="qs-badge">{pending}</span> : null}</button>)}
        </div>
      </section>

      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'}>{msg.text}</p>}

      {tab === 'Bolt' && (
        <section className="adm-card qs">
          <div className="qs-bar">
            <input className="adm-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Keresés az ajándékok között..." />
            <div className="qs-sorts">{SORTS.map(([k, l]) => <button key={k} className={'qs-sort' + (sort === k ? ' on' : '')} onClick={() => setSort(k)}>{l}</button>)}<span className="adm-muted">{items.length} ajándék</span></div>
          </div>
          {items.length === 0 ? <p className="adm-empty">Nincs találat.</p> : items.map((i) => {
            const need = i.price - balance;
            const pct = Math.min(100, Math.round((balance / i.price) * 100));
            return (
              <div key={i.id} className="qs-item">
                <div className="qs-itop"><span className="qs-ico"><Ico name={i.icon} /></span><div><h3>{i.name}</h3><p>{i.desc}</p></div></div>
                <div className="qs-prog"><i style={{ width: pct + '%' }} /></div>
                <div className="qs-ibot">
                  <div><b className="qs-price">{i.price} {CURRENCY.name}</b> <span className="adm-muted">{i.left} db készleten</span></div>
                  {i.left === 0 ? <button className="adm-btn soft" disabled>Elfogyott</button>
                    : need > 0 ? <button className="adm-btn qs-need" disabled>+{need} {CURRENCY.name} kell</button>
                    : <button className="adm-btn" disabled={busy} onClick={() => post({ action: 'buy', item: i.id })}>Megveszem</button>}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {tab === 'Küldetések' && (
        <section className="adm-card qs">
          {QUEST_DEFS.map((d) => {
            const status = d.id === 'weekly' ? (me ? (me.done ? 'Megvan ezen a héten' : `${me.pts} / ${me.goal} heti pont`) : 'Nem szerepelsz a staff listán')
              : d.id === 'clean' ? (cleanNow ? 'Ebben a hónapban eddig tiszta' : 'Ebben a hónapban volt figyelmeztetésed')
              : `${run % 4} / 4 hét a következő jutalomig (összesen ${run} hét egymás után)`;
            return (
              <div key={d.id} className="qs-item"><div className="qs-itop"><span className="qs-ico"><Ico name="spark" /></span><div><h3>{d.name} · +{d.reward} {CURRENCY.name}</h3><p>{d.desc}</p><p className="adm-muted">{status}</p></div></div></div>
            );
          })}
        </section>
      )}

      {tab === 'Vásárlásaim' && (
        <section className="adm-card qs">
          {purchases.length === 0 ? <p className="adm-empty">Még nem vásároltál semmit.</p> : purchases.map((p) => (
            <div key={p.id} className="qs-item"><div className="qs-itop"><span className="qs-ico"><Ico name={itemById(p.item)?.icon} /></span><div><h3>{itemName(p.item)}</h3><p>{p.price} {CURRENCY.name} · {day(p.created_at)}</p></div></div></div>
          ))}
        </section>
      )}

      {tab === 'Zsetonjaim' && (
        <section className="adm-card qs">
          <div className="qs-item">
            <h3>Zsetonjaim: {balance} {CURRENCY.sign}</h3>
            <p className="adm-muted">Itt látod, honnan származik a zsetonod és mire költötted.</p>
          </div>
          {history.length === 0 ? <p className="adm-empty">Még nincs zseton-előzményed.</p> : history.map((h) => (
            <div key={h.key} className="qs-item"><div className="qs-itop"><span className="qs-ico"><Ico name="coin" /></span><div><h3>{h.amount > 0 ? '+' : ''}{h.amount} {CURRENCY.name} · {h.title}</h3><p>{h.note ? h.note + ' · ' : ''}{day(h.at)}</p></div></div></div>
          ))}
        </section>
      )}

      {isManager && tab === 'Kezelés' && <QuestManager selfId={selfId} staff={staff} items={shopItems} soldBy={soldBy} pending={pending} />}

      {tab === 'Figyelmeztetéseim' && (
        <section className="adm-card qs">
          {warns.length === 0 ? <p className="adm-empty">Nincs figyelmeztetésed.</p> : warns.map((w, i) => (
            <div key={i} className="qs-item"><h3>Figyelmeztetés {warns.length - i}</h3><p>{w.reason || '–'}</p>{w.suggestion && <p className="adm-muted">Javaslat: {w.suggestion}</p>}<p className="adm-muted">{day(w.created_at)}{w.issued_by ? ' · Kiadta: ' + w.issued_by : ''}{w.expires_at ? ' · Lejár: ' + day(w.expires_at) : ''}</p></div>
          ))}
        </section>
      )}
    </>
  );
}
