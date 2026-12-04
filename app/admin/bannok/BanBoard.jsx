'use client';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { headUrl } from '../../../lib/head';
import { useConfirm } from '../Confirm';
import ProfileSearch from './ProfileSearch';
import { peek, stash } from '../dataCache';

const call = (method, body, qs = '') => fetch('/api/admin/bans' + qs, { method, headers: { 'Content-Type': 'application/json' }, cache: 'no-store', ...(body ? { body: JSON.stringify(body) } : {}) })
  .then(async (r) => ({ ok: r.ok, status: r.status, ...(await r.json().catch(() => ({}))) }));
const DT = { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' };
const dt = (iso) => (iso ? new Date(iso).toLocaleString('hu-HU', DT) : '–');
const DAY = 86400000;
const R = { textAlign: 'right' };

// Egységes sor: a kitiltás (bans) és a kérelem (ban_requests) ugyanúgy jelenik meg a táblában.
// Az indok, a képek és a jegyzetek NEM kerülnek a táblába: csak a manager Részletek gombjával nyílnak meg.
function norm(x, kind) {
  const req = kind === 'req';
  const now = Date.now();
  const exp = x.expires_at ? Date.parse(x.expires_at) : null;
  let status;
  if (req) status = x.status === 'pending' ? ['Felülvizsgálandó', 'open'] : x.status === 'approved' ? ['Elfogadva', 'active'] : ['Elutasítva', 'closed'];
  else if (x.active && (!exp || exp > now)) status = ['Aktív', 'idle'];
  else if (x.lifted_at) status = ['Feloldva', 'active'];
  else status = ['Lejárt', 'closed'];
  const mods = x.mod1 ? [x.mod1, x.mod2].filter(Boolean) : (!req && x.banned_by ? [x.banned_by] : []);
  return {
    key: kind + x.id, kind, raw: x, name: x.mc_name, status, pending: req && x.status === 'pending', mods,
    prog: exp && status[0] === 'Aktív' ? Math.max(0, Math.min(100, Math.round(((now - Date.parse(x.created_at)) / (exp - Date.parse(x.created_at))) * 100))) : null,
    duration: exp ? `${Math.max(1, Math.round((exp - Date.parse(x.created_at)) / DAY))} nap` : 'Örök',
    started: x.created_at, at: Date.parse(x.created_at), expires: exp, left: exp && exp > now && (status[0] === 'Aktív' || (req && x.status === 'pending')) ? Math.ceil((exp - now) / DAY) : null,
  };
}

function Who({ name, sub }) {
  return <div className="bb-who"><img src={headUrl(name || 'MHF_Steve', 64)} alt="" width={40} height={40} /><div><b>{name || 'Ismeretlen játékos'}</b>{sub && <small>{sub}</small>}</div></div>;
}

function Tile({ label, value, sub, tone, onClick }) {
  const T = onClick ? 'button' : 'div';
  return <T type={onClick ? 'button' : undefined} className={'bb-tile' + (tone ? ' ' + tone : '') + (onClick ? ' click' : '')} onClick={onClick}><span>{label}</span><b>{value}</b>{sub && <small>{sub}</small>}</T>;
}

function Stats({ s }) {
  const max = Math.max(1, ...s.months.map((m) => m.count));
  const list = (rows, empty) => (rows.length
    ? <ol className="bb-rank">{rows.map((r, i) => <li key={r.name}><em>{i + 1}</em><span>{r.name}</span><b>{r.count}</b><i style={{ width: `${Math.round((r.count / rows[0].count) * 100)}%` }} /></li>)}</ol>
    : <p className="adm-empty">{empty}</p>);
  return (
    <>
      <div className="bb-tiles">
        <Tile label="Összes ban" value={s.total} sub={`${s.players} különböző játékos`} />
        <Tile label="Aktív" value={s.active} sub={`ebből végleges: ${s.permanent}`} tone="red" />
        <Tile label="Utolsó 7 nap" value={s.last7} sub={`30 nap: ${s.last30}`} />
        <Tile label="Feloldva" value={s.lifted} tone="green" />
        <Tile label="Többször bannolt" value={s.repeat} sub="játékos" />
        <Tile label="Kérelmek" value={s.requests.pending + (s.requests.changesPending || 0)} tone="orange" sub={`függő · elfogadási arány: ${s.requests.approvalRate === null ? '–' : s.requests.approvalRate + '%'}${s.requests.avgReviewHours !== null ? ` · átlag ${s.requests.avgReviewHours} óra` : ''}`} />
      </div>
      <div className="adm-two">
        <section className="adm-card">
          <h2 className="adm-h">Bannok havonta</h2>
          <div className="bb-chart">
            {s.months.map((m) => (
              <div key={m.month} className="bb-bar" title={`${m.month}: ${m.count}`}>
                <b>{m.count}</b>
                <div className="bb-barTrack"><i style={{ height: `${Math.max(3, Math.round((m.count / max) * 100))}%` }} /></div>
                <small>{m.month.slice(5)}. hó</small>
              </div>
            ))}
          </div>
        </section>
        <section className="adm-card"><h2 className="adm-h">Ki bannolt a legtöbbet</h2>{list(s.byBanner, 'Még nincs ban.')}</section>
      </div>
      <section className="adm-card"><h2 className="adm-h">Moderátorok az elfogadott bannokban</h2>{list(s.byMod, 'Még nincs elfogadott kérelem.')}</section>
    </>
  );
}

function Line({ k, v }) {
  if (!v) return null;
  return <div className="bb-kv"><span>{k}</span><b>{v}</b></div>;
}

function Meta({ k, children, right }) {
  return <div className={'bb-meta' + (right ? ' end' : '')}><span>{k}</span>{children}</div>;
}

// Csak managernek jelenik meg (a szerver a többieknek az indokot és a képeket el sem küldi).
function Details({ r, act, busy }) {
  const x = r.raw;
  const imgs = x.imgUrls?.length ? x.imgUrls.map((u, i) => <a key={u} href={u} target="_blank" rel="noreferrer">{`kép ${i + 1}`}{i < x.imgUrls.length - 1 ? ', ' : ''}</a>) : null;
  const mods = x.mod1 ? `${x.mod1}, ${x.mod2}` : null;
  return (
    <div className="bb-detail">
      {x.reason && <div className="bb-reason"><span>Indok</span><p>{x.reason}</p></div>}
      <div className="bb-kvs">
        <Line k="Képek" v={imgs} />
        <Line k="Discord ID" v={x.discord_id} />
        {r.kind === 'req' ? <>
          <Line k="Beküldte" v={x.submitted_by} />
          <Line k="2 moderátor" v={mods} />
          <Line k="Elbírálta" v={x.reviewed_by ? `${x.reviewed_by} · ${dt(x.reviewed_at)}` : null} />
          <Line k="Elbírálás jegyzete" v={x.review_note} />
        </> : <>
          <Line k="Kitiltotta" v={x.banned_by} />
          <Line k="Kérelmet beküldte" v={x.requested_by} />
          <Line k="2 moderátor" v={mods} />
          <Line k="Elfogadta" v={x.approved_by} />
          <Line k="Feloldotta" v={x.lifted_at ? `${x.lifted_by || '?'} · ${dt(x.lifted_at)}` : null} />
          <Line k="Módosította" v={x.edited_at ? `${x.edited_by || '?'} · ${dt(x.edited_at)}` : null} />
        </>}
      </div>
      {r.pending && (
        <div className="bb-decide">
          <button className="adm-btn green" disabled={busy} onClick={() => act('approve', x)}>Elfogadás</button>
          <button className="adm-btn soft" disabled={busy} onClick={() => act('reject', x)}>Elutasítás</button>
        </div>
      )}
    </div>
  );
}

function BanTable({ rows, empty, manager, admin = false, me, act, busy }) {
  const [open, setOpen] = useState(null);
  if (!rows?.length) return <p className="adm-empty">{empty}</p>;
  const canCancel = (r) => !manager && r.pending && r.raw.submitted_by === me;
  return (
    <div className="bb-list">
      {rows.map((r) => {
        const isOpen = manager && open === r.key;
        return (
          <article key={r.key} className={'bb-row ' + r.status[1] + (isOpen ? ' open' : '')}>
            <div className="bb-main">
              <Who name={r.name} />
              <span className={'adm-pill ' + r.status[1]}>{r.status[0]}</span>
              <Meta k="Időtartam" right><b>{r.duration}</b></Meta>
              <Meta k="Kezdet" right><b>{dt(r.started)}</b></Meta>
              <Meta k="Lejárat" right>{r.expires ? <><b>{dt(r.expires)}</b>{r.left !== null && <small>még {r.left} nap</small>}</> : <b>Nincs</b>}</Meta>
              <Meta k="Moderátor" right>{r.mods.length ? <><b>{r.mods[0]}</b>{r.mods[1] && <small>{r.mods[1]}</small>}</> : <span className="adm-muted">–</span>}</Meta>
              <div className="bb-acts">
                {admin && r.kind === 'ban' && <a className="adm-btn soft" href={`/admin/bannok/${r.raw.id}`}>Ban oldal</a>}
                {manager && <button className="adm-btn soft" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.key)}>{isOpen ? 'Bezár' : 'Részletek'}</button>}
                {canCancel(r) && <button className="adm-btn soft" disabled={busy} onClick={() => act('cancel', r.raw)}>Visszavonás</button>}
              </div>
            </div>
            {r.prog !== null && <div className="bb-prog" title={`${r.prog}% letelt`}><i style={{ width: `${r.prog}%` }} /></div>}
            {isOpen && <Details r={r} act={act} busy={busy} />}
          </article>
        );
      })}
    </div>
  );
}

