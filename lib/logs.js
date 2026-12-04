import { adminDb, roleLabel } from './admin';
import { clearStatsCache } from './stats';
import { PANEL_ACTIONS, logPanel } from './settings';
import { isHighTier } from './tiers';
import { addDays, dayStart } from './time';

import { LOG_CATS, LOG_DAYS, LOG_GROUPS, MANAGER_ONLY_CATS } from './logMeta';
export { LOG_CATS, LOG_DAYS, LOG_GROUPS, MANAGER_ONLY_CATS };

const SNOW = /^\d{5,25}$/;
const TYPE = { test: 'Várólista teszt', high: 'Magas teszt', help: 'Általános ticket', partner: 'Partnerségi ticket', ban_appeal: 'Kitiltás fellebbzés', tier_account: 'Tier és fiók', tgf: 'TGF', staff_report: 'Staff jelentés' };
const GREEN = '#4ade80', RED = '#ff5c5c', PURPLE = '#8f7cff', GOLD = '#ffd86b', BLUE = '#7cc4ff', ORANGE = '#ffb454';

const chunk = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
const must = (r) => { if (r.error) throw r.error; return r.data || []; };
const MISSING = ['PGRST205', '42P01'];

async function auditRows(db, cat, since, strict) {
  const r = await db.from('audit_log').select('id,created_at,actor,action,data').eq('cat', cat).gte('created_at', since).order('created_at', { ascending: false }).limit(500);
  if (r.error) {
    if (strict) throw r.error;
    if (!MISSING.includes(String(r.error.code))) console.error('audit_log:', r.error.message);
    return [];
  }
  return r.data || [];
}
const clip = (v, n = 400) => { const t = String(v ?? ''); return t.length > n ? t.slice(0, n) + '…' : t; };
const BAN_FIELD = { reason: ['Indok', (v) => clip(v) || '–'], expires_at: ['Lejárat', (v) => (v ? dateHu(v) : 'Végleges')], images: ['Képek', (v) => `${v} db`] };
const ACC_FIELD = { role: ['Szerepkör', (v) => (v ? roleLabel(v) : '–')], discord_id: ['Discord ID', (v) => v || '–'], display_name: ['Név', (v) => v || '–'] };
const ACC_TITLE = {
  acc_create: ['Fiók létrehozva', GREEN], acc_update: ['Fiók módosítva', GOLD], acc_password: ['Jelszó megváltoztatva', PURPLE], acc_passkeys: ['Passkey-k törölve (admin)', ORANGE],
  acc_delete: ['Fiók törölve', RED], acc_passkey_add: ['Passkey regisztrálva', BLUE], acc_passkey_remove: ['Passkey törölve', ORANGE],
  acc_totp_add: ['6 jegyű kód beállítva', BLUE], acc_totp_remove: ['6 jegyű kód törölve', ORANGE],
  acc_unlink: ['Minecraft összekötés bontva', ORANGE], acc_self_delete: ['Saját fiók törölve', RED], acc_sessions: ['Munkamenetek kiléptetve', BLUE],
};

async function actorResolver(db) {
  const [admins, staff] = await Promise.all([
    db.from('admins').select('username,display_name,role,discord_id'),
    db.from('staff').select('discord_id,name,mc_uuid,is_regulator,is_tester'),
  ]);
  const A = admins.error ? [] : admins.data || [];
  const S = staff.error ? [] : staff.data || [];
  const sById = new Map(S.map((s) => [s.discord_id, s]));
  const aById = new Map(A.filter((a) => a.discord_id).map((a) => [a.discord_id, a]));
  const aByName = new Map();
  for (const a of A) { aByName.set(String(a.username).toLowerCase(), a); if (a.display_name) aByName.set(a.display_name.toLowerCase(), a); }

  const build = (adm, st, fallbackName) => {
    let roleKey = 'other', role = 'Staff';
    if (adm) { roleKey = adm.role; role = roleLabel(adm.role); }
    else if (st?.is_regulator) { roleKey = 'regulator'; role = 'Regulátor'; }
    else if (st?.is_tester) { roleKey = 'tester'; role = 'Tesztelő'; }
    if (adm && st?.is_tester && !st.is_regulator && adm.role === 'regulator') { roleKey = 'regulator'; }
    return { name: adm?.display_name || adm?.username || st?.name || fallbackName || 'Ismeretlen', uuid: st?.mc_uuid || null, role, roleKey };
  };
  return (ref) => {
    const key = String(ref ?? '').trim();
    if (!key) return { name: 'Ismeretlen', uuid: null, role: 'Ismeretlen', roleKey: 'other' };
    if (key === 'web-admin') return { name: 'Web admin', uuid: null, role: 'Admin panel', roleKey: 'admin' };
    if (SNOW.test(key)) return build(aById.get(key), sById.get(key), 'Ismeretlen staff');
    const adm = aByName.get(key.toLowerCase());
    const st = adm?.discord_id ? sById.get(adm.discord_id) : null;
    const r = build(adm, st, key);
    if (!adm) r.name = key;
    return r;
  };
}

