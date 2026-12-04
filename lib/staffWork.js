import { adminDb } from './admin';
import { remember } from './cache';
import { allRoles, normRoles, roleName } from './roles';
import { GAMEMODES } from './tiers';
import { addDays, dayKey, dayStart } from './time';

const DAY = 86400000;
const SPARK_DAYS = 14;

async function fetchAll(build) {
  const out = [];
  for (let page = 0; ; page++) {
    const r = await build().range(page * 1000, page * 1000 + 999);
    if (r.error) throw r.error;
    out.push(...r.data);
    if (r.data.length < 1000) break;
  }
  return out;
}

// Nagy táblákhoz: az első oldal számolja a sorokat, a többit párhuzamosan kéri le.
// A build(count) a lekérdezést a megadott count opcióval építi fel.
async function fetchAllFast(build) {
  const first = await build({ count: 'exact' }).range(0, 999);
  if (first.error) throw first.error;
  const out = [...first.data];
  const pages = Math.ceil((first.count || 0) / 1000);
  for (let p = 1; p < pages; p += 6) {
    const chunk = await Promise.all(Array.from({ length: Math.min(6, pages - p) }, (_, i) => build().range((p + i) * 1000, (p + i) * 1000 + 999)));
    for (const r of chunk) { if (r.error) throw r.error; out.push(...r.data); }
  }
  return out;
}

export const getStaffWork = () => remember('staffWork', 30 * 1000, load);

