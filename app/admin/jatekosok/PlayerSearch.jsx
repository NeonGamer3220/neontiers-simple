'use client';
import { useConfirm } from '../Confirm';
import { useCallback, useEffect, useRef, useState } from 'react';
import GmIcon from '../../../components/GmIcon';
import Head from '../../../components/Head';
import { BAN_IMAGE_TYPES, BAN_MAX_IMAGES, BAN_MAX_IMAGE_BYTES, BAN_MAX_TOTAL_BYTES, BAN_REASON_MAX, BAN_REASON_MIN } from '../../../lib/bans';
import TierIcon from '../../../components/TierIcon';
import { GAMEMODES, POINTS, fmtPoints, isHighLadder, tierColor } from '../../../lib/tiers';
import { FIGHT_MAX_PER_TIER, FIGHT_NOTE_MAX, NOTE_ONLY_MAX, NOTE_MAX_PER_TIER, ftFor, scoresFor, fightTiers, highTiers, savedTier, validateHigh, resultMismatch, REASON_MIN, REASON_MAX } from '../../../lib/highresult';
import { headUrl } from '../../../lib/head';

const TIERS = Object.keys(POINTS).filter((t) => !/^R?[LH]T6$/.test(t));
const call = (body) => fetch('/api/admin/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  .then(async (r) => ({ ok: r.ok, ...(await r.json().catch(() => ({}))) }));

const cdPost = (body) => fetch('/api/admin/cooldowns', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  .then(async (r) => ({ ok: r.ok, ...(await r.json().catch(() => ({}))) }));
const cdLeft = (iso) => {
  const m = Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 60000));
  if (m < 60) return `${m} perc`;
  if (m < 24 * 60) return `${Math.ceil(m / 60)} óra`;
  return `${Math.ceil(m / 1440)} nap`;
};
const CD_PRESETS = [7, 14, 30, 60];

const totalPoints = (tiers) => Object.values(tiers).reduce((s, t) => s + (POINTS[t] || 0), 0);
const bestTier = (tiers) => Object.values(tiers).sort((a, b) => (POINTS[b] || 0) - (POINTS[a] || 0))[0] || null;
function Ava({ p, size }) {
  if (p.mc_uuid) return <Head id={/^pending-/.test(p.mc_uuid) ? p.mc_name : p.mc_uuid} size={size > 48 ? 128 : 64} width={size} height={size} />;
  if (p.discord_avatar) return <img src={p.discord_avatar} alt="" width={size} height={size} />;
  const ch = String(p.mc_name || p.discord_name || '?').slice(0, 1).toUpperCase();
  return <span className="adm-ava" style={{ width: size, height: size, fontSize: Math.round(size * 0.45) }} aria-hidden="true">{ch}</span>;
}
const fmtDate = (iso) => new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'medium', timeStyle: 'short' });