async function playerMap(db, ids) {
  const out = new Map();
  for (const part of chunk([...new Set(ids.filter(Boolean))], 150)) {
    const r = await db.from('players').select('discord_id,mc_name,mc_uuid').in('discord_id', part);
    for (const p of r.data || []) out.set(p.discord_id, p);
  }
  return out;
}

const F = (k, v) => (v === null || v === undefined || v === '' ? null : [k, String(v)]);
const fields = (...a) => a.filter(Boolean);
const dateHu = (iso) => (iso ? new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'medium', timeStyle: 'short' }) : null);

export async function getLogs(cat, days, { system = false } = {}) {
  const all = cat === 'osszes';
  if (!all && !LOG_CATS.some(([k]) => k === cat)) throw new Error('bad category');
  const db = adminDb();
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const who = await actorResolver(db);
  const E = [];
  const has = (c) => (system || !MANAGER_ONLY_CATS.includes(c)) && (all || c === cat);
  const single = !all;
  const jobs = [];
  const run = (c, fn) => async () => {
    try { await fn((e) => E.push({ cat: c, ...e })); } catch (e) { if (single) throw e; console.error('logs:', c, e?.message || e); }
  };

  const resultBlock = (c) => async (push) => {
    const src = c === 'kiirasok' ? 'kiiras' : 'test';
    const rows = must(await db.from('result_history').select('id,discord_id,gamemode,tier,tester_id,created_at').eq('source', src).gte('created_at', since).order('created_at', { ascending: false }).limit(500));
    let rem = [], ann = [];
    if (c === 'kiirasok') {
      const [r1, r2] = await Promise.all([
        db.from('result_announcements').select('id,discord_id,gamemode,old_tier,set_by_name,set_by_discord,created_at').is('tier', null).gte('created_at', since).order('created_at', { ascending: false }).limit(200),
        db.from('result_announcements').select('discord_id,gamemode,tier,old_tier,details,created_at').not('tier', 'is', null).gte('created_at', since).order('created_at', { ascending: false }).limit(1000),
      ]);
      rem = r1.error ? [] : r1.data || [];
      ann = r2.error ? [] : r2.data || [];
    }
    const pm = await playerMap(db, [...rows, ...rem].map((r) => r.discord_id));
    const used = new Set();
    const matchAnn = (r) => {
      const t = Date.parse(r.created_at);
      let best = null, bd = 10 * 60000;
      ann.forEach((x, i) => {
        if (used.has(i) || x.discord_id !== r.discord_id || x.gamemode !== r.gamemode || x.tier !== r.tier) return;
        const d = Math.abs(Date.parse(x.created_at) - t);
        if (d <= bd) { bd = d; best = i; }
      });
      if (best === null) return null;
      used.add(best);
      return ann[best];
    };
    for (const r of rows) {
      const p = pm.get(r.discord_id);
      const a = c === 'kiirasok' ? matchAnn(r) : null;
      const high = isHighTier(r.tier);
      const det = a?.details && typeof a.details === 'object' ? a.details : null;
      const fights = Array.isArray(det?.fights) ? det.fights : [];
      const played = fights.filter((f) => f.opp && Number.isFinite(Number(f.l)) && Number.isFinite(Number(f.r)));
      const won = played.filter((f) => Number(f.l) > Number(f.r)).length;
      const fightLines = fights.slice(0, 30).map((f) => (f.opp ? `${f.tier} · ${f.opp} ${f.l}–${f.r}${f.note ? ` (${clip(f.note, 80)})` : ''}` : `${f.tier} · ${clip(f.note, 200)}`)).join('\n');
      push({ id: `h${r.id}`, at: r.created_at, actor: who(r.tester_id), tier: r.tier, high,
        title: c === 'kiirasok' ? (det ? 'Magas eredmény kiírva' : 'Tier kiírva') : (high ? 'Magas teszt eredmény' : 'Teszt eredmény'),
        tone: high ? GOLD : c === 'kiirasok' ? PURPLE : RED,
        fields: fields(F('Játékos', p?.mc_name || det?.mc_name || 'Ismeretlen játékos'), F('Játékmód', r.gamemode), F('Eredmény', r.tier),
          F('Előző tier', a?.old_tier ? a.old_tier : (a ? 'Nem volt' : null)),
          det ? F('Tesztelt tier', det.tested) : null,
          det && typeof det.success === 'boolean' ? F('Teszt kimenetele', det.success ? 'Sikeres' : `Sikertelen (egy tierrel lejjebb: ${r.tier})`) : null,
          det?.reason ? F('Indok (eredmény ≠ fightok)', clip(det.reason, 300)) : null,
          played.length ? F('Fight mérleg', `${won} nyert / ${played.length - won} vesztett (${played.length} fight)`) : null,
          fights.length ? F('Fightok', fightLines) : null,
          F('Discord ID', r.discord_id)) });
    }
    for (const r of rem) {
      const p = pm.get(r.discord_id);
      push({ id: `r${r.id}`, at: r.created_at, actor: who(r.set_by_discord || r.set_by_name), title: 'Tier eltávolítva', tier: r.old_tier, tone: ORANGE,
        fields: fields(F('Játékos', p?.mc_name || 'Ismeretlen játékos'), F('Játékmód', r.gamemode), F('Régi tier', r.old_tier), F('Discord ID', r.discord_id)) });
    }
  };
  if (has('kiirasok')) jobs.push(run('kiirasok', resultBlock('kiirasok')));
  if (has('tesztek')) jobs.push(run('tesztek', resultBlock('tesztek')));

  if (has('kitiltasok')) jobs.push(run('kitiltasok', async (push) => {
    const r = await db.from('bans').select('id,discord_id,mc_name,reason,expires_at,banned_by,created_at,lifted_by,lifted_at').or(`created_at.gte.${since},lifted_at.gte.${since}`).order('created_at', { ascending: false }).limit(500);
    for (const b of must(r)) {
      const target = b.mc_name || 'Ismeretlen játékos';
      if (b.created_at >= since) push({ id: `b${b.id}`, at: b.created_at, actor: who(b.banned_by), title: 'Kitiltás', tone: RED,
        fields: fields(F('Játékos', target), F('Discord ID', b.discord_id), F('Lejárat', b.expires_at ? dateHu(b.expires_at) : 'Végleges'), F('Indok', b.reason)) });
      if (b.lifted_at && b.lifted_at >= since) push({ id: `u${b.id}`, at: b.lifted_at, actor: who(b.lifted_by), title: 'Kitiltás feloldva', tone: GREEN,
        fields: fields(F('Játékos', target), F('Discord ID', b.discord_id), F('Eredeti indok', b.reason)) });
    }
    for (const x of await auditRows(db, 'kitiltasok', since, false)) {
      const d = x.data || {};
      const REQ = { ban_request: ['Ban kérelem beküldve', GOLD], ban_approve: ['Ban kérelem elfogadva', GREEN], ban_reject: ['Ban kérelem elutasítva', RED] };
      const CHG = { ban_change_request: ['Ban módosítási kérelem beküldve', GOLD], ban_change_approve: ['Ban módosítási kérelem elfogadva', GREEN], ban_change_reject: ['Ban módosítási kérelem elutasítva', RED] };
      if (CHG[x.action]) {
        const KL = { unban: 'Feloldás', edit: 'Módosítás', resend: 'Újraküldés' };
        push({ id: `m${x.id}`, at: x.created_at, actor: who(x.actor), title: CHG[x.action][0], tone: CHG[x.action][1], locked: true,
          fields: fields(F('Játékos', d.mc_name || 'Ismeretlen játékos'), F('Discord ID', d.discord_id), F('Művelet', KL[d.kind] || d.kind), x.action !== 'ban_change_request' ? F('Beküldte', d.by) : null,
            F('Indok / megjegyzés', clip(d.note, 300)), x.action === 'ban_change_request' && d.kind === 'edit' ? F('Új indok', clip(d.reason, 300)) : null) });
        continue;
      }
      if (REQ[x.action]) {
        push({ id: `q${x.id}`, at: x.created_at, actor: who(x.actor), title: REQ[x.action][0], tone: REQ[x.action][1], locked: true,
          fields: fields(F('Játékos', d.mc_name || 'Ismeretlen játékos'), F('Discord ID', d.discord_id), x.action !== 'ban_request' ? F('Beküldte', d.by) : null,
            F('Moderátorok', d.mod1 && d.mod2 ? `${d.mod1}, ${d.mod2}` : null), x.action === 'ban_request' ? F('Lejárat', d.expires_at ? dateHu(d.expires_at) : 'Végleges') : null,
            F('Indok', x.action === 'ban_request' ? clip(d.reason, 300) : null), F('Megjegyzés', d.note)) });
        continue;
      }
      if (x.action !== 'ban_edit') continue;
      push({ id: `e${x.id}`, at: x.created_at, actor: who(x.actor), title: 'Kitiltás módosítva', tone: ORANGE, locked: true,
        fields: fields(F('Játékos', d.mc_name || 'Ismeretlen játékos'), F('Discord ID', d.discord_id),
          ...(d.changes || []).map((c) => { const [label, f] = BAN_FIELD[c.k] || [c.k, String]; return F(label, `${f(c.from)} → ${f(c.to)}`); })) });
    }
  }));

  if (has('cooldownok')) jobs.push(run('cooldownok', async (push) => {
    const CD = { cd_set: ['Cooldown beállítva', ORANGE], cd_reset: ['Cooldown törölve', GREEN] };
    for (const x of await auditRows(db, 'cooldownok', since, single)) {
      const d = x.data || {};
      const [title, tone] = CD[x.action] || [x.action, PURPLE];
      push({ id: `o${x.id}`, at: x.created_at, actor: who(x.actor), title, tone, locked: true,
        fields: fields(F('Játékos', d.mc_name || 'Ismeretlen játékos'), F('Játékmód', d.gamemode),
          x.action === 'cd_set' ? F('Lejár', dateHu(d.until)) : null, x.action === 'cd_set' ? F('Hossz', d.days ? `${d.days} nap` : null) : null,
          x.action === 'cd_reset' ? F('Előző állapot', d.prevUntil ? `Aktív volt, lejárt volna: ${dateHu(d.prevUntil)}` : 'Nem volt aktív cooldown') : null,
          F('Discord ID', d.discord_id)) });
    }
  }));

  if (has('defensek')) jobs.push(run('defensek', async (push) => {
    const DEF = { def_add: ['Defense hozzáadva', GREEN], def_delete: ['Defense törölve', RED], def_move: ['Defense áthelyezve', GOLD] };
    for (const x of await auditRows(db, 'defensek', since, single)) {
      const d = x.data || {};
      const [title, tone] = DEF[x.action] || [x.action, PURPLE];
      const mv = x.action === 'def_move' && d.from && d.to;
      push({ id: `g${x.id}`, at: x.created_at, actor: who(x.actor), title, tone, locked: true,
        fields: mv
          ? fields(F('Játékos', d.from.name === d.to.name ? d.to.name : `${d.from.name} → ${d.to.name}`), F('Játékmód', d.from.gamemode === d.to.gamemode ? d.to.gamemode : `${d.from.gamemode} → ${d.to.gamemode}`), F('Tier', d.from.tier === d.to.tier ? d.to.tier : `${d.from.tier} → ${d.to.tier}`), F('Megjegyzés', d.note))
          : fields(F('Játékos', d.name), F('Játékmód', d.gamemode), F('Tier', d.tier), F('Megjegyzés', d.note)) });
    }
  }));

  // Tier visszaállítás: a teljes lista a Kiírások közé kerül (nincs külön szekció); az audit kategória neve belül marad.
  if (has('kiirasok')) jobs.push(run('kiirasok', async (push) => {
    for (const x of await auditRows(db, 'tier_visszaallitas', since, single)) {
      const d = x.data || {};
      const items = Array.isArray(d.items) ? d.items : [];
      const list = items.map((i) => `${i.name} (${i.gamemode}): ${i.from || '–'} → ${i.to || 'eltávolítva'}`).join('\n');
      push({ id: `tr${x.id}`, at: x.created_at, actor: who(x.actor), title: 'Tier visszaállítás', tone: ORANGE, locked: true,
        fields: fields(F('Időszak', d.from && d.to ? `${dateHu(d.from)} – ${dateHu(d.to)}` : null), F('Játékmód', d.gamemode || 'Minden játékmód'),
          F('Visszaállítva', d.done), F('Sikertelen', d.failed || null), F('Érintett játékosok', items.length || null), F('Összes változás', list || null)) });
    }
  }));

  if (has('bridgek')) jobs.push(run('bridgek', async (push) => {
    const BR = { bridge_add: ['Bridge kiadva', GREEN], bridge_use: ['Bridge felhasználva', GOLD], bridge_revoke: ['Bridge visszavonva', RED] };
    for (const x of await auditRows(db, 'bridgek', since, single)) {
      const d = x.data || {};
      const [title, tone] = BR[x.action] || [x.action, PURPLE];
      push({ id: `br${x.id}`, at: x.created_at, actor: who(x.actor), title, tone, locked: true,
        fields: fields(F('Játékos', d.name), F('Játékmód', d.gamemode), F('Tier', d.tier), F('Kihívó', d.challenger), F('Eredmény', d.score),
          F('Megjegyzés', d.note), d.manual ? F('Forrás', 'Kézi') : null) });
    }
  }));

  if (has('tesztelok')) jobs.push(run('tesztelok', async (push) => {
    const TST = { tester_add: ['Tesztelő hozzáadva', GREEN], tester_remove: ['Tesztelő elvéve', RED] };
    for (const x of await auditRows(db, 'tesztelok', since, single)) {
      const d = x.data || {};
      const [title, tone] = TST[x.action] || [x.action, PURPLE];
      push({ id: `k${x.id}`, at: x.created_at, actor: who(x.actor), title, tone, locked: true,
        fields: fields(F('Tesztelő', d.name), F('Játékmód', d.gamemode), F('Discord ID', d.discord_id)) });
    }
  }));

  if (has('fiokok')) jobs.push(run('fiokok', async (push) => {
    for (const x of await auditRows(db, 'fiokok', since, single)) {
      const d = x.data || {};
      const [title, tone] = ACC_TITLE[x.action] || [x.action, PURPLE];
      push({ id: `f${x.id}`, at: x.created_at, actor: who(x.actor), title, tone, locked: true,
        fields: fields(F('Fiók', d.target), ['acc_create', 'acc_delete'].includes(x.action) ? F('Szerepkör', d.role ? roleLabel(d.role) : null) : null, ['acc_create', 'acc_delete'].includes(x.action) ? F('Discord ID', d.discord_id) : null,
          ...(d.changes || []).map((c) => { const [label, f] = ACC_FIELD[c.k] || [c.k, String]; return F(label, `${f(c.from)} → ${f(c.to)}`); })) });
    }
  }));

  if (has('eszkozok')) jobs.push(run('eszkozok', async (push) => {
    const DEV = {
      dev_request: ['Új eszközről próbáltak belépni', GOLD], dev_added: ['Új eszköz felvéve', GREEN], dev_approve: ['Eszköz jóváhagyva (Discord)', GREEN],
      dev_deny: ['Eszköz elutasítva (Discord)', RED], dev_expired: ['Az eszköz jóváhagyása lejárt', ORANGE], dev_remove: ['Eszköz eltávolítva', ORANGE], dev_remove_all: ['Minden eszköz eltávolítva', RED],
    };
    for (const x of await auditRows(db, 'eszkozok', since, false)) {
      const d = x.data || {};
      const [title, tone] = DEV[x.action] || [x.action, PURPLE];
      push({ id: `d${x.id}`, at: x.created_at, actor: who(x.actor), title, tone, locked: true,
        fields: fields(F('Fiók', d.target), F('Eszköz', d.label), F('Kérés kódja', d.code), F('Döntött', d.by), F('Darab', d.count),
          F('Kijelentkeztetve', d.signOut ? 'Igen' : null)) });
    }
  }));

  if (has('rendszer')) jobs.push(run('rendszer', async (push) => {
    for (const x of await auditRows(db, 'rendszer', since, false)) {
      const d = x.data || {};
      push({ id: `s${x.id}`, at: x.created_at, actor: who(x.actor), title: x.action === 'incident_resolve' ? 'Üzemzavar kézzel lezárva' : x.action, tone: BLUE, locked: true, fields: fields(F('Üzemzavar', d.title), F('Típus', d.kind)) });
    }
  }));

  if (has('ticketek')) jobs.push(run('ticketek', async (push) => {
    const cols = 'channel_id,type,gamemode,mc_name,player_name,subject,claimed_by,co_claimed_by,claimed_at,closed_by,closed_at';
    const r = await db.from('tickets').select(cols).in('type', ['test', 'high', 'help', 'partner', 'ban_appeal', 'tier_account', 'tgf', 'staff_report']).or(`claimed_at.gte.${since},closed_at.gte.${since}`).order('channel_id', { ascending: false }).limit(800);
    for (const t of must(r)) {
      const base = [F('Típus', TYPE[t.type] || t.type), F('Játékos', t.mc_name || t.player_name), F('Játékmód', t.gamemode), F('Tárgy', t.subject)];
      if (t.claimed_by && t.claimed_at && t.claimed_at >= since) push({ id: `c${t.channel_id}`, at: t.claimed_at, actor: who(t.claimed_by), title: 'Ticket átvéve', tone: BLUE,
        fields: fields(...base, F('Második átvevő', t.co_claimed_by ? who(t.co_claimed_by).name : null)) });
      if (t.closed_by && t.closed_at && t.closed_at >= since) push({ id: `x${t.channel_id}`, at: t.closed_at, actor: who(t.closed_by), title: 'Ticket lezárva', tone: GREEN, fields: fields(...base) });
    }
  }));

  if (has('figyelmeztetesek')) jobs.push(run('figyelmeztetesek', async (push) => {
    const [w, ad] = await Promise.all([
      db.from('admin_warnings').select('id,username,kind,reason,suggestion,issued_by,created_at,expires_at').gte('created_at', since).order('created_at', { ascending: false }).limit(500),
      db.from('admins').select('username,display_name'),
    ]);
    const dn = new Map((ad.data || []).map((a) => [a.username, a.display_name || a.username]));
    for (const x of must(w)) push({ id: `w${x.id}`, at: x.created_at, actor: who(x.issued_by), title: x.kind === 'verbal' ? 'Szóbeli figyelmeztetés' : 'Figyelmeztetés', tone: x.kind === 'verbal' ? GOLD : RED,
      fields: fields(F('Címzett', dn.get(x.username) || x.username), F('Indok', x.reason), F('Javaslat', x.suggestion), F('Lejárat', x.kind === 'warn' ? dateHu(x.expires_at) : 'Nem számít pontnak')) });
  }));

  if (has('jelentkezesek')) jobs.push(run('jelentkezesek', async (push) => {
    const r = await db.from('applications').select('id,discord_name,position,status,reviewed_by,reviewed_at,note').in('status', ['accepted', 'rejected']).gte('reviewed_at', since).order('reviewed_at', { ascending: false }).limit(500);
    const POS = { teszter: 'Teszter', moderator: 'Moderátor', regulator: 'Regulátor' };
    for (const a of must(r)) push({ id: `a${a.id}`, at: a.reviewed_at, actor: who(a.reviewed_by), title: a.status === 'accepted' ? 'Jelentkezés elfogadva' : 'Jelentkezés elutasítva', tone: a.status === 'accepted' ? GREEN : RED,
      fields: fields(F('Jelentkező', a.discord_name), F('Pozíció', POS[a.position] || a.position), F('Megjegyzés', a.note)) });
    // szóbeli, AI szóbeli értékelés, tömeges döntés, törlés (ezek az audit naplóból jönnek)
    const ORAL = { passed: 'Átment', failed: 'Nem ment át', pending: 'Függőben' };
    const POS2 = { ...POS, partner_manager: 'Partner Manager', partner: 'Partner Manager' };
    for (const x of await auditRows(db, 'jelentkezesek', since, single)) {
      const d = x.data || {};
      const t = x.action === 'oral' ? ['Szóbeli rögzítve', d.result === 'passed' ? GREEN : d.result === 'failed' ? RED : ORANGE, fields(F('Eredmény', ORAL[d.result] || d.result), F('Panel fiók', d.panel_account), F('Jelentkezés', `#${d.id}`))]
        : x.action === 'oral_ai' ? ['Szóbeli AI értékelés', PURPLE, fields(F('Jelentkezés', `#${d.id}`), F('Előtte', d.before != null ? `${d.before}%` : null), F('Utána', d.after != null ? `${d.after}%` : null))]
        : x.action === 'bulk_decision' ? [d.status === 'accepted' ? 'Tömeges elfogadás' : 'Tömeges elutasítás', d.status === 'accepted' ? GREEN : RED, fields(F('Elbírálva', d.done), F('Kihagyva', d.skipped), F('Üzenet', d.message))]
        : x.action === 'app_delete' ? ['Jelentkezés törölve', RED, fields(F('Jelentkező', d.name), F('Pozíció', POS2[d.position] || d.position), F('Státusz', d.status))]
        : null;
      if (t) push({ id: `ja${x.id}`, at: x.created_at, actor: who(x.actor), title: t[0], tone: t[1], locked: true, fields: t[2] });
    }
  }));

  if (has('inaktivitas')) jobs.push(run('inaktivitas', async (push) => {
    const r = await db.from('staff_inactivity').select('id,discord_id,name,reason,days,starts_at,ends_at,created_at').gte('created_at', since).order('created_at', { ascending: false }).limit(500);
    for (const i of must(r)) {
      const a = who(i.discord_id);
      if (i.name && a.name === 'Ismeretlen staff') a.name = i.name;
      push({ id: `i${i.id}`, at: i.created_at, actor: a, title: 'Inaktivitás jelezve', tone: ORANGE,
        fields: fields(F('Indok', i.reason), F('Időtartam', `${i.days} nap`), F('Eddig', dateHu(i.ends_at))) });
    }
  }));

  if (has('panel')) jobs.push(run('panel', async (push) => {
    const r = await db.from('panel_log').select('id,created_at,actor,action,detail').gte('created_at', since).order('created_at', { ascending: false }).limit(500);
    if (r.error && !['PGRST205', '42P01'].includes(String(r.error.code))) throw r.error;
    for (const x of r.error ? [] : r.data || []) push({ id: `p${x.id}`, at: x.created_at, actor: who(x.actor), title: PANEL_ACTIONS[x.action] || x.action, tone: PURPLE, locked: true, fields: fields(F('Részletek', x.detail)) });
  }));

  await Promise.all(jobs.map((j) => j()));
  E.sort((a, b) => (a.at < b.at ? 1 : -1));
  return E.slice(0, all ? 1500 : 600);
}