const KIND = { unban: 'Feloldás', edit: 'Módosítás', resend: 'Újraküldés' };
const CST = { pending: ['Felülvizsgálandó', 'open'], approved: ['Elfogadva', 'active'], rejected: ['Elutasítva', 'closed'] };

// Módosítási kérelmek (feloldás / szerkesztés / újraküldés): az elbírálás a manager dolga.
function ChangeTable({ rows, empty, manager, me, act, busy }) {
  const [open, setOpen] = useState(null);
  if (!rows?.length) return <p className="adm-empty">{empty}</p>;
  const canCancel = (r) => r.status === 'pending' && r.submitted_by === me && !manager;
  return (
    <div className="bb-list">
      {rows.map((r) => {
        const isOpen = open === r.id;
        return (
          <article key={r.id} className={'bb-row ' + CST[r.status][1] + (isOpen ? ' open' : '')}>
            <div className="bb-main chg">
              <Who name={r.mc_name} />
              <span className={'adm-pill ' + CST[r.status][1]}>{CST[r.status][0]}</span>
              <Meta k="Művelet" right><b>{KIND[r.kind] || r.kind}</b></Meta>
              <Meta k="Beküldte" right><b>{r.submitted_by}</b></Meta>
              <Meta k="Kérelem ideje" right><b>{dt(r.created_at)}</b></Meta>
              <div className="bb-acts">
                {(manager || r.submitted_by === me) && <button className="adm-btn soft" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.id)}>{isOpen ? 'Bezár' : 'Részletek'}</button>}
                {canCancel(r) && <button className="adm-btn soft" disabled={busy} onClick={() => act('cancel', r, 'change')}>Visszavonás</button>}
              </div>
            </div>
            {isOpen && (
              <div className="bb-detail">
                {r.note && <div className="bb-reason"><span>{r.kind === 'unban' ? 'Feloldás indoka' : 'Megjegyzés'}</span><p>{r.note}</p></div>}
                <div className="bb-kvs">
                  <Line k="Discord ID" v={r.discord_id} />
                  {r.kind === 'edit' && r.payload && <>
                    <Line k="Új indok" v={r.payload.reason} />
                    <Line k="Új lejárat" v={r.payload.expires_at ? dt(r.payload.expires_at) : 'Végleges'} />
                    <Line k="Képek száma" v={String((r.payload.images || []).length)} />
                  </>}
                  <Line k="Elbírálta" v={r.reviewed_by ? `${r.reviewed_by} · ${dt(r.reviewed_at)}` : null} />
                  <Line k="Elbírálás jegyzete" v={r.review_note} />
                </div>
                {manager && r.status === 'pending' && (
                  <div className="bb-decide">
                    <button className="adm-btn green" disabled={busy} onClick={() => act('approve', r, 'change')}>Elfogadás</button>
                    <button className="adm-btn soft" disabled={busy} onClick={() => act('reject', r, 'change')}>Elutasítás</button>
                  </div>
                )}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}

function PlayerHistory({ table }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const search = async () => {
    const t = q.trim();
    if (!t) return;
    setErr('');
    const r = await call('GET', null, `?player=${encodeURIComponent(t)}`);
    if (!r.ok) return setErr(r.error || 'Hiba.');
    setRows(r.playerBans || []);
  };
  return (
    <section className="adm-card">
      <h2 className="adm-h">Játékos ban előzményei</h2>
      <div className="bb-search">
        <input className="adm-input" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && search()} placeholder="Minecraft név vagy Discord ID" maxLength={40} />
        <button className="adm-btn" disabled={!q.trim()} onClick={search}>Keresés</button>
      </div>
      {err && <p className="adm-err">{err}</p>}
      {rows && table(rows.map((b) => norm(b, 'ban')), 'Ehhez a játékoshoz nincs rögzített ban.')}
    </section>
  );
}

export default function BanBoard() {
  const [confirm, confirmEl] = useConfirm();
  const [d, setD] = useState(() => peek('/api/admin/bans'));
  const [tab, setTab] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await call('GET');
    if (r.status === 401) return window.location.reload();
    if (!r.ok) return setMsg({ ok: false, text: r.error || 'Hiba a betöltésnél.' });
    stash('/api/admin/bans', r);
    setD(r);
  }, []);
  useEffect(() => { load(); }, [load]);

  const act = async (action, r, scope = 'ban') => {
    let note = '';
    const chg = scope === 'change';
    const what = chg ? ({ unban: 'feloldása', edit: 'módosítása', resend: 'újraküldése' }[r.kind] || 'módosítása') : 'kitiltása';
    if (action === 'approve' && !(await confirm({ title: chg ? 'Módosítás elfogadása' : 'Ban elfogadása', message: chg ? `${r.mc_name || r.discord_id} kitiltásának ${what} azonnal végrehajtódik. Folytatod?` : `${r.mc_name || r.discord_id} kitiltása érvénybe lép, és a bot kiküldi. Folytatod?`, confirmLabel: 'Elfogadás' }))) return;
    if (action === 'reject') { note = window.prompt('Elutasítás indoka (nem kötelező):') ; if (note === null) return; }
    if (action === 'cancel' && !(await confirm({ title: 'Kérelem visszavonása', message: 'A kérelem nem kerül elbírálásra. Folytatod?', confirmLabel: 'Visszavonás', danger: true }))) return;
    setBusy(true); setMsg(null);
    const res = await call('POST', { action, id: r.id, note, ...(chg ? { scope: 'change' } : {}) });
    setBusy(false);
    setMsg(res.ok ? { ok: true, text: chg ? { approve: 'Módosítás elfogadva és végrehajtva.', reject: 'Módosítási kérelem elutasítva.', cancel: 'Kérelem visszavonva.' }[action] : { approve: 'Ban elfogadva, a játékos ki van tiltva.', reject: 'Kérelem elutasítva.', cancel: 'Kérelem visszavonva.' }[action] } : { ok: false, text: res.error || 'Hiba.' });
    load();
  };

  if (!d) return <><h1 className="adm-title">Bannok</h1>{msg && <p className="adm-err">{msg.text}</p>}{!msg && <p className="adm-muted">Betöltés…</p>}</>;
  const full = d.me.full;
  const manager = d.me.manager;
  const table = (rows, empty) => <BanTable rows={rows} empty={empty} manager={manager} admin={d.me.admin} me={d.me.name} act={act} busy={busy} />;
  const changeTable = (rows, empty) => <ChangeTable rows={rows} empty={empty} manager={manager} me={d.me.name} act={act} busy={busy} />;
  const req = (r) => norm(r, 'req');
  const ban = (b) => norm(b, 'ban');

  // Összes: függő és elutasított kérelmek + minden kitiltás (az elfogadott kérelmek a kitiltásként szerepelnek, így nincs duplikáció)
  let all = [];
  if (full) {
    const bans = new Map();
    for (const b of [...(d.active || []), ...(d.history || [])]) bans.set(b.id, b);
    all = [...d.pending.map(req), ...d.reviewed.filter((r) => r.status === 'rejected').map(req), ...[...bans.values()].map(ban)].sort((a, b) => b.at - a.at);
  }
  const tabs = full
    ? [['all', 'Összes', all.length], ['pending', 'Felülvizsgálatra várók', d.pending.length, true], ['changes', 'Módosítási kérelmek', d.changesPending?.length || 0, true], ['active', 'Aktívak', d.active.length], ['history', 'Előzmények'], ['stats', 'Statisztika'], ['player', 'Játékos keresés']]
    : [['mine', 'Saját kérelmeim']];
  const cur = tab || tabs[0][0];

  return (
    <>
      {confirmEl}
      <div className="adm-top">
        <div>
          <h1 className="adm-title">Bannok</h1>
          <p className="adm-lead">{full ? `Ban, feloldás, módosítás és újraküldés csak a manager elfogadása után lép érvénybe.${manager ? ' Az indok és a további adatok a Részletek gombbal nyílnak meg.' : ''}` : 'Ban kérelmet a Keresés és tierek oldalon, a játékosnál tudsz beküldeni. A kitiltás csak akkor lép életbe, ha a manager elfogadja.'}</p>
        </div>
        <button className="adm-btn soft" onClick={load}>Frissítés</button>
      </div>
      {d.me.admin && <ProfileSearch />}
      {d.setupMissing && <p className="adm-err">{d.setupText}</p>}
      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'}>{msg.text}</p>}
      {full && (
        <div className="bb-tiles four">
          <Tile label="Aktív kitiltás" value={d.active.length} tone="red" onClick={() => setTab('active')} />
          <Tile label="Elbírálásra vár" value={d.pending.length} tone={d.pending.length ? 'orange' : ''} onClick={() => setTab('pending')} />
          <Tile label="Módosítási kérelem" value={d.changesPending?.length || 0} tone={d.changesPending?.length ? 'orange' : ''} onClick={() => setTab('changes')} />
          <Tile label="Utolsó 7 nap" value={d.stats?.last7 ?? '–'} sub={d.stats ? `30 nap: ${d.stats.last30}` : undefined} onClick={() => setTab('stats')} />
        </div>
      )}
      {tabs.length > 1 && <div className="bb-tabs" role="tablist">{tabs.map(([k, l, n, hot]) => <button key={k} role="tab" aria-selected={cur === k} className={cur === k ? 'on' : ''} onClick={() => setTab(k)}>{l}{n !== undefined && <em className={hot && n ? 'hot' : ''}>{n}</em>}</button>)}</div>}

      {cur === 'mine' && <>
        <section className="adm-card"><h2 className="adm-h">Saját ban kérelmeim</h2>{table(d.mine.map(req), 'Még nem küldtél be ban kérelmet.')}</section>
        <section className="adm-card"><h2 className="adm-h">Saját módosítási kérelmeim</h2><p className="adm-note">Kitiltás feloldását, módosítását és újraküldését a manager fogadja el.</p>{changeTable(d.mineChanges || [], 'Még nem küldtél be módosítási kérelmet.')}</section>
      </>}
      {cur === 'changes' && (
        <>
          <section className="adm-card">
            <h2 className="adm-h">Felülvizsgálatra váró módosítások</h2>
            {!manager && d.changesPending?.length > 0 && <p className="adm-note">Az elbírálást a manager végzi, te csak nézheted.</p>}
            {changeTable(d.changesPending || [], 'Nincs felülvizsgálatra váró módosítási kérelem.')}
          </section>
          <section className="adm-card"><h2 className="adm-h">Elbírált módosítások</h2>{changeTable(d.changesReviewed || [], 'Még nincs elbírált módosítási kérelem.')}</section>
        </>
      )}
      {cur === 'all' && <section className="adm-card"><h2 className="adm-h">Összes ban</h2><p className="adm-note">Függő és elutasított kérelmek, aktív és korábbi kitiltások egy helyen (legutóbbi 300 kitiltás + az összes aktív).</p>{table(all, 'Még nincs ban.')}</section>}
      {cur === 'pending' && (
        <>
          <section className="adm-card">
            <h2 className="adm-h">Felülvizsgálatra várók</h2>
            {!manager && d.pending.length > 0 && <p className="adm-note">Az elbírálást a manager végzi, te csak nézheted.</p>}
            {table(d.pending.map(req), 'Nincs felülvizsgálatra váró ban.')}
          </section>
          <section className="adm-card"><h2 className="adm-h">Elbírált kérelmek</h2>{table(d.reviewed.map(req), 'Még nincs elbírált kérelem.')}</section>
        </>
      )}
      {cur === 'active' && <section className="adm-card"><h2 className="adm-h">Aktív kitiltások</h2>{table(d.active.map(ban), 'Nincs aktív kitiltás.')}</section>}
      {cur === 'history' && <section className="adm-card"><h2 className="adm-h">Ban előzmények</h2><p className="adm-note">Az utolsó 300 kitiltás. Egy adott játékos teljes előzménye a Játékos keresés fülön van.</p>{table(d.history.map(ban), 'Még nincs ban.')}</section>}
      {cur === 'stats' && <Stats s={d.stats} />}
      {cur === 'player' && <PlayerHistory table={table} />}
    </>
  );
}