export default function PlayerSearch({ initialQuery = '', canDelete, canUnban, canCooldown = false, reviewBans = false, reviewChanges = false, lockSelf = false, selfId = '', selfUuid = '' }) {
  const isSelf = (p) => lockSelf && Boolean(p) && ((selfId && p.discord_id === selfId) || (selfUuid && p.mc_uuid === selfUuid));
  const [confirm, confirmEl] = useConfirm();
  const [q, setQ] = useState(initialQuery);
  const autoPick = useRef(Boolean(initialQuery)); // mélylinkről (?q=) érkezve, egyetlen találatnál rögtön megnyitjuk a játékost
  const [hits, setHits] = useState([]);
  const [sel, setSel] = useState(null);
  const [bansReady, setBansReady] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [banOpen, setBanOpen] = useState(false);
  const [none, setNone] = useState(false);
  const seq = useRef(0);

  const fetchPlayers = async (query) => {
    const r = await fetch(`/api/admin/players?mode=all&q=${encodeURIComponent(query)}`, { cache: 'no-store' });
    if (r.status === 401) { window.location.reload(); return null; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setMsg({ ok: false, text: j.error || 'Hiba a keresésnél.' }); return null; }
    setBansReady(j.bansReady !== false);
    return j.players;
  };

  useEffect(() => {
    const query = q.trim();
    const n = ++seq.current;
    if (query.length < 2) { setHits([]); setNone(false); return; }
    const t = setTimeout(async () => {
      const r = await fetch(`/api/admin/players?mode=all&q=${encodeURIComponent(query)}`, { cache: 'no-store' }).catch(() => null);
      if (!r || n !== seq.current) return;
      if (r.status === 401) return window.location.reload();
      const j = await r.json().catch(() => null);
      if (n !== seq.current || !r.ok || !j?.players) return;
      setBansReady(j.bansReady !== false);
      if (autoPick.current) { autoPick.current = false; if (j.players.length === 1) { pick(j.players[0]); return; } }
      setHits(j.players.slice(0, 8)); setNone(j.players.length === 0);
    }, 600);
    return () => clearTimeout(t);
  }, [q]);

  const pick = (p) => { seq.current++; setSel(p); setHits([]); setNone(false); setMsg(null); };

  const open = async (e) => {
    e?.preventDefault();
    const query = q.trim();
    if (!query || busy) return;
    seq.current++; setNone(false);
    setBusy(true); setMsg(null); setHits([]); setSel(null);
    const list = await fetchPlayers(query);
    setBusy(false);
    if (!list) return;
    if (list.length === 0) return setMsg({ ok: false, text: 'Nincs ilyen játékos.' });
    const lq = query.toLowerCase();
    const exact = list.find((p) => p.mc_name?.toLowerCase() === lq || p.discord_id === query || p.discord_name?.toLowerCase() === lq);
    if (exact || list.length === 1) setSel(exact || list[0]);
    else setHits(list);
  };

  const refresh = async (id) => {
    const list = await fetchPlayers(id);
    const p = list?.find((x) => x.discord_id === id);
    if (p) { setSel(p); setHits((h) => h.map((x) => (x.discord_id === id ? p : x))); }
  };

  const act = async (body, confirmText, okText = 'Mentve.') => {
    if (confirmText && !(await confirm({ message: confirmText, confirmLabel: 'Igen' }))) return false;
    const r = await call(body);
    setMsg(r.ok ? { ok: true, text: okText } : { ok: false, text: r.error || 'Hiba.' });
    if (r.ok) {
      if (body.action === 'deletePlayer') { setSel(null); setHits([]); }
      else await refresh(body.discord_id);
    }
    return r.ok;
  };

  return (
    <>
      {confirmEl}
      <section className="adm-card">
        <h1 className="adm-h ps-title">Játékos kezelése</h1>
        <form className="ps-row" onSubmit={open}>
          <div className="ps-search">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input className="adm-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Minecraft név, Discord név vagy Discord ID…" maxLength={40} autoFocus autoComplete="off" spellCheck={false}
              aria-label="Játékos keresése" />
          </div>
          <button className="adm-btn big" type="submit" disabled={busy || !q.trim()}>{busy ? 'Keresés...' : 'Megnyitás'}</button>
        </form>
        {!bansReady && <p className="adm-note" style={{ marginTop: 12 }}>A kitiltások tábla még nincs létrehozva: futtasd le egyszer az <code>sql/full_setup.sql</code> fájlt a Supabase SQL Editorban.</p>}

        {hits.length > 0 && (
          <div className="adm-hitList" role="listbox" aria-label="Találatok">
            {hits.map((p) => (
              <button key={p.discord_id} type="button" role="option" aria-selected={sel?.discord_id === p.discord_id} className={'adm-res' + (sel?.discord_id === p.discord_id ? ' sel' : '')} onClick={() => pick(p)}>
                <Ava p={p} size={42} />
                <span className="m"><b>{p.mc_name || p.discord_name || 'Ismeretlen'}</b><small>{p.mc_name ? (p.discord_name ? `Discord: ${p.discord_name}` : '') : 'Nincs Minecraft fiókhoz kötve'}</small></span>
                {p.ban && <span className="adm-pill banned">Kitiltva</span>}
              </button>
            ))}
          </div>
        )}
        {none && hits.length === 0 && <p className="adm-muted ps-none">Nincs ilyen játékos.</p>}
      </section>

      {!sel && msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'}>{msg.text}</p>}

      {sel
        ? (sel.linked
          ? <Detail key={sel.discord_id} p={sel} act={act} msg={msg} canDelete={canDelete} canUnban={canUnban} reviewChanges={reviewChanges} canCooldown={canCooldown} locked={isSelf(sel)} bansReady={bansReady} onBan={() => { setMsg(null); setBanOpen(true); }} />
          : <Unlinked key={sel.discord_id} p={sel} act={act} msg={msg} canUnban={canUnban} reviewChanges={reviewChanges} locked={isSelf(sel)} bansReady={bansReady} onBan={() => { setMsg(null); setBanOpen(true); }} />)
        : <section className="adm-card"><div className="adm-placeholder ps-empty"><p>Keress rá egy játékosra a szerkesztéshez.</p></div></section>}

      {banOpen && sel && (
        <BanForm
          target={sel}
          msg={msg}
          review={reviewBans}
          onClose={() => setBanOpen(false)}
          onSubmit={async (data) => { const ok = await act({ action: 'ban', ...data }, null, reviewBans ? 'Beküldve felülvizsgálatra. A játékos csak a manager elfogadása után lesz kitiltva.' : 'Mentve.'); if (ok) setBanOpen(false); return ok; }}
        />
      )}
    </>
  );
}

function Unlinked({ p, act, msg, canUnban, reviewChanges, locked, bansReady, onBan }) {
  const base = { discord_id: p.discord_id };
  return (
    <section className="adm-card">
      <div className="adm-pHead">
        <Ava p={p} size={96} />
        <div>
          <h2 className="adm-pName">{p.discord_name || 'Ismeretlen Discord fiók'}</h2>
          <p className="adm-pId">Discord ID: {p.discord_id}</p>
          <div className="adm-acts">
            {!p.ban && !locked && <button className="adm-btn danger" disabled={!bansReady} onClick={onBan}>Kitiltás</button>}
          </div>
        </div>
      </div>
      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'} style={{ marginTop: 16 }}>{msg.text}</p>}
      {locked && <p className="adm-note" style={{ marginTop: 12 }}>Saját magadat nem bannolhatod.</p>}
      <p className="adm-note" style={{ marginTop: 16 }}>Ehhez a Discord fiókhoz nincs Minecraft fiók kötve, ezért tierei sincsenek.</p>
      {p.ban && (
        <div className="adm-banBox" style={{ marginTop: 16 }}>
          <b>Kitiltva</b> · {fmtDate(p.ban.created_at)} · kitiltotta: {p.ban.banned_by}<br />
          Lejárat: {p.ban.expires_at ? fmtDate(p.ban.expires_at) : 'végleges'}
        </div>
      )}
      {p.ban && <BanEditor key={banKey(p.ban)} p={p} act={act} canUnban={canUnban} review={reviewChanges} locked={locked} />}
    </section>
  );
}

function Detail({ p, act, msg, canDelete, canUnban, reviewChanges, canCooldown, locked, bansReady, onBan }) {
  const [name, setName] = useState(p.mc_name);
  const [cds, setCds] = useState({});
  const [cdMsg, setCdMsg] = useState(null);

  const loadCds = useCallback(async () => {
    if (!canCooldown) return;
    const r = await fetch(`/api/admin/cooldowns?discord_id=${p.discord_id}`, { cache: 'no-store' }).catch(() => null);
    const j = r && r.ok ? await r.json().catch(() => null) : null;
    if (j?.cooldowns) setCds(Object.fromEntries(j.cooldowns.map((c) => [c.gamemode, c.available_at])));
  }, [canCooldown, p.discord_id]);
  useEffect(() => { loadCds(); }, [loadCds, p.tiers]);

  const cdAct = async (body, okText) => {
    setCdMsg(null);
    const r = await cdPost({ discord_id: p.discord_id, ...body });
    setCdMsg(r.ok ? { ok: true, text: okText } : { ok: false, text: r.error || 'Hiba.' });
    if (r.ok) await loadCds();
    return r.ok;
  };
  const base = { discord_id: p.discord_id };
  const best = bestTier(p.tiers);
  return (
    <section className="adm-card">
      <div className="adm-pHead">
        <Head id={/^pending-/.test(p.mc_uuid || '') ? p.mc_name : p.mc_uuid} size={128} width={96} height={96} />
        <div>
          <h2 className="adm-pName">{p.mc_name}</h2>
          <p className="adm-pId">Discord ID: {p.discord_id}</p>
          <div className="adm-acts">
            {!p.ban && !locked && <button className="adm-btn danger" disabled={!bansReady} onClick={onBan}>Kitiltás</button>}
            {canDelete && <button className="adm-btn soft" onClick={() => act({ ...base, action: 'deletePlayer' }, `${p.mc_name} törlése (fiók + összes tier)?`)}>Játékos törlése</button>}
          </div>
        </div>
      </div>

      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'} style={{ marginTop: 16 }}>{msg.text}</p>}

      <div className="adm-bubbles">
        <div className="adm-bubble"><span>Pontok</span><b>{fmtPoints(totalPoints(p.tiers))}</b></div>
        <div className="adm-bubble"><span>Tesztelt módok</span><b>{Object.keys(p.tiers).length}</b></div>
        <div className="adm-bubble"><span>Legjobb tier</span><b>{best ? <TierIcon tier={best} size="md" /> : '–'}</b></div>
        <div className="adm-bubble"><span>Állapot</span><b className={p.ban ? 'bad' : 'good'}>{p.ban ? 'Kitiltva' : 'Aktív'}</b></div>
      </div>

      {p.ban && (
        <div className="adm-banBox">
          <b>Kitiltva</b> · {fmtDate(p.ban.created_at)} · kitiltotta: {p.ban.banned_by}<br />
          Lejárat: {p.ban.expires_at ? fmtDate(p.ban.expires_at) : 'végleges'}
        </div>
      )}
      {p.ban && <BanEditor key={banKey(p.ban)} p={p} act={act} canUnban={canUnban} review={reviewChanges} locked={locked} />}

      <label className="adm-label">Minecraft név</label>
      <div className="adm-prow">
        <input className="adm-input" style={{ maxWidth: 280 }} value={name} onChange={(e) => setName(e.target.value)} maxLength={16} />
        <button className="adm-btn" disabled={name === p.mc_name} onClick={() => act({ ...base, action: 'rename', mc_name: name })}>Átnevezés</button>
      </div>

      <h3 className="adm-sect" style={{ marginTop: 26, marginBottom: 0 }}>Tierek</h3>
      {locked && <p className="adm-note" style={{ marginTop: 12 }}>Saját magad tiereit nem szerkesztheted, és saját magadat sem bannolhatod. Ezt egy másik staff tagnak kell elvégeznie.</p>}
      <div className="adm-tierGrid">
        {GAMEMODES.map((g) => <TierCard key={g.slug} g={g} cur={p.tiers[g.label]} p={p} act={act} base={base} locked={locked} cd={canCooldown ? { at: cds[g.label] || null, act: cdAct } : null} />)}
      </div>
      {cdMsg && <p className={cdMsg.ok ? 'adm-ok' : 'adm-err'} style={{ marginTop: 14 }}>{cdMsg.text}</p>}
    </section>
  );
}

let rowSeq = 0;
const newRow = (tier, noteOnly = false) => ({ id: ++rowSeq, tier, opp: '', score: '', note: '', noteOnly });

function CooldownRow({ g, cd, locked }) {
  const [edit, setEdit] = useState(false);
  const [days, setDays] = useState('30');
  const [busy, setBusy] = useState(false);
  const active = cd.at && new Date(cd.at).getTime() > Date.now();

  const run = async (body, okText) => {
    setBusy(true);
    const ok = await cd.act({ gamemode: g.slug, ...body }, okText);
    setBusy(false);
    if (ok) setEdit(false);
  };

  return (
    <div className={'adm-cd' + (active ? ' on' : '')}>
      <span className="adm-cdVal" title={active ? `Lejár: ${fmtDate(cd.at)}` : 'Nincs cooldown'}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
        {active ? cdLeft(cd.at) : 'Nincs cooldown'}
      </span>
      {!locked && !edit && <button type="button" className="adm-btn soft adm-cdBtn" onClick={() => { setDays('30'); setEdit(true); }}>{active ? 'Módosít' : 'Beállít'}</button>}
      {!locked && !edit && active && <button type="button" className="adm-btn soft adm-cdBtn" disabled={busy} onClick={() => run({ action: 'reset' }, `${g.label}: cooldown törölve.`)}>Reset</button>}
      {!locked && edit && (
        <div className="adm-cdEdit">
          <input className="adm-input sm" type="number" min="1" max="365" value={days} onChange={(e) => setDays(e.target.value)} aria-label="Cooldown napokban" />
          <span className="adm-muted">nap</span>
          {CD_PRESETS.map((d) => <button key={d} type="button" className="adm-btn soft adm-cdBtn" onClick={() => setDays(String(d))}>{d}</button>)}
          <button type="button" className="adm-btn adm-cdBtn" disabled={busy || !(Number(days) > 0)} onClick={() => run({ action: 'set', days: Number(days) }, `${g.label}: ${Number(days)} napos cooldown beállítva.`)}>Mentés</button>
          <button type="button" className="adm-btn soft adm-cdBtn" onClick={() => setEdit(false)}>Mégse</button>
        </div>
      )}
    </div>
  );
}

function TierCard({ g, cur, p, act, base, locked, cd }) {
  const [tier, setTier] = useState(cur || 'LT3');
  const [success, setSuccess] = useState(true);
  const [fights, setFights] = useState([]);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const high = isHighLadder(tier) && tier !== cur;

  const pickTier = (t) => {
    setTier(t); setErr('');
    if (isHighLadder(t)) { const ok = fightTiers(t); setFights((f) => f.filter((x) => ok.includes(x.tier))); }
  };

  const submit = async () => {
    if (!high) return act({ ...base, action: 'setTier', gamemode: g.slug, tier });
    const payload = {
      tested: tier, success, reason,
      fights: fights.map((f) => { if (f.noteOnly) return { tier: f.tier, opp: '', l: null, r: null, note: f.note }; const [l, r] = f.score ? f.score.split('-').map(Number) : [NaN, NaN]; return { tier: f.tier, opp: f.opp.trim(), l, r, note: f.note }; }),
    };
    const v = validateHigh(payload, p.mc_name, g.label);
    if (v.error) return setErr(v.error);
    setErr(''); setBusy(true);
    const ok = await act({ ...base, action: 'setHighResult', gamemode: g.slug, ...v.value });
    setBusy(false);
    if (ok) { setFights([]); setSuccess(true); setReason(''); }
  };

  const final = savedTier(tier, success);
  const mismatch = resultMismatch(success, fights.map((f) => { if (f.noteOnly) return { opp: '', l: null, r: null, note: f.note }; const [l, r] = f.score ? f.score.split('-').map(Number) : [NaN, NaN]; return { opp: f.opp.trim(), l, r }; }));
  return (
    <div className={'adm-tierCard' + (high ? ' wide' : '') + (tier !== cur ? ' dirty' : '')} style={{ '--tc': cur ? tierColor(cur) : '#ffffff26' }}>
      <span className="ic"><GmIcon slug={g.slug} label={g.label} size={30} /></span>
      <div className="m">
        <b>{g.label}</b>
        {cur ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, alignSelf: 'flex-start' }}><TierIcon tier={cur} size="md" /><span className="adm-muted">{fmtPoints(POINTS[cur])} pont</span></span> : <span className="adm-muted">Nincs tier</span>}
      </div>
      {!locked && <div className="ctl">
        <select className="adm-input sm" value={tier} onChange={(e) => pickTier(e.target.value)}>
          {TIERS.map((t) => <option key={t} value={t}>{t} · {fmtPoints(POINTS[t])} pont</option>)}
        </select>
        <button className="adm-btn" disabled={busy || (!high && tier === cur)} onClick={submit}>Mentés</button>
        {cur && <button className="adm-x" title="Tier törlése" onClick={() => act({ ...base, action: 'removeTier', gamemode: g.slug }, `${g.label} tier törlése (${p.mc_name})?`)}>✕</button>}
      </div>}

      {cd && <CooldownRow g={g} cd={cd} locked={locked} />}

      {high && !locked && (
        <div className="adm-hr">
          <div className="adm-hrHead">
            <h4>Magas eredmény adatai</h4>
            <span>HT3 vagy afeletti tierhez legalább egy fight vagy megjegyzés sort meg kell adni. A fight sor sablonja kötött: bal oldali játékos, eredmény, jobb oldali játékos. Önálló megjegyzés is felvehető (pl. zárójeles kiegészítés a fightokhoz).</span>
          </div>
          <div className="adm-hrTop">
            <label><small>Eredmény</small>
              <select className="adm-input" value={success ? 'y' : 'n'} onChange={(e) => setSuccess(e.target.value === 'y')}>
                <option value="y">Sikeres</option><option value="n">Sikertelen</option>
              </select>
            </label>
            <label><small>Tesztelt tier</small>
              <select className="adm-input" value={tier} onChange={(e) => pickTier(e.target.value)}>
                {highTiers().map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
          </div>
          {!success && <p className="adm-warn">Sikertelen teszt: a mentés a kijelölt tiernél eggyel alacsonyabbat ad ({final}).</p>}
          {mismatch && (
            <label className="adm-failReason">
              <small>{success ? 'Indok a sikeres eredményhez (a játékos minden fightot elvesztett)' : 'Indok a sikertelen eredményhez (a játékos minden fightot megnyert)'}</small>
              <textarea className="adm-input" rows={2} value={reason} maxLength={REASON_MAX} placeholder={`Pl. FF, szabálysértés, külön megállapodás… (min. ${REASON_MIN} karakter)`} onChange={(e) => setReason(e.target.value)} />
            </label>
          )}
          <p className="adm-warn">Fight {fightTiers(tier)[0]} és {tier} között minden tierre felvehető.</p>

          {fightTiers(tier).map((ft) => {
            const rows = fights.filter((f) => f.tier === ft);
            return (
              <div key={ft} className="adm-hrGroup">
                <div className="adm-hrLabel">{ft} fightok · FT{ftFor(g.label)}</div>
                {rows.map((f) => (
                  <FightRow key={f.id} f={f} left={p.mc_name} ft={ftFor(g.label)}
                    onChange={(patch) => setFights((all) => all.map((x) => (x.id === f.id ? { ...x, ...patch } : x)))}
                    onRemove={() => setFights((all) => all.filter((x) => x.id !== f.id))} />
                ))}
                <div className="adm-hrAdd">
                  {rows.filter((x) => !x.noteOnly).length < FIGHT_MAX_PER_TIER && <button type="button" className="adm-btn soft" onClick={() => setFights((all) => [...all, newRow(ft)])}>Fight hozzáadása</button>}
                  {rows.filter((x) => x.noteOnly).length < NOTE_MAX_PER_TIER && <button type="button" className="adm-btn soft" onClick={() => setFights((all) => [...all, newRow(ft, true)])}>Megjegyzés hozzáadása</button>}
                </div>
              </div>
            );
          })}
          {err && <p className="adm-err">{err}</p>}
        </div>
      )}
    </div>
  );
}