const TRASH_KINDS = {
  h: { tbl: 'result_history', key: 'id', mode: 'delete', time: 'created_at' },
  r: { tbl: 'result_announcements', key: 'id', mode: 'delete', time: 'created_at', cat: 'kiirasok' },
  b: { tbl: 'bans', key: 'id', mode: 'delete', time: 'created_at', cat: 'kitiltasok' },
  u: { tbl: 'bans', key: 'id', mode: 'clear', cols: ['lifted_by', 'lifted_at'], time: 'lifted_at', cat: 'kitiltasok' },
  c: { tbl: 'tickets', key: 'channel_id', snow: true, mode: 'clear', cols: ['claimed_by', 'claimed_at'], time: 'claimed_at', cat: 'ticketek' },
  x: { tbl: 'tickets', key: 'channel_id', snow: true, mode: 'clear', cols: ['closed_by'], time: 'closed_at', cat: 'ticketek' },
  w: { tbl: 'admin_warnings', key: 'id', mode: 'delete', time: 'created_at', cat: 'figyelmeztetesek' },
  a: { tbl: 'applications', key: 'id', mode: 'clear', cols: ['reviewed_by', 'reviewed_at'], time: 'reviewed_at', cat: 'jelentkezesek' },
  i: { tbl: 'staff_inactivity', key: 'id', mode: 'delete', time: 'created_at', cat: 'inaktivitas' },
};
const CAT_LABEL = Object.fromEntries(LOG_CATS);
const NO_TRASH = 'A visszaállításhoz előbb futtasd le az sql/update_logs_restore.sql fájlt a Supabase SQL Editorban (addig a törlés le van tiltva, hogy ne vesszen el adat).';

