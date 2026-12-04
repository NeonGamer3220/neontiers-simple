import { adminDb } from './admin';
import { burst } from './notifyRules';

// Gyanús aktivitás: a meglévő táblákból számolja ki (nincs külön Discord csatorna), csak managernek látszik.
// Minden találatnak stabil azonosítója van, így a manager "Átnézve" jelölhet egy találatot (suspicious_reviews tábla).

const MISSING = ['PGRST205', '42P01', '42703', 'PGRST204']; // hiányzó tábla vagy oszlop
const isMissing = (e) => e && MISSING.includes(String(e.code));
const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;
const ms = (x) => (typeof x === 'number' ? x : Date.parse(x));
const iso = (t) => new Date(ms(t)).toISOString();

export const TH = {
  fastTestMin: 5,            // ennyi percnél gyorsabban lezárt teszt gyanús
  fastTestHighMin: 2,        // ennél gyorsabb: súlyos
  tierBurst: { n: 8, windowMs: 10 * MIN },   // egy staff tag ennyi kiírása / tier módosítása ennyi időn belül
  flip: { n: 3, windowMs: DAY },             // ugyanaz a játékos + játékmód ennyiszer változott
  repeatPair: { n: 3 },                      // ugyanaz a staff ugyanazt a játékost ennyiszer tesztelte
  banBurst: { n: 4, windowMs: 30 * MIN },
  banQuickLiftMs: 60 * MIN,
  editBurst: { n: 5, windowMs: 10 * MIN },
  deleteBurst: { n: 5, windowMs: 10 * MIN },
};

export const CATS = {
  tier: 'Gyors tier változtatás',
  test: 'Gyors teszt',
  ban: 'Ban / ban kerülés',
  staff: 'Staff visszaélés',
  login: 'Belépés és fiókok',
};

export const ALERT_LABEL = {
  brute_ip: ['Jelszó-találgatás gyanú', 'high'],
  shared_account: ['Egy fiók több különböző IP-ről', 'med'],
  alt_accounts: ['Több fiók ugyanarról az IP-ről', 'high'],
  failed_login: ['Sikertelen belépési kísérlet', 'low'],
};

const SEV = { high: 3, med: 2, low: 1 };