function FightRow({ f, left, ft, onChange, onRemove }) {
  if (f.noteOnly) {
    return (
      <div className="adm-fight adm-fNote">
        <span className="adm-fRes">Megjegyzés</span>
        <input className="adm-input" value={f.note} placeholder="Önálló megjegyzés (pl. (HT3 fightokhoz …))" maxLength={NOTE_ONLY_MAX} onChange={(e) => onChange({ note: e.target.value })} />
        <button type="button" className="adm-x" title="Sor törlése" onClick={onRemove}>✕</button>
      </div>
    );
  }
  const [hits, setHits] = useState([]);
  const [open, setOpen] = useState(false);
  const seq = useRef(0);
  useEffect(() => {
    const q = f.opp.trim();
    if (!open || q.length < 2) return setHits([]);
    const n = ++seq.current;
    const t = setTimeout(async () => {
      const r = await fetch(`/api/admin/players?q=${encodeURIComponent(q)}`, { cache: 'no-store' }).catch(() => null);
      const j = r && r.ok ? await r.json().catch(() => null) : null;
      if (n === seq.current && j?.players) setHits(j.players.filter((x) => x.mc_name.toLowerCase() !== left.toLowerCase()).slice(0, 6));
    }, 250);
    return () => clearTimeout(t);
  }, [f.opp, open, left]);

  const [l, r] = f.score ? f.score.split('-').map(Number) : [null, null];
  const res = l === null ? null : l > r ? 'win' : 'loss';
  return (
    <div className="adm-fight">
      <span className={'adm-fRes ' + (res || '')}>{res === 'win' ? 'Nyert' : res === 'loss' ? 'Vesztett' : 'Eredmény'}</span>
      <input className="adm-input" value={left} readOnly tabIndex={-1} aria-label="Tesztelt játékos" />
      <select className="adm-input" value={f.score} onChange={(e) => onChange({ score: e.target.value })} aria-label="Eredmény">
        <option value="">Eredmény</option>
        {scoresFor(ft).map(([a, b]) => <option key={`${a}-${b}`} value={`${a}-${b}`}>{a} - {b}</option>)}
      </select>
      <div className="adm-fOpp">
        <input className="adm-input" value={f.opp} placeholder="Ellenfél keresése" maxLength={16} autoComplete="off" spellCheck={false}
          onChange={(e) => { onChange({ opp: e.target.value }); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} />
        {open && hits.length > 0 && (
          <div className="adm-fHits">
            {hits.map((h) => (
              <button type="button" key={h.discord_id} onMouseDown={(e) => { e.preventDefault(); onChange({ opp: h.mc_name }); setOpen(false); }}>
                <img src={headUrl(h.mc_uuid, 32)} alt="" width={22} height={22} />{h.mc_name}
              </button>
            ))}
          </div>
        )}
      </div>
      <input className="adm-input" value={f.note} placeholder="Megjegyzés" maxLength={FIGHT_NOTE_MAX} onChange={(e) => onChange({ note: e.target.value })} />
      <button type="button" className="adm-x" title="Sor törlése" onClick={onRemove}>✕</button>
    </div>
  );
}

const fmtSize = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const toLocalInput = (d) => { const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

function BanForm({ target, msg, onClose, onSubmit, review = false }) {
  const [mod1, setMod1] = useState('');
  const [mod2, setMod2] = useState('');
  const [mods, setMods] = useState([]);
  useEffect(() => {
    if (!review) return;
    fetch('/api/admin/bans?mods=1', { cache: 'no-store' }).then((r) => r.json()).then((j) => setMods(j.mods || [])).catch(() => {});
  }, [review]);
  const [expires, setExpires] = useState('');
  const [reason, setReason] = useState('');
  const [files, setFiles] = useState([]);
  const [drag, setDrag] = useState(false);
  const [fileErr, setFileErr] = useState('');
  const [busy, setBusy] = useState('');
  const [tried, setTried] = useState(false);
  const [err, setErr] = useState('');
  const inputRef = useRef(null);
  const filesRef = useRef([]);
  useEffect(() => { filesRef.current = files; }, [files]);
  useEffect(() => () => filesRef.current.forEach((f) => URL.revokeObjectURL(f.url)), []);

  const targetId = target?.discord_id || null;
  const expDate = expires ? new Date(expires) : null;
  const total = files.reduce((s, f) => s + f.file.size, 0);

  const missing = [];
  if (!targetId) missing.push('nincs kiválasztott játékos');
  if (reason.trim().length < BAN_REASON_MIN) missing.push(`hiányzik a ban indoka (legalább ${BAN_REASON_MIN} karakter)`);
  if (expDate && !(expDate.getTime() > Date.now())) missing.push('a lejárat nem lehet múltbeli időpont');
  if (review && (!mod1.trim() || !mod2.trim())) missing.push('add meg a két moderátort');
  if (review && mod1.trim() && mod1.trim().toLowerCase() === mod2.trim().toLowerCase()) missing.push('a két moderátor nem lehet ugyanaz');

  const addFiles = (list) => {
    const incoming = Array.from(list || []);
    if (!incoming.length) return;
    const errs = [];
    const next = [...files];
    let sum = total;
    for (const f of incoming) {
      if (!BAN_IMAGE_TYPES[f.type]) { errs.push(`${f.name}: nem támogatott formátum`); continue; }
      if (f.size > BAN_MAX_IMAGE_BYTES) { errs.push(`${f.name}: nagyobb, mint 20 MB`); continue; }
      if (next.length >= BAN_MAX_IMAGES) { errs.push(`legfeljebb ${BAN_MAX_IMAGES} kép csatolható`); break; }
      if (sum + f.size > BAN_MAX_TOTAL_BYTES) { errs.push(`${f.name}: az összméret meghaladná a 60 MB-ot`); continue; }
      if (next.some((x) => x.file.name === f.name && x.file.size === f.size && x.file.lastModified === f.lastModified)) continue;
      next.push({ key: `${Date.now()}-${Math.random().toString(36).slice(2)}`, file: f, url: URL.createObjectURL(f) });
      sum += f.size;
    }
    setFiles(next);
    setFileErr(errs.join(' · '));
  };
  const removeFile = (key) => {
    const f = files.find((x) => x.key === key);
    if (f) URL.revokeObjectURL(f.url);
    setFiles(files.filter((x) => x.key !== key));
    setFileErr('');
  };

  const submit = async () => {
    setTried(true); setErr('');
    if (missing.length || busy) return;
    try {
      const images = [];
      if (files.length) {
        setBusy('Képek feltöltése…');
        const r = await post('/api/admin/ban-upload', { files: files.map(({ file }) => ({ name: file.name, type: file.type, size: file.size })) });
        if (r.status === 401) return window.location.reload();
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || 'A képfeltöltés előkészítése nem sikerült.');
        for (let i = 0; i < files.length; i++) {
          setBusy(`Képek feltöltése (${i + 1}/${files.length})…`);
          const fd = new FormData();
          fd.append('cacheControl', '3600');
          fd.append('', files[i].file);
          const up = await fetch(j.uploads[i].url, { method: 'PUT', body: fd });
          if (!up.ok) throw new Error(`A(z) ${files[i].file.name} feltöltése nem sikerült.`);
          images.push(j.uploads[i].path);
        }
      }
      setBusy(review ? 'Kérelem beküldése…' : 'Kitiltás mentése…');
      await onSubmit({ discord_id: targetId, reason: reason.trim(), expires_at: expDate ? expDate.toISOString() : null, images, ...(review ? { mod1: mod1.trim(), mod2: mod2.trim() } : {}) });
    } catch (e) {
      setErr(e.message || 'Hiba történt.');
    } finally {
      setBusy('');
    }
  };

  const who = target ? target.mc_name || target.discord_name || `Discord ID ${target.discord_id}` : null;
  const serverErr = msg && !msg.ok ? msg.text : '';
  const shownErr = err || serverErr;

  return (
    <div className="adm-modalBg" onMouseDown={(e) => e.target === e.currentTarget && !busy && !reason && !files.length && onClose()}
      onPaste={(e) => { const imgs = Array.from(e.clipboardData?.files || []).filter((f) => f.type.startsWith('image/')); if (imgs.length) { e.preventDefault(); addFiles(imgs); } }}>
      <div className="adm-modal bf">
        <div className="bf-head">
          <h2 className="bf-title">{review ? 'Ban kérelem adatai' : 'Ban adatai'}</h2>
          <span className="bf-hint">Üresen hagyva örök ban.</span>
        </div>
        {who && (
          <div className="bf-who">
            {target?.mc_uuid && <img src={headUrl(target.mc_uuid, 64)} alt="" width={28} height={28} />}
            <span>Kitiltandó: <b>{who}</b></span>
          </div>
        )}

        <div className="bf-row">
          <div className="bf-field">
            <label className="bf-label" htmlFor="bf-exp">Lejárat</label>
            <input id="bf-exp" className="bf-input" type="datetime-local" value={expires} min={toLocalInput(new Date())} onChange={(e) => setExpires(e.target.value)} disabled={!!busy} />
          </div>
        </div>

        {review && (
          <>
            <p className="bf-small">A ban csak akkor lép életbe, ha a manager elfogadja a kérelmet. Add meg a két moderátort, aki a bannál közreműködött.</p>
            <div className="bf-row">
              <div className="bf-field"><label className="bf-label" htmlFor="bf-m1">1. moderátor</label><input id="bf-m1" className="bf-input" list="bf-mods" value={mod1} onChange={(e) => setMod1(e.target.value)} disabled={!!busy} maxLength={40} /></div>
              <div className="bf-field"><label className="bf-label" htmlFor="bf-m2">2. moderátor</label><input id="bf-m2" className="bf-input" list="bf-mods" value={mod2} onChange={(e) => setMod2(e.target.value)} disabled={!!busy} maxLength={40} /></div>
            </div>
            <datalist id="bf-mods">{mods.map((m) => <option key={m} value={m} />)}</datalist>
          </>
        )}
        <textarea className="bf-input bf-area" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={BAN_REASON_MAX} disabled={!!busy}
          placeholder="Ban indok (kötelező)" />

        <div className="bf-imgHead">
          <span className="bf-label">Képek</span>
          <span className="bf-count">{files.length}/{BAN_MAX_IMAGES}</span>
        </div>
        <div className={'bf-drop' + (drag ? ' over' : '')} role="button" tabIndex={0}
          onClick={() => !busy && inputRef.current?.click()}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!busy) inputRef.current?.click(); } }}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); if (!busy) addFiles(e.dataTransfer.files); }}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21 19V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2ZM8.5 13.5l2.5 3 3.5-4.5 4.5 6H5l3.5-4.5ZM8 10a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Z" /></svg>
          <b>Húzd ide a képeket</b>
          <span>vagy kattints a tallózáshoz · PNG, JPG, GIF, WebP · max {BAN_MAX_IMAGES} kép, 20 MB/kép, összesen 60 MB</span>
        </div>
        <input ref={inputRef} type="file" hidden multiple accept={Object.keys(BAN_IMAGE_TYPES).join(',')} onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />

        {files.length > 0 && (
          <div className="bf-thumbs">
            {files.map((f) => (
              <div key={f.key} className="bf-thumb">
                <img src={f.url} alt="" />
                <span title={f.file.name}>{f.file.name}</span>
                <small>{fmtSize(f.file.size)}</small>
                <button type="button" className="bf-rm" title="Kép eltávolítása" disabled={!!busy} onClick={() => removeFile(f.key)}>✕</button>
              </div>
            ))}
          </div>
        )}
        <p className="bf-small">{files.length ? `${files.length} kép csatolva · ${fmtSize(total)} / 60 MB` : 'Nincs kép csatolva.'}{fileErr && <span className="bf-bad"> · {fileErr}</span>}</p>

        <div className={'bf-status' + (shownErr || (tried && missing.length) ? ' bad' : !missing.length ? ' ok' : '')}>
          {shownErr
            ? shownErr
            : busy
              ? busy
              : missing.length
                ? `Az űrlap még hiányos: ${missing.join('; ')}.`
                : `Minden kész: ${who}, ${expDate ? `lejár: ${expDate.toLocaleString('hu-HU', { dateStyle: 'medium', timeStyle: 'short' })}` : 'végleges kitiltás'}${files.length ? `, ${files.length} kép` : ''}.`}
        </div>

        <div className="bf-btns">
          <button type="button" className="bf-btn ban" onClick={submit} disabled={!!busy}>{review ? 'Beküldés felülvizsgálatra' : 'Bannolás'}</button>
          <button type="button" className="bf-btn" onClick={onClose} disabled={!!busy}>Mégse</button>
        </div>
      </div>
    </div>
  );
}

