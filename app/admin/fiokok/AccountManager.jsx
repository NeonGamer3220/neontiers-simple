'use client';
import { useConfirm } from '../Confirm';
import WarnModal from '../WarnModal';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { headUrl } from '../../../lib/head';
import { normRoles } from '../../../lib/roles';
import { GAMEMODES } from '../../../lib/tiers';

const PW_MIN = 16;
const ROLES = [['tester', 'Teszter'], ['moderator', 'Moderátor'], ['regulator', 'Regulátor'], ['admin', 'Admin'], ['coowner', 'Co-owner'], ['manager', 'Manager']];
const LOW_ROLES = ['tester', 'moderator', 'regulator'];

function RoleChecks({ value, onChange, options, disabled }) {
  const toggle = (k) => onChange(normRoles(value.includes(k) ? value.filter((x) => x !== k) : [...value, k]));
  return (
    <div className="acc-roles">
      {options.map(([k, l]) => (
        <label key={k} className={'acc-role' + (value.includes(k) ? ' on' : '') + (disabled ? ' off' : '')}>
          <input type="checkbox" checked={value.includes(k)} disabled={disabled} onChange={() => toggle(k)} />{l}
        </label>
      ))}
    </div>
  );
}
const post = (body) => fetch('/api/admin/accounts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  .then(async (r) => ({ ok: r.ok, ...(await r.json().catch(() => ({}))) }));

function genPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const a = new Uint32Array(16); crypto.getRandomValues(a);
  return Array.from(a, (n) => chars[n % chars.length]).join('');
}
const MAX_WARNS = 5;
const fmtFull = (iso) => (iso ? new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'medium', timeStyle: 'short' }) : '–');
const fmt = (iso) => (iso ? new Date(iso).toLocaleDateString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'medium' }) : '–');

const ROLE_FILTERS = [['all', 'Mind'], ...ROLES.slice().reverse()];

function Tile({ label, value, tone }) {
  return <div className="stf-tile"><span>{label}</span><b className={tone || ''}>{value}</b></div>;
}