function cleanSnap(e) {
  const t = (v, n) => String(v ?? '').slice(0, n);
  const a = e?.actor && typeof e.actor === 'object' ? e.actor : {};
  return {
    title: t(e?.title, 120) || 'Log bejegyzés',
    tone: /^#[0-9a-f]{6}$/i.test(String(e?.tone)) ? e.tone : null,
    tier: e?.tier ? t(e.tier, 20) : null,
    actor: { name: t(a.name, 60) || 'Ismeretlen', role: t(a.role, 40), roleKey: t(a.roleKey, 20) || 'other', uuid: a.uuid ? t(a.uuid, 40) : null },
    fields: (Array.isArray(e?.fields) ? e.fields : []).filter((f) => Array.isArray(f) && f.length >= 2).slice(0, 12).map(([k, v]) => [t(k, 40), t(v, 500)]),
  };
}

export async function deleteLog(id, by = 'Ismeretlen', entry = null) {
  const m = /^([a-z])(.+)$/.exec(String(id || ''));
  if (!m) return { error: 'Hibás azonosító.' };
  const [, kind, key] = m;
  if (kind === 'p') return { error: 'A panel napló bejegyzései nem törölhetők.' };
  if (['e', 'f', 'g', 'd', 's', 'k', 'o', 'q'].includes(kind)) return { error: 'A kitiltás módosítások, a cooldown, staff fiók, defense, eszköz és rendszer műveletek naplója nem törölhető.' };
  const k = TRASH_KINDS[kind];
  if (!k) return { error: 'Ismeretlen bejegyzés.' };
  if (k.snow ? !/^\d{5,25}$/.test(key) : !/^\d{1,15}$/.test(key)) return { error: 'Hibás azonosító.' };
  const db = adminDb();
  const dbErr = (e, what) => { console.error(what, e?.message || e); return { error: 'A törlés nem sikerült (adatbázis hiba).' }; };

  const sel = k.mode === 'delete' ? '*' : [...new Set([...k.cols, k.time])].join(',');
  const { data: row, error: se } = await db.from(k.tbl).select(sel).eq(k.key, key).maybeSingle();
  if (se) return dbErr(se, 'deleteLog (olvasás):');
  if (!row) return { error: 'A bejegyzés már nem létezik.' };
  if (kind === 'b' && row.active && (!row.expires_at || row.expires_at > new Date().toISOString())) return { error: 'Ez a kitiltás még érvényben van: előbb oldd fel, utána törölhető a napló.' };
  if (k.mode === 'clear' && k.cols.every((c) => row[c] === null || row[c] === undefined)) return { error: 'Ez a bejegyzés már törölve van.' };

  const snap = cleanSnap(entry);
  const cat = k.cat || (row.source === 'kiiras' ? 'kiirasok' : 'tesztek');
  const ins = await db.from('log_trash').insert({
    deleted_by: String(by).slice(0, 80), log_id: String(id), cat, event_at: row[k.time] || null,
    title: snap.title, fields: snap.fields, actor: snap.actor, tone: snap.tone, tier: snap.tier, op: k.mode, tbl: k.tbl,
    payload: k.mode === 'delete' ? row : { key: k.key, value: key, prev: Object.fromEntries(k.cols.map((c) => [c, row[c] ?? null])), nullCols: k.cols },
  }).select('id').single();
  if (ins.error) {
    if (MISSING.includes(String(ins.error.code))) return { error: NO_TRASH };
    return dbErr(ins.error, 'deleteLog (kuka):');
  }

  const r = k.mode === 'delete'
    ? await db.from(k.tbl).delete().eq(k.key, key)
    : await db.from(k.tbl).update(Object.fromEntries(k.cols.map((c) => [c, null]))).eq(k.key, key);
  if (r.error) {
    await db.from('log_trash').delete().eq('id', ins.data.id);
    return dbErr(r.error, 'deleteLog:');
  }
  clearStatsCache();
  await logPanel(db, by, 'log_delete', `${CAT_LABEL[cat] || cat}: ${snap.title}${snap.fields.length ? ' (' + snap.fields.slice(0, 3).map(([, v]) => v).join(' · ') + ')' : ''}`);
  return { ok: true };
}