const banKey = (b) => [b.created_at, b.reason, b.expires_at, (b.image_paths || []).join(',')].join('|');

function BanEditor({ p, act, canUnban, review = false, locked }) {
  const ban = p.ban;
  const origExp = ban.expires_at ? toLocalInput(new Date(ban.expires_at)) : '';
  const [expires, setExpires] = useState(origExp);
  const [reason, setReason] = useState(ban.reason || '');
  const [kept, setKept] = useState((ban.image_paths || []).map((path, i) => ({ path, url: ban.images[i] })));
  const [files, setFiles] = useState([]);
  const [drag, setDrag] = useState(false);
  const [fileErr, setFileErr] = useState('');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const inputRef = useRef(null);
  const filesRef = useRef([]);
  useEffect(() => { filesRef.current = files; }, [files]);
  useEffect(() => () => filesRef.current.forEach((f) => URL.revokeObjectURL(f.url)), []);

  const base = { discord_id: p.discord_id };
  const count = kept.length + files.length;
  const total = files.reduce((s, f) => s + f.file.size, 0);
  const expDate = expires ? new Date(expires) : null;
  const dirty = reason.trim() !== (ban.reason || '').trim() || expires !== origExp || files.length > 0 || kept.length !== (ban.image_paths || []).length;

  const problems = [];
  if (reason.trim().length < BAN_REASON_MIN) problems.push(`az indok legalább ${BAN_REASON_MIN} karakter legyen`);
  if (expires !== origExp && expDate && !(expDate.getTime() > Date.now())) problems.push('a lejárat nem lehet múltbeli időpont');

  const addFiles = (list) => {
    const incoming = Array.from(list || []);
    if (!incoming.length) return;
    const errs = [];
    const next = [...files];
    let sum = total;
    for (const f of incoming) {
      if (!BAN_IMAGE_TYPES[f.type]) { errs.push(`${f.name}: nem támogatott formátum`); continue; }
      if (f.size > BAN_MAX_IMAGE_BYTES) { errs.push(`${f.name}: nagyobb, mint 20 MB`); continue; }
      if (kept.length + next.length >= BAN_MAX_IMAGES) { errs.push(`legfeljebb ${BAN_MAX_IMAGES} kép csatolható`); break; }
      if (sum + f.size > BAN_MAX_TOTAL_BYTES) { errs.push(`${f.name}: az összméret meghaladná a 60 MB-ot`); continue; }
      if (next.some((x) => x.file.name === f.name && x.file.size === f.size && x.file.lastModified === f.lastModified)) continue;
      next.push({ key: `${Date.now()}-${Math.random().toString(36).slice(2)}`, file: f, url: URL.createObjectURL(f) });
      sum += f.size;
    }
    setFiles(next);
    setFileErr(errs.join(' · '));
  };
  const removeNew = (key) => {
    const f = files.find((x) => x.key === key);
    if (f) URL.revokeObjectURL(f.url);
    setFiles(files.filter((x) => x.key !== key));
    setFileErr('');
  };

  const save = async () => {
    setErr('');
    if (busy || problems.length) return setErr(`Nem menthető: ${problems.join('; ')}.`);
    try {
      const images = kept.map((k) => k.path);
      if (files.length) {
        setBusy('Képek feltöltése…');
        const r = await post('/api/admin/ban-upload', { files: files.map(({ file }) => ({ name: file.name, type: file.type, size: file.size })) });
        if (r.status === 401) return window.location.reload();
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || 'A képfeltöltés előkészítése nem sikerült.');
        for (let i = 0; i < files.length; i++) {
          setBusy(`Képek feltöltése (${i + 1}/${files.length})…`);
          const fd = new FormData();
          fd.append('cacheControl', '3600');
          fd.append('', files[i].file);
          const up = await fetch(j.uploads[i].url, { method: 'PUT', body: fd });
          if (!up.ok) throw new Error(`A(z) ${files[i].file.name} feltöltése nem sikerült.`);
          images.push(j.uploads[i].path);
        }
      }
      setBusy('Mentés…');
      const expires_at = expires === origExp ? (ban.expires_at || null) : (expDate ? expDate.toISOString() : null);
      const ok = await act({ ...base, action: 'editBan', reason: reason.trim(), expires_at, images }, null, review ? 'Beküldve a managernek. A módosítás csak az elfogadása után lép életbe.' : 'Módosítás mentve, a bot frissíti a csatorna üzenetét.');
      if (!ok) setErr('A módosítás nem sikerült (részletek fent).');
    } catch (e) {
      setErr(e.message || 'Hiba történt.');
    } finally {
      setBusy('');
    }
  };

  const resend = () => act({ ...base, action: 'resendBan' }, review ? 'Az újraküldést a manager fogadja el. Beküldöd?' : 'A bot törli a régi kitiltás üzenetet, és újra kiteszi (a játékos újra értesítést kap). Mehet?', review ? 'Beküldve a managernek. Az újraküldés csak az elfogadása után történik meg.' : 'Újraküldés kérve, a bot pár másodpercen belül kiteszi.');
  const unban = () => {
    const who = p.mc_name || p.discord_name || p.discord_id;
    if (!review) return act({ ...base, action: 'unban' }, `${who} kitiltásának feloldása?`);
    const note = window.prompt(`${who} feloldásának indoka (min. 5 karakter). A feloldás csak a manager elfogadása után lép életbe:`);
    if (note === null) return undefined;
    return act({ ...base, action: 'unban', note: note.trim() }, null, 'Beküldve a managernek. A játékos a feloldás elfogadásáig kitiltva marad.');
  };
  const locks = !!busy || locked;

  return (
    <div className="bf-edit" onPaste={(e) => { const imgs = Array.from(e.clipboardData?.files || []).filter((f) => f.type.startsWith('image/')); if (imgs.length && !locks) { e.preventDefault(); addFiles(imgs); } }}>
      <div className="bf-head">
        <h3 className="bf-title">Ban módosítása</h3>
        <span className="bf-hint">Üresen hagyva örök ban.</span>
      </div>
      <div className="bf-row">
        <div className="bf-field" style={{ gridColumn: '2' }}>
          <label className="bf-label" htmlFor="bfe-exp">Lejárat</label>
          <input id="bfe-exp" className="bf-input" type="datetime-local" value={expires} min={toLocalInput(new Date())} onChange={(e) => setExpires(e.target.value)} disabled={locks} />
        </div>
      </div>
      <textarea className="bf-input bf-area" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={BAN_REASON_MAX} disabled={locks} placeholder="Ban indok (kötelező)" />

      <div className="bf-imgHead">
        <span className="bf-label">Képek</span>
        <span className="bf-count">{count}/{BAN_MAX_IMAGES}</span>
      </div>
      <div className={'bf-drop' + (drag ? ' over' : '')} role="button" tabIndex={0}
        onClick={() => !locks && inputRef.current?.click()}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!locks) inputRef.current?.click(); } }}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); if (!locks) addFiles(e.dataTransfer.files); }}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21 19V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2ZM8.5 13.5l2.5 3 3.5-4.5 4.5 6H5l3.5-4.5ZM8 10a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Z" /></svg>
        <b>Képek ide húzhatók</b>
        <span>vagy kattints a tallózáshoz · PNG, JPG, GIF, WebP · max {BAN_MAX_IMAGES} kép, 20 MB/kép, összesen 60 MB</span>
      </div>
      <input ref={inputRef} type="file" hidden multiple accept={Object.keys(BAN_IMAGE_TYPES).join(',')} onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />

      {count > 0 && (
        <div className="bf-thumbs">
          {kept.map((k) => (
            <div key={k.path} className="bf-thumb">
              <a href={k.url} target="_blank" rel="noreferrer"><img src={k.url} alt="Bizonyíték" loading="lazy" /></a>
              <span>Csatolt kép</span>
              <button type="button" className="bf-rm" title="Kép eltávolítása" disabled={locks} onClick={() => setKept(kept.filter((x) => x.path !== k.path))}>✕</button>
            </div>
          ))}
          {files.map((f) => (
            <div key={f.key} className="bf-thumb">
              <img src={f.url} alt="" />
              <span title={f.file.name}>{f.file.name}</span>
              <small>{fmtSize(f.file.size)} · új</small>
              <button type="button" className="bf-rm" title="Kép eltávolítása" disabled={locks} onClick={() => removeNew(f.key)}>✕</button>
            </div>
          ))}
        </div>
      )}
      <p className="bf-small">{count ? `${count} kép csatolva` : 'Nincs kép csatolva.'}{fileErr && <span className="bf-bad"> · {fileErr}</span>}</p>

      {(err || busy) && <div className={'bf-status' + (err ? ' bad' : '')}>{err || busy}</div>}

      <div className="bf-btns">
        <button type="button" className="bf-btn ban solid" onClick={save} disabled={locks || !dirty}>{review ? 'Módosítás beküldése' : 'Módosítás mentése'}</button>
        <button type="button" className="bf-btn" onClick={resend} disabled={locks || dirty} title={dirty ? 'Előbb mentsd a módosítást' : 'A kitiltás üzenet törlése és újra kiküldése'}>Újraküldés</button>
        {canUnban && <button type="button" className="bf-btn" onClick={unban} disabled={!!busy}>{review ? 'Feloldás kérése' : 'Feloldás'}</button>}
      </div>
      {review && !locked && <p className="adm-note" style={{ marginTop: 12 }}>A kitiltás módosítását, feloldását és újraküldését a manager fogadja el. Addig a kitiltás változatlan marad.</p>}
      {locked && <p className="adm-note" style={{ marginTop: 12 }}>Saját kitiltásodat nem módosíthatod.</p>}
    </div>
  );
}