export default function AccountManager({ initial = null }) {
  const [confirm, confirmEl] = useConfirm();
  const [accounts, setAccounts] = useState(initial?.accounts || null);
  const [me, setMe] = useState(initial?.me || '');
  const [isAdmin, setIsAdmin] = useState(Boolean(initial?.isAdmin));
  const [isManager, setIsManager] = useState(Boolean(initial?.isManager));
  const [canWarnHigh, setCanWarnHigh] = useState(Boolean(initial?.canWarnHigh));
  const [msg, setMsg] = useState(null);
  const [form, setForm] = useState({ display_name: '', roles: ['regulator'], discord_id: '', password: '' });
  const [pwFor, setPwFor] = useState(null);
  const [warnFor, setWarnFor] = useState(null);
  const [showNew, setShowNew] = useState(false);
  const [q, setQ] = useState('');
  const [roleF, setRoleF] = useState('all');
  const [openId, setOpenId] = useState(null);

  const load = useCallback(async () => {
    const r = await fetch('/api/admin/accounts', { cache: 'no-store' });
    if (r.status === 401) return window.location.reload();
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setMsg({ ok: false, text: j.error || 'Hiba a betöltésnél.' });
    setAccounts(j.accounts); setMe(j.me); setIsAdmin(Boolean(j.isAdmin)); setIsManager(Boolean(j.isManager)); setCanWarnHigh(Boolean(j.canWarnHigh));
  }, []);
  useEffect(() => { if (!initial) load(); }, [load]);

  const run = async (body, okText) => {
    setMsg(null);
    const r = await post(body);
    setMsg(r.ok ? { ok: true, text: okText + (r.discordNote ? ` ⚠️ ${r.discordNote}` : '') } : { ok: false, text: r.error || 'Hiba.' });
    if (r.ok) await load();
    return r.ok;
  };

  const create = async (e) => {
    e.preventDefault();
    if (await run({ action: 'create', ...form }, `A(z) ${form.display_name} fiók létrejött. Add át neki a jelszót biztonságos módon.`)) { setForm({ display_name: '', roles: ['regulator'], discord_id: '', password: '' }); setShowNew(false); }
  };

  const rolesOfAcc = (a) => normRoles([a.role, ...(a.extra_roles || [])]);
  const stats = useMemo(() => {
    const list = accounts || [];
    return {
      total: list.length,
      secured: list.filter((a) => a.passkeys > 0 || a.totp).length,
      unsecured: list.filter((a) => !(a.passkeys > 0 || a.totp)).length,
      warned: list.filter((a) => a.warns > 0).length,
    };
  }, [accounts]);
  const counts = useMemo(() => {
    const c = { all: (accounts || []).length };
    for (const a of accounts || []) for (const r of rolesOfAcc(a)) c[r] = (c[r] || 0) + 1;
    return c;
  }, [accounts]);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (accounts || []).filter((a) => (roleF === 'all' || rolesOfAcc(a).includes(roleF))
      && (!t || [a.display_name, a.username, a.mc_name, a.discord_id].some((v) => String(v || '').toLowerCase().includes(t))))
      .sort((a, b) => (b.username === me) - (a.username === me) || ROLES.findIndex(([k]) => k === b.role) - ROLES.findIndex(([k]) => k === a.role) || a.display_name.localeCompare(b.display_name));
  }, [accounts, q, roleF, me]);

  return (
    <>
      {confirmEl}
      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'}>{msg.text}</p>}

      <div className="stf-tiles">
        <Tile label="Staff fiók" value={accounts ? stats.total : '–'} />
        <Tile label="2. lépéssel védett" value={accounts ? stats.secured : '–'} tone="good" />
        <Tile label="Védelem nélkül" value={accounts ? stats.unsecured : '–'} tone={stats.unsecured ? 'bad' : ''} />
        <Tile label="Aktív figyelmeztetés" value={accounts ? stats.warned : '–'} tone={stats.warned ? 'warn' : ''} />
      </div>

      <section className="adm-card stf-bar">
        <div className="stf-search">
          <input className="adm-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Keresés névre, Minecraft névre vagy Discord ID-ra..." maxLength={40} aria-label="Keresés" />
        </div>
        <div className="adm-chips">
          {ROLE_FILTERS.filter(([k]) => k === 'all' || counts[k]).map(([k, l]) => (
            <button key={k} type="button" className={'adm-chip' + (roleF === k ? ' on' : '')} onClick={() => setRoleF(k)}>{l}<span className="stf-n">{counts[k] || 0}</span></button>
          ))}
        </div>
        <button type="button" className={'adm-btn' + (showNew ? ' soft' : '')} onClick={() => setShowNew((v) => !v)}>{showNew ? 'Mégse' : '+ Új staff'}</button>
      </section>

      {showNew && (
        <section className="adm-card">
          <h2 className="adm-h">Új staff fiók</h2>
          <form onSubmit={create}>
            <div className="adm-formGrid">
              <div><label className="adm-label">Név (rendes írásmóddal)</label>
                <input className="adm-input" value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} placeholder="pl. NeonGamer322" maxLength={32} autoComplete="off" /></div>
              <div><label className="adm-label">Szerepkörök (többet is választhatsz)</label>
                <RoleChecks value={form.roles} onChange={(roles) => setForm({ ...form, roles })} options={ROLES.filter(([k]) => isManager || LOW_ROLES.includes(k))} /></div>
              <div><label className="adm-label">Discord ID (nem kötelező)</label>
                <input className="adm-input" value={form.discord_id} onChange={(e) => setForm({ ...form, discord_id: e.target.value.replace(/\D/g, '') })} placeholder="a „saját” statisztikához" maxLength={25} inputMode="numeric" /></div>
              <div><label className="adm-label">Jelszó (legalább 16 karakter)</label>
                <div className="adm-prow" style={{ flexWrap: 'nowrap' }}>
                  <input className="adm-input" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} maxLength={100} autoComplete="new-password" />
                  <button type="button" className="adm-btn soft" onClick={() => setForm({ ...form, password: genPassword() })}>Generálás</button>
                </div></div>
            </div>
            <p className="adm-muted" style={{ marginTop: 14 }}>
              <b>Regulátor</b>: ticketek (lezártak 7 napig), keresés és tierek, kitiltás. <b>Manager</b>: + 30 napos ticketek, tesztelők, jelentkezések, játékos törlése, kitiltás feloldása. <b>Admin</b>: + minden fiók kezelése.
            </p>
            <button className="adm-btn" style={{ marginTop: 14 }} disabled={!form.display_name || !form.roles.length || form.password.length < PW_MIN}>Fiók létrehozása</button>
          </form>
        </section>
      )}

      {!accounts ? <p className="adm-empty">Betöltés...</p> : shown.length === 0 ? <p className="adm-empty">Nincs a szűrésnek megfelelő staff.</p> : (
        <div className="stf-list">
          {shown.map((a) => <Row key={a.username} a={a} open={openId === a.username} onToggle={() => setOpenId((c) => (c === a.username ? null : a.username))} isMe={a.username === me} canEdit={LOW_ROLES.includes(a.role) || isManager} isAdmin={isAdmin} isManager={isManager} canWarn={LOW_ROLES.includes(a.role) || isManager || (canWarnHigh && ['admin', 'manager'].includes(a.role))} run={run} confirm={confirm} onPassword={() => setPwFor(a)} onWarn={() => setWarnFor(a)} setMsg={setMsg} />)}
        </div>
      )}

      {warnFor && <WarnModal target={{ label: warnFor.display_name, username: warnFor.username }} confirm={confirm} onClose={() => setWarnFor(null)} onChanged={load} />}
      {pwFor && <PasswordModal a={pwFor} onClose={() => setPwFor(null)} onSubmit={async (pw) => { if (await run({ action: 'password', username: pwFor.username, password: pw }, `${pwFor.display_name} jelszava megváltozott.`)) setPwFor(null); }} />}
    </>
  );
}