async function load() {
  const db = adminDb();
  const now = Date.now();
  const week = now - 7 * DAY;

  const [tests, kiiras, reviews, modeRows, staffRows, adm, pl, opensRows] = await Promise.all([
    fetchAllFast((o) => db.from('result_history').select('tester_id,gamemode,created_at', o).eq('source', 'test').order('id')),
    fetchAllFast((o) => db.from('result_history').select('tester_id,created_at', o).eq('source', 'kiiras').order('id')),
    fetchAll(() => db.from('applications').select('reviewed_by,reviewed_at').in('status', ['accepted', 'rejected']).not('reviewed_by', 'is', null).not('reviewed_at', 'is', null).order('id')).catch(() => []),
    fetchAll(() => db.from('mode_testers').select('discord_id,gamemode').order('discord_id')).catch(() => []),
    fetchAll(() => db.from('staff').select('discord_id,name,mc_uuid,is_regulator,is_tester').order('discord_id')).catch(() => []),
    db.from('admins').select('username,display_name,role,extra_roles,discord_id').then((r) => (r.error ? db.from('admins').select('username,role,discord_id') : r)),
    db.from('players').select('discord_id,mc_uuid,mc_name').not('discord_id', 'is', null).limit(5000),
    fetchAll(() => db.from('queue_opens').select('discord_id,gamemode,opened_at').order('id')).catch(() => []), // sql/queue_opens.sql; nélküle 0
  ]);
  const admins = adm.error ? [] : adm.data || [];

  // Személyek adatai Discord ID alapján
  const people = new Map();
  const person = (id) => {
    if (!people.has(id)) people.set(id, { id, name: null, uuid: null, mcName: null });
    return people.get(id);
  };
  for (const p of pl.data || []) { const x = person(p.discord_id); x.uuid ||= p.mc_uuid; x.mcName ||= p.mc_name; }
  for (const s of staffRows) { const x = person(s.discord_id); x.name ||= s.name; x.uuid ||= s.mc_uuid; }
  for (const a of admins) if (a.discord_id) person(a.discord_id).name = a.display_name || a.username;
  const nameOf = (id) => { const x = people.get(id); return x?.name || x?.mcName || `Discord ${id}`; };

  // Teszterek és játékmódok
  const labelByKey = new Map(GAMEMODES.map((g) => [g.label.toLowerCase(), g.label]));
  const modesOf = new Map();
  for (const r of modeRows) {
    const label = labelByKey.get(String(r.gamemode).toLowerCase());
    if (!label) continue;
    if (!modesOf.has(r.discord_id)) modesOf.set(r.discord_id, new Set());
    modesOf.get(r.discord_id).add(label);
  }
  const modes = GAMEMODES.map((g) => ({ slug: g.slug, label: g.label, testers: [...modesOf.values()].filter((s) => s.has(g.label)).length })).filter((g) => g.testers > 0);

  const per = new Map(); // discord_id -> { total, week, by: { label: { total, week } } }
  let totalAll = 0, totalWeek = 0;
  for (const t of tests) {
    totalAll++;
    const inWeek = new Date(t.created_at).getTime() >= week;
    if (inWeek) totalWeek++;
    if (!t.tester_id) continue;
    if (!per.has(t.tester_id)) per.set(t.tester_id, { total: 0, week: 0, by: {} });
    const p = per.get(t.tester_id);
    const label = labelByKey.get(String(t.gamemode).toLowerCase()) || t.gamemode;
    const b = (p.by[label] ||= { total: 0, week: 0 });
    p.total++; b.total++;
    if (inWeek) { p.week++; b.week++; }
  }
  // Queue nyitások (a bot a queue_opens táblába naplózza): személyenként összes, 7 nap, játékmódonként
  const opens = new Map();
  let opensAll = 0, opensWeek = 0;
  for (const o of opensRows) {
    const inWeek = new Date(o.opened_at).getTime() >= week;
    opensAll++; if (inWeek) opensWeek++;
    if (!opens.has(o.discord_id)) opens.set(o.discord_id, { total: 0, week: 0, by: {} });
    const p = opens.get(o.discord_id);
    const label = labelByKey.get(String(o.gamemode).toLowerCase()) || o.gamemode;
    const b = (p.by[label] ||= { total: 0, week: 0 });
    p.total++; b.total++;
    if (inWeek) { p.week++; b.week++; }
  }
  const noOpen = { total: 0, week: 0, by: {} };
  const top = [...modesOf.keys()].map((id) => {
    const p = per.get(id) || { total: 0, week: 0, by: {} };
    const o = opens.get(id) || noOpen;
    return { id, name: nameOf(id), modes: [...(modesOf.get(id) || [])], total: p.total, week: p.week, by: p.by, opens: o.total, opensWeek: o.week, opensBy: o.by };
  }).sort((a, b) => b.week - a.week || b.total - a.total || a.name.localeCompare(b.name));

  // Staff munka: aktivitás (teszt, kiírás, elbírált jelentkezés)
  const days = Array.from({ length: SPARK_DAYS }, (_, i) => dayKey(addDays(dayStart(new Date(now)), i - (SPARK_DAYS - 1))));
  const dayIdx = new Map(days.map((k, i) => [k, i]));
  const tracker = () => {
    const m = new Map();
    return { m, hit(id, iso) {
      if (!id || !iso) return;
      if (!m.has(id)) m.set(id, { spark: days.map(() => 0), week: 0, total: 0, last: null });
      const a = m.get(id);
      const t = new Date(iso).getTime();
      a.total++;
      if (!a.last || t > a.last) a.last = t;
      if (t >= week) a.week++;
      const i = dayIdx.get(dayKey(new Date(t)));
      if (i !== undefined) a.spark[i]++;
    } };
  };
  const testAct = tracker(), kiirasAct = tracker(), reviewAct = tracker();
  for (const t of tests) testAct.hit(t.tester_id, t.created_at);
  for (const k of kiiras) kiirasAct.hit(k.tester_id, k.created_at);

  const rows = new Map();
  const norm = (v) => String(v || '').trim().toLowerCase();
  const byName = new Map();
  for (const a of admins) {
    const roles = allRoles(a.role, a.extra_roles);
    const id = a.discord_id || 'u:' + a.username;
    const row = { id, did: a.discord_id || null, name: a.display_name || a.username, roles };
    rows.set(id, row);
    byName.set(norm(a.username), row); if (a.display_name) byName.set(norm(a.display_name), row);
  }
  for (const s of staffRows) {
    if (rows.has(s.discord_id) || !(s.is_tester || s.is_regulator)) continue;
    rows.set(s.discord_id, { id: s.discord_id, did: s.discord_id, name: s.name, roles: normRoles([s.is_tester && 'tester', s.is_regulator && 'regulator'].filter(Boolean)) });
  }
  for (const a of reviews) { const r = byName.get(norm(a.reviewed_by)); if (r) reviewAct.hit(r.id, a.reviewed_at); }

  const blank = { spark: days.map(() => 0), week: 0, total: 0, last: null };
  const section = (tr, keyOf, pick) => {
    const list = [...rows.values()].filter(pick).map((r) => {
      const x = r.did ? people.get(r.did) : null;
      const a = tr.m.get(keyOf(r)) || blank;
      const recent = a.spark.reduce((n, v) => n + v, 0);
      const status = !keyOf(r) ? 'nodiscord' : a.week > 0 ? 'active' : recent > 0 ? 'quiet' : 'idle';
      return {
        id: r.id, name: r.name, uuid: x?.uuid || null, mcName: x?.mcName || null,
        roles: r.roles.map((k) => ({ key: k, label: roleName(k) })),
        week: a.week, total: a.total, spark: a.spark, last: a.last ? new Date(a.last).toISOString() : null, status,
      };
    }).sort((a, b) => b.week - a.week || b.total - a.total || a.name.localeCompare(b.name));
    return { stats: { people: list.length, week: list.reduce((n, p) => n + p.week, 0), total: list.reduce((n, p) => n + p.total, 0) }, rows: list };
  };
  const didOf = (r) => r.did;
  const staff = section(testAct, didOf, (r) => r.roles.includes('tester')).rows.map((r) => { const o = opens.get(r.id) || noOpen; return { ...r, opens: o.total, opensWeek: o.week }; });
  const regulators = section(kiirasAct, didOf, (r) => r.roles.includes('regulator'));
  const adminWork = section(reviewAct, (r) => r.id, (r) => r.roles.some((k) => ['admin', 'coowner', 'manager'].includes(k)));

  return {
    stats: { testers: modesOf.size, modes: modes.length, week: totalWeek, total: totalAll, opensWeek, opensAll },
    modes, top, staff, regulators, admins: adminWork, sparkDays: days,
  };
}