export async function getTrash(days) {
  const db = adminDb();
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const r = await db.from('log_trash').select('id,deleted_at,deleted_by,cat,event_at,title,fields,actor,tone,tier').is('restored_at', null).gte('deleted_at', since).order('deleted_at', { ascending: false }).limit(500);
  if (r.error) throw r.error;
  return (r.data || []).map((t) => ({
    id: `t${t.id}`, trashId: t.id, at: t.event_at || t.deleted_at, cat: t.cat,
    actor: t.actor?.name ? t.actor : { name: 'Ismeretlen', role: 'Ismeretlen', roleKey: 'other', uuid: null },
    title: t.title, tier: t.tier || undefined, tone: t.tone || ORANGE,
    fields: [...(t.fields || []), ['Kategória', CAT_LABEL[t.cat] || t.cat], ['Törölte', `${t.deleted_by} · ${dateHu(t.deleted_at)}`]],
  }));
}

async function applyRestore(db, t) {
  const p = t.payload || {};
  if (t.op === 'delete') {
    let r = await db.from(t.tbl).insert(p);
    if (r.error && String(r.error.code) === '428C9') { const { id: _id, ...rest } = p; r = await db.from(t.tbl).insert(rest); }
    if (r.error) {
      if (String(r.error.code) === '23505') return { error: 'Ez a bejegyzés már létezik.' };
      console.error('restore:', r.error.message);
      return { error: 'Az adatbázis nem fogadta el a visszaállítást.' };
    }
    return { ok: true };
  }
  let q = db.from(t.tbl).update(p.prev || {}).eq(p.key, p.value);
  for (const c of p.nullCols || []) q = q.is(c, null);
  const r = await q.select(p.key);
  if (r.error) { console.error('restore:', r.error.message); return { error: 'Az adatbázis nem fogadta el a visszaállítást.' }; }
  if (!r.data?.length) return { error: 'Nem állítható vissza: a sor azóta megváltozott vagy törlődött.' };
  return { ok: true };
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]); }
  }));
  return out;
}