function Row({ a, open, onToggle, isMe, canEdit, canWarn, isAdmin, isManager, run, confirm, onPassword, onWarn, setMsg }) {
  const orig = normRoles([a.role, ...(a.extra_roles || [])]);
  const [roles, setRoles] = useState(orig);
  const [did, setDid] = useState(a.discord_id || '');
  const [name, setName] = useState(a.display_name);
  const [modes, setModes] = useState(a.modes || []);
  const [modeBusy, setModeBusy] = useState(false);
  const setMode = (gamemode, enabled) => fetch('/api/admin/testers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ discord_id: a.discord_id, gamemode, enabled }) })
    .then(async (r) => ({ ok: r.ok, ...(await r.json().catch(() => ({}))) }));
  const toggleMode = async (gm) => {
    if (modeBusy) return;
    const on = !modes.includes(gm);
    setModeBusy(true); setMsg(null);
    const r = await setMode(gm, on);
    setModeBusy(false);
    if (r.ok) { setModes((m) => (on ? [...m, gm] : m.filter((x) => x !== gm))); setMsg({ ok: true, text: `${a.display_name}: ${gm} tesztelő ${on ? 'hozzáadva' : 'elvéve'}.` }); }
    else setMsg({ ok: false, text: r.error || 'Hiba a tester rang módosításánál.' });
  };
  const changed = roles.join() !== orig.join() || did !== (a.discord_id || '') || name !== a.display_name;
  const save = () => {
    const body = { action: 'update', username: a.username };
    if (roles.join() !== orig.join()) body.roles = roles;
    if (did !== (a.discord_id || '')) body.discord_id = did;
    if (name !== a.display_name) body.display_name = name;
    const lostTester = orig.includes('tester') && !roles.includes('tester');
    run(body, `${a.display_name} fiókja mentve.`).then(async (ok) => {
      if (ok && lostTester && a.discord_id) { for (const gm of modes) await setMode(gm, false); setModes([]); }
    });
  };
  const headKey = a.mc_uuid || (a.mc_name && /^[A-Za-z0-9_]{1,16}$/.test(a.mc_name) ? a.mc_name : 'MHF_Steve');
  const secured = a.passkeys > 0 || a.totp;
  return (
    <div className={'stf-acc' + (isMe ? ' me' : '') + (open ? ' open' : '')}>
      <button type="button" className="stf-accHead" onClick={onToggle} aria-expanded={open}>
        <img src={headUrl(headKey, 96)} alt="" width={48} height={48} onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
        <span className="stf-accName">
          <b>{a.display_name}{isMe && <span className="adm-pill active" style={{ marginLeft: 10 }}>te</span>}</b>
          <small>{a.mc_name ? `Minecraft: ${a.mc_name}` : 'Nincs Minecraft fiók összekötve'}{a.discord_id ? '' : ' · nincs Discord ID'}</small>
        </span>
        <span className="stf-accRoles">{orig.map((r) => <span key={r} className={'adm-pill role-' + r}>{ROLES.find(([k]) => k === r)?.[1] || r}</span>)}</span>
        <span className="stf-accFlags">
          <span className={'adm-pill' + (secured ? ' active' : ' idle')} title={secured ? 'Passkey vagy 6 jegyű kód be van állítva' : 'Nincs passkey és 6 jegyű kód'}>{secured ? 'Védett' : 'Védelem nélkül'}</span>
          <span className={'adm-pill' + (a.warns >= MAX_WARNS ? ' banned' : a.warns > 0 ? ' type-high' : '')} title="Aktív (nem lejárt) figyelmeztetések">{a.warns || 0}/{MAX_WARNS} warn</span>
        </span>
        <svg className="stf-chev" viewBox="0 0 12 8" width="14" height="10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m1 1.5 5 5 5-5" /></svg>
      </button>

      {open && (
        <div className="stf-accBody">
          <div className="stf-accMain">
            <div className="acc-fields">
              <div><label className="adm-label">Megjelenített név</label>
                <input className="adm-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={32} aria-label="Megjelenített név" disabled={!canEdit} /></div>
              <div><label className="adm-label">Discord ID</label>
                <input className="adm-input" value={did} onChange={(e) => setDid(e.target.value.replace(/\D/g, ''))} placeholder="nincs" inputMode="numeric" maxLength={25} aria-label="Discord ID" disabled={!canEdit || isMe} /></div>
            </div>
            <div><label className="adm-label">Szerepkörök</label>
              <RoleChecks value={roles} disabled={!canEdit || isMe} onChange={setRoles} options={ROLES.filter(([k]) => isManager || LOW_ROLES.includes(k) || orig.includes(k))} /></div>

            {orig.includes('tester') ? (
              <div className="acc-modes">
                <label className="adm-label">Tesztelői játékmódok <span className="adm-muted">({modes.length} kiválasztva)</span></label>
                {!a.discord_id ? <p className="adm-muted">Add meg és mentsd el a Discord ID-t, hogy játékmódokat lehessen választani.</p> : (
                  <div className="acc-roles">
                    {GAMEMODES.map((g) => {
                      const on = modes.includes(g.label), off = !canEdit || isMe || modeBusy;
                      return (
                        <label key={g.slug} className={'acc-role' + (on ? ' on' : '') + (off ? ' off' : '')} title={isMe ? 'Magadnak nem adhatsz tester rangot' : ''}>
                          <input type="checkbox" checked={on} disabled={off} onChange={() => toggleMode(g.label)} />{g.label}
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : roles.includes('tester') ? <p className="adm-muted">Mentés után itt választhatod ki a tesztelői játékmódokat.</p> : null}
          </div>

          <aside className="acc-side">
            <h4 className="acc-sideTitle">Biztonság</h4>
            <div className="acc-meta adm-muted">
              <span>Passkey {a.passkeys > 0 ? <span className="adm-pill active">{a.passkeys} db</span> : <b>nincs</b>}</span>
              <span>6 jegyű kód {a.totp ? <span className="adm-pill active">be van állítva</span> : <b>nincs</b>}</span>
              <span>Szóbeli figyelmeztetés <b>{a.verbals || 0}</b></span>
              <span>Létrehozva <b>{fmt(a.created_at)}</b></span>
            </div>

            <h4 className="acc-sideTitle">Műveletek</h4>
            <div className="acc-actions">
              <button className="adm-btn" disabled={!canEdit || !changed || !roles.length} onClick={save}>Mentés</button>
              <button className="adm-btn warn" disabled={!canWarn || (isMe && !isManager)} title={isMe && !isManager ? 'Magadnak nem adhatsz figyelmeztetést' : ''} onClick={onWarn}>Figyelmeztetés</button>
              <button className="adm-btn soft" disabled={!canEdit} onClick={onPassword}>Jelszó</button>
              {(a.passkeys > 0 || a.totp) && <button className="adm-btn soft" disabled={!canEdit} title="Elveszett eszköz / telefon esetén" onClick={async () => (await confirm({ title: 'Passkey-ek és 6 jegyű kód törlése', message: `${a.display_name} összes passkey-ének és a 6 jegyű kódjának törlése? Utána újra csak jelszóval tud belépni, és új passkey-t (vagy kódot) kell beállítania.`, confirmLabel: 'Törlés' })) && run({ action: 'resetPasskeys', username: a.username }, `${a.display_name} passkey-ei és 6 jegyű kódja törölve.`)}>Passkey reset</button>}
              <button className="adm-btn danger" disabled={!canEdit || isMe} title={isMe ? 'Magadat nem törölheted' : ''} onClick={async () => (await confirm({ title: 'Fiók törlése', message: `${a.display_name} fiókjának törlése? A belépés azonnal megszűnik.`, confirmLabel: 'Törlés' })) && run({ action: 'delete', username: a.username }, `${a.display_name} fiókja törölve.`)}>Törlés</button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

function PasswordModal({ a, onClose, onSubmit }) {
  const [pw, setPw] = useState('');
  return (
    <div className="adm-modalBg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="adm-modal">
        <h2>Új jelszó · {a.display_name}</h2>
        <p className="adm-muted">A jelszó azonnal érvényes, a régi megszűnik. Add át neki biztonságos módon.</p>
        <label className="adm-label">Új jelszó (legalább 16 karakter)</label>
        <div className="adm-prow" style={{ flexWrap: 'nowrap' }}>
          <input className="adm-input" value={pw} onChange={(e) => setPw(e.target.value)} maxLength={100} autoFocus autoComplete="new-password" />
          <button type="button" className="adm-btn soft" onClick={() => setPw(genPassword())}>Generálás</button>
        </div>
        <div className="adm-prow">
          <button className="adm-btn soft" onClick={onClose}>Mégse</button>
          <button className="adm-btn" disabled={pw.length < PW_MIN} onClick={() => onSubmit(pw)}>Jelszó módosítása</button>
        </div>
      </div>
    </div>
  );
}