const dur = (msv) => {
  const s = Math.max(0, Math.round(msv / 1000));
  if (s < 60) return `${s} mp`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m} perc ${s % 60} mp` : `${Math.floor(m / 60)} óra ${m % 60} perc`;
};

const grab = async (q) => {
  const r = await q;
  if (r.error) throw r.error;
  return r.data || [];
};
const soft = async (q) => {
  try { return await grab(q); } catch (e) { if (!isMissing(e)) console.error('suspicious:', e?.message || e); return []; }
};

async function ticketRows(db, sinceIso) {
  const base = 'channel_id,type,gamemode,mc_name,player_name,player_id,claimed_by,closed_by,opened_at,closed_at,result_tier';
  const run = (cols) => db.from('tickets').select(cols).in('type', ['test', 'high']).eq('status', 'closed').gte('closed_at', sinceIso).order('closed_at', { ascending: false }).limit(2000);
  let r = await run(`${base},claimed_at`);
  if (r.error) r = await run(base);
  if (r.error) { if (!isMissing(r.error)) console.error('suspicious tickets:', r.error.message); return []; }
  return r.data || [];
}

export async function loadSuspicious({ days = 7 } = {}) {
  const db = adminDb();
  const d = [1, 7, 30].includes(Number(days)) ? Number(days) : 7;
  const sinceMs = Date.now() - d * DAY;
  const since = new Date(sinceMs).toISOString();

  const [hist, tickets, bans, audit, trash, alerts, staffRows, reviews] = await Promise.all([
    soft(db.from('result_history').select('id,discord_id,gamemode,tier,tester_id,source,created_at').gte('created_at', since).order('created_at', { ascending: false }).limit(6000)),
    ticketRows(db, since),
    soft(db.from('bans').select('id,discord_id,mc_name,reason,banned_by,created_at,active,lifted_by,lifted_at,expires_at').gte('created_at', new Date(sinceMs - 60 * DAY).toISOString()).order('created_at', { ascending: false }).limit(2000)),
    soft(db.from('audit_log').select('id,created_at,actor,action,data').in('action', ['ban_edit', 'def_delete', 'acc_delete', 'ticket_delete']).gte('created_at', since).order('created_at', { ascending: false }).limit(2000)),
    soft(db.from('log_trash').select('deleted_by,deleted_at').gte('deleted_at', since).limit(1000)),
    soft(db.from('security_alerts').select('id,at,kind,key,detail').gte('at', since).order('at', { ascending: false }).limit(300)),
    soft(db.from('staff').select('discord_id,name')),
    db.from('suspicious_reviews').select('id,status,note,reviewed_by,reviewed_at'),
  ]);
  // a detail oszlop még hiányozhat (sql/suspicious.sql): ilyenkor a nélkül kérjük le
  let alertRows = alerts;
  if (!alertRows.length) alertRows = await soft(db.from('security_alerts').select('id,at,kind,key').gte('at', since).order('at', { ascending: false }).limit(300));
  const reviewsMissing = Boolean(reviews.error);
  const reviewMap = new Map((reviews.data || []).map((r) => [r.id, r]));

  const staffName = new Map(staffRows.map((s) => [s.discord_id, s.name]));
  const who = (id) => (!id ? 'ismeretlen' : id === 'strike' ? 'Strike rendszer' : staffName.get(String(id)) || `Discord ${id}`);

  const pIds = [...new Set([...hist.map((h) => h.discord_id), ...tickets.map((t) => t.player_id), ...bans.map((b) => b.discord_id)].filter(Boolean))];
  const playerName = new Map();
  for (let i = 0; i < pIds.length; i += 200) {
    for (const p of await soft(db.from('players').select('discord_id,mc_name').in('discord_id', pIds.slice(i, i + 200)))) playerName.set(p.discord_id, p.mc_name);
  }
  const pname = (id, fallback) => playerName.get(String(id)) || fallback || `Discord ${id}`;

  const out = [];
  const add = (f) => out.push({ severity: 'med', ...f, at: iso(f.at) });

  // --- 1) Gyors teszt: a teszt lezárult, mielőtt egyáltalán le lehetett volna játszani ---
  for (const t of tickets) {
    if (!t.result_tier || !t.closed_at) continue;
    const startedMs = ms(t.claimed_at || t.opened_at);
    const took = ms(t.closed_at) - startedMs;
    if (took < 0 || took >= TH.fastTestMin * MIN) continue;
    add({
      id: `fast:${t.channel_id}`, cat: 'test', severity: took < TH.fastTestHighMin * MIN ? 'high' : 'med', at: t.closed_at,
      title: `Teszt ${dur(took)} alatt lezárva`,
      actor: who(t.claimed_by || t.closed_by), subject: pname(t.player_id, t.mc_name || t.player_name),
      text: `${who(t.claimed_by || t.closed_by)} ${dur(took)} alatt zárta le ${pname(t.player_id, t.mc_name || t.player_name)} tesztjét (${t.type === 'high' ? 'magas' : 'várólista'} teszt${t.gamemode ? `, ${t.gamemode}` : ''}), eredmény: ${t.result_tier}.`,
      facts: [['Játékmód', t.gamemode || '–'], ['Eredmény', t.result_tier], ['Időtartam', `${dur(took)} (${t.claimed_at ? 'átvételtől' : 'nyitástól'} számolva)`], ['Átvette', who(t.claimed_by)], ['Lezárta', who(t.closed_by)]],
      href: '/admin/ticketek',
    });
  }

  // --- 2) Ugyanaz a staff újra és újra ugyanazt a játékost teszteli ---
  const pair = new Map();
  for (const t of tickets) {
    if (!t.claimed_by || !t.player_id || !t.result_tier) continue;
    const k = `${t.claimed_by}|${t.player_id}`;
    (pair.get(k) || pair.set(k, []).get(k)).push(t);
  }
  for (const [k, rows] of pair) {
    if (rows.length < TH.repeatPair.n) continue;
    const [tester, player] = k.split('|');
    const latest = rows.reduce((a, b) => (ms(a.closed_at) > ms(b.closed_at) ? a : b));
    add({
      id: `pair:${k}:${d}`, cat: 'staff', severity: 'med', at: latest.closed_at,
      title: 'Ugyanaz a staff ugyanazt a játékost tesztelte többször',
      actor: who(tester), subject: pname(player, latest.mc_name),
      text: `${who(tester)} ${rows.length}× tesztelte ${pname(player, latest.mc_name)} játékost az elmúlt ${d} napban. Lehetséges kedvezményezés.`,
      facts: [['Tesztek száma', String(rows.length)], ['Eredmények', rows.map((r) => `${r.gamemode || '?'}: ${r.result_tier}`).join(', ')]],
      href: '/admin/ticketek',
    });
  }

  // --- 3) Tier módosítások: tömeges kiírás, saját tier, ugyanaz a játékos sokszor ---
  const manual = hist.filter((h) => h.source === 'kiiras' && h.tester_id && h.tester_id !== 'strike');
  const byActor = new Map();
  for (const h of manual) (byActor.get(h.tester_id) || byActor.set(h.tester_id, []).get(h.tester_id)).push(h.created_at);
  for (const [actor, times] of byActor) {
    const b = burst(times, TH.tierBurst.n, TH.tierBurst.windowMs);
    if (!b) continue;
    add({
      id: `tierburst:${actor}:${Math.floor(b.start / (10 * MIN))}`, cat: 'tier', severity: b.count >= TH.tierBurst.n * 2 ? 'high' : 'med', at: b.at,
      title: 'Sok gyors tier változtatás', actor: who(actor), subject: '',
      text: `${who(actor)} ${b.count} tier módosítást írt ki ${Math.round(TH.tierBurst.windowMs / MIN)} percen belül.`,
      facts: [['Módosítások', String(b.count)], ['Ablak', `${Math.round(TH.tierBurst.windowMs / MIN)} perc`]],
      href: '/admin/logok',
    });
  }
  for (const h of hist) {
    if (h.source === 'rollback' || !h.tester_id || h.tester_id === 'strike') continue;
    if (String(h.tester_id) !== String(h.discord_id)) continue;
    add({
      id: `self:${h.id}`, cat: 'staff', severity: 'high', at: h.created_at,
      title: 'Staff a saját tierjét módosította', actor: who(h.tester_id), subject: who(h.tester_id),
      text: `${who(h.tester_id)} saját magának ${h.source === 'test' ? 'rögzített tesztet' : 'írt ki'}: ${h.gamemode} ${h.tier}.`,
      facts: [['Játékmód', h.gamemode], ['Tier', h.tier]], href: '/admin/logok',
    });
  }
  const flips = new Map();
  for (const h of hist) {
    if (h.source === 'rollback' || h.tester_id === 'strike') continue;
    const k = `${h.discord_id}|${h.gamemode}`;
    (flips.get(k) || flips.set(k, []).get(k)).push(h);
  }
  for (const [k, rows] of flips) {
    const b = burst(rows.map((r) => r.created_at), TH.flip.n, TH.flip.windowMs);
    if (!b) continue;
    const [did, gm] = k.split('|');
    const inWin = rows.filter((r) => ms(r.created_at) >= b.start && ms(r.created_at) <= b.at).sort((a, c) => ms(a.created_at) - ms(c.created_at));
    const actors = [...new Set(inWin.map((r) => who(r.tester_id)))];
    add({
      id: `flip:${k}:${Math.floor(b.start / DAY)}`, cat: 'tier', severity: 'med', at: b.at,
      title: 'Ugyanaz a játékos tierje többször változott', actor: actors.join(', '), subject: pname(did),
      text: `${pname(did)} ${gm} tierje ${b.count}× változott 24 órán belül: ${inWin.map((r) => r.tier).join(' → ')}.`,
      facts: [['Játékmód', gm], ['Változások', inWin.map((r) => `${r.tier} (${who(r.tester_id)})`).join(' → ')]], href: '/admin/logok',
    });
  }

  // --- 4) Kitiltások: ban kerülés, tömeges ban, gyorsan feloldott ban ---
  const activeBans = bans.filter((b) => b.active && (!b.expires_at || ms(b.expires_at) > Date.now()));
  for (const b of activeBans) {
    const banMs = ms(b.created_at);
    const acts = hist.filter((h) => h.discord_id === b.discord_id && h.source !== 'rollback' && ms(h.created_at) > banMs);
    const tks = tickets.filter((t) => t.player_id === b.discord_id && ms(t.closed_at) > banMs);
    if (!acts.length && !tks.length) continue;
    const last = Math.max(...acts.map((h) => ms(h.created_at)), ...tks.map((t) => ms(t.closed_at)));
    add({
      id: `evade:${b.id}:${acts.length}:${tks.length}`, cat: 'ban', severity: 'high', at: last,
      title: 'Kitiltott játékos aktivitása (lehetséges ban kerülés)', actor: '', subject: pname(b.discord_id, b.mc_name),
      text: `${pname(b.discord_id, b.mc_name)} aktív kitiltás alatt áll, mégis van új eredménye (${acts.length}) vagy lezárt tesztje (${tks.length}).`,
      facts: [['Kitiltotta', who(b.banned_by)], ['Kitiltva', iso(b.created_at)], ['Új eredmények', acts.map((h) => `${h.gamemode} ${h.tier}`).join(', ') || '–'], ['Lezárt tesztek', String(tks.length)]],
      href: '/admin/bannok',
    });
  }
  const banBy = new Map();
  for (const b of bans) (banBy.get(b.banned_by) || banBy.set(b.banned_by, []).get(b.banned_by)).push(b.created_at);
  for (const [actor, times] of banBy) {
    const b = burst(times.filter((t) => ms(t) >= sinceMs), TH.banBurst.n, TH.banBurst.windowMs);
    if (!b) continue;
    add({
      id: `banburst:${actor}:${Math.floor(b.start / (30 * MIN))}`, cat: 'ban', severity: 'high', at: b.at,
      title: 'Sok kitiltás rövid idő alatt', actor: who(actor), subject: '',
      text: `${who(actor)} ${b.count} kitiltást adott ${Math.round(TH.banBurst.windowMs / MIN)} percen belül.`,
      facts: [['Kitiltások', String(b.count)]], href: '/admin/bannok',
    });
  }
  for (const b of bans) {
    if (!b.lifted_at || ms(b.lifted_at) < sinceMs) continue;
    const took = ms(b.lifted_at) - ms(b.created_at);
    if (took > TH.banQuickLiftMs) continue;
    add({
      id: `quicklift:${b.id}`, cat: 'ban', severity: 'med', at: b.lifted_at,
      title: 'Gyorsan feloldott kitiltás', actor: who(b.lifted_by), subject: pname(b.discord_id, b.mc_name),
      text: `${pname(b.discord_id, b.mc_name)} kitiltását ${dur(took)} után feloldották (${who(b.lifted_by)}). Kitiltotta: ${who(b.banned_by)}.`,
      facts: [['Kitiltotta', who(b.banned_by)], ['Feloldotta', who(b.lifted_by)], ['Eltelt idő', dur(took)], ['Indok', String(b.reason || '–').slice(0, 200)]], href: '/admin/bannok',
    });
  }
  const rebans = new Map();
  for (const b of bans) if (ms(b.created_at) >= sinceMs) (rebans.get(b.discord_id) || rebans.set(b.discord_id, []).get(b.discord_id)).push(b);
  for (const [did, rows] of rebans) {
    if (rows.length < 2) continue;
    add({
      id: `reban:${did}:${rows.length}`, cat: 'ban', severity: 'low', at: rows[0].created_at,
      title: 'Többször kitiltott játékos', actor: '', subject: pname(did, rows[0].mc_name),
      text: `${pname(did, rows[0].mc_name)} ${rows.length}× kapott kitiltást az elmúlt ${d} napban.`,
      facts: [['Kitiltók', [...new Set(rows.map((r) => who(r.banned_by)))].join(', ')]], href: '/admin/bannok',
    });
  }

  // --- 5) Staff visszaélés: tömeges módosítás / törlés ---
  const edits = new Map();
  const dels = new Map();
  for (const x of audit) {
    const m = x.action === 'ban_edit' ? edits : dels;
    (m.get(x.actor) || m.set(x.actor, []).get(x.actor)).push(x.created_at);
  }
  for (const x of trash) if (x.deleted_by) (dels.get(x.deleted_by) || dels.set(x.deleted_by, []).get(x.deleted_by)).push(x.deleted_at);
  for (const [actor, times] of edits) {
    const b = burst(times, TH.editBurst.n, TH.editBurst.windowMs);
    if (b) add({ id: `banedit:${actor}:${Math.floor(b.start / (10 * MIN))}`, cat: 'staff', severity: 'med', at: b.at, title: 'Tömeges kitiltás módosítás', actor, subject: '', text: `${actor} ${b.count} kitiltást módosított ${Math.round(TH.editBurst.windowMs / MIN)} percen belül.`, facts: [['Módosítások', String(b.count)]], href: '/admin/logok' });
  }
  for (const [actor, times] of dels) {
    const b = burst(times, TH.deleteBurst.n, TH.deleteBurst.windowMs);
    if (b) add({ id: `del:${actor}:${Math.floor(b.start / (10 * MIN))}`, cat: 'staff', severity: 'high', at: b.at, title: 'Tömeges törlés', actor, subject: '', text: `${actor} ${b.count} elemet törölt (log, defense, fiók, ticket) ${Math.round(TH.deleteBurst.windowMs / MIN)} percen belül.`, facts: [['Törlések', String(b.count)]], href: '/admin/logok' });
  }

  // --- 6) Belépési riasztások (korábban a Discord gyanús-aktivitás csatornába mentek) ---
  const detailFacts = (det) => (det && typeof det === 'object' ? Object.entries(det).filter(([, v]) => v != null && v !== '').map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : String(v)]) : []);
  for (const a of alertRows) {
    const [label, sev] = ALERT_LABEL[a.kind] || [a.kind, 'low'];
    const parts = String(a.key || '').split('|');
    const text = a.kind === 'brute_ip' ? `IP-cím: ${a.key}`
      : a.kind === 'shared_account' ? `Fiók: ${parts[0]} · ${parts[1] || '?'} különböző IP (24 óra)`
      : a.kind === 'alt_accounts' ? `IP-cím: ${parts[0]} · fiókok: ${(parts[1] || '').split(',').join(', ')}`
      : `Fiók: ${parts[0]} · IP-cím: ${parts[1] || '?'}`;
    add({ id: `alert:${a.id}`, cat: 'login', severity: sev, at: a.at, title: label, actor: a.kind === 'brute_ip' ? '' : parts[0], subject: '', text, facts: detailFacts(a.detail), href: '/admin/fiokok' });
  }

  const items = out.map((f) => {
    const r = reviewMap.get(f.id);
    return { ...f, review: r ? { status: r.status, note: r.note || '', by: r.reviewed_by, at: r.reviewed_at } : null };
  }).sort((a, b) => SEV[b.severity] - SEV[a.severity] || (a.at < b.at ? 1 : -1));

  const open = items.filter((x) => !x.review);
  const counts = Object.fromEntries(Object.keys(CATS).map((c) => [c, open.filter((x) => x.cat === c).length]));
  return { items, days: d, counts, openCount: open.length, highCount: open.filter((x) => x.severity === 'high').length, reviewsMissing, capped: hist.length >= 6000, th: TH };
}

export async function setReview(db, id, { status, note, by }) {
  if (status === 'new') {
    const { error } = await db.from('suspicious_reviews').delete().eq('id', id);
    return error;
  }
  const { error } = await db.from('suspicious_reviews').upsert({ id, status, note: note || null, reviewed_by: by, reviewed_at: new Date().toISOString() }, { onConflict: 'id' });
  return error;
}
export { isMissing };