async function restoreEntries(db, ids, by) {
  const cl = await db.from('log_trash').update({ restored_at: new Date().toISOString(), restored_by: String(by).slice(0, 80) }).in('id', ids).is('restored_at', null).select('*');
  if (cl.error) {
    if (MISSING.includes(String(cl.error.code))) return { error: NO_TRASH };
    console.error('restore (lefoglalás):', cl.error.message);
    return { error: 'A visszaállítás nem sikerült (adatbázis hiba).' };
  }
  const rows = cl.data || [];
  const run = async (t) => { try { return await applyRestore(db, t); } catch (e) { console.error('restore:', e?.message || e); return { error: 'Váratlan hiba a visszaállításnál.' }; } };
  const dels = rows.filter((t) => t.op === 'delete');
  const clrs = rows.filter((t) => t.op !== 'delete');
  const ordered = [...dels, ...clrs];
  const results = [...(await pool(dels, 8, run)), ...(await pool(clrs, 8, run))];
  const failed = [];
  let restored = 0;
  ordered.forEach((t, i) => { if (results[i].ok) restored++; else failed.push({ id: t.id, error: results[i].error }); });
  if (failed.length) await db.from('log_trash').update({ restored_at: null, restored_by: null }).in('id', failed.map((f) => f.id));
  if (restored) clearStatsCache();
  return { restored, failed, already: ids.length - rows.length, rows: ordered.filter((_, i) => results[i].ok) };
}

export async function restoreLog(trashId, by = 'Ismeretlen') {
  const id = Number(trashId);
  if (!Number.isInteger(id) || id < 1) return { error: 'Hibás azonosító.' };
  const db = adminDb();
  const out = await restoreEntries(db, [id], by);
  if (out.error) return out;
  if (out.failed.length) return { error: out.failed[0].error };
  if (!out.restored) return { error: 'Ez a bejegyzés már vissza lett állítva.' };
  const t = out.rows[0];
  await logPanel(db, by, 'log_restore', `${CAT_LABEL[t.cat] || t.cat}: ${t.title}`);
  return { ok: true };
}

const CHUNK = 120;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export async function restoreRange({ from, to, basis, cat, dryRun, skip } = {}, by = 'Ismeretlen') {
  if (!DATE_RE.test(String(from)) || !DATE_RE.test(String(to))) return { error: 'Add meg a kezdő és a záró dátumot.' };
  if (from > to) return { error: 'A kezdő dátum nem lehet későbbi a zárónál.' };
  if (cat && !CAT_LABEL[cat]) return { error: 'Ismeretlen kategória.' };
  const start = dayStart(new Date(`${from}T12:00:00Z`));
  const endEx = addDays(new Date(`${to}T12:00:00Z`), 1);
  if (Number.isNaN(start.getTime()) || Number.isNaN(endEx.getTime())) return { error: 'Érvénytelen dátum.' };
  const col = basis === 'deleted' ? 'deleted_at' : 'event_at';
  const skipIds = (Array.isArray(skip) ? skip : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 2000);
  const db = adminDb();
  let q = db.from('log_trash').select('id,cat', { count: 'exact' }).is('restored_at', null).gte(col, start.toISOString()).lt(col, endEx.toISOString());
  if (cat) q = q.eq('cat', cat);
  if (skipIds.length) q = q.not('id', 'in', `(${skipIds.join(',')})`);
  q = q.order('event_at', { ascending: true }).limit(dryRun ? 5000 : CHUNK);
  const { data, count, error } = await q;
  if (error) {
    if (MISSING.includes(String(error.code))) return { error: NO_TRASH };
    console.error('restoreRange:', error.message);
    return { error: 'A visszaállítás nem sikerült (adatbázis hiba).' };
  }
  const list = data || [];
  const total = count ?? list.length;
  if (dryRun) {
    const byCat = {};
    for (const r of list) byCat[r.cat] = (byCat[r.cat] || 0) + 1;
    return { count: total, byCat };
  }
  if (!list.length) return { restored: 0, failed: [], remaining: 0 };
  const out = await restoreEntries(db, list.map((r) => r.id), by);
  if (out.error) return out;
  if (out.restored) {
    const per = {};
    for (const t of out.rows) per[t.cat] = (per[t.cat] || 0) + 1;
    await logPanel(db, by, 'log_restore', `${out.restored} log dátum szerint (${from} – ${to}): ${Object.entries(per).map(([c, n]) => `${CAT_LABEL[c] || c} ${n}`).join(', ')}`);
  }
  return { restored: out.restored, failed: out.failed, remaining: Math.max(0, total - list.length) };
}
