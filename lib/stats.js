import { adminDb, atLeast } from './admin';
import { isManager } from './permissions';
import { GAMEMODES, isHighTier } from './tiers';
import { PROMOTE_NEEDED, POINTS_START, buildWeeks, ruleInfo, standing, ticketHandledWell } from './points';
import { loadPointSettings } from './settings';
import { addDays, dayKey, dayStart, fmtDay, fullDay, weekStart } from './time';

export const PERIODS = [['all', 'Mind'], ['week', '1 hét'], ['month', '30 nap'], ['quarter', '90 nap']];
export const BOARD_DEFAULT = 'week';

async function fetchAll(build) {
  const out = [];
  for (let page = 0; ; page += 3) {
    const batch = await Promise.all([0, 1, 2].map((i) => build().range((page + i) * 1000, (page + i) * 1000 + 999)));
    for (const r of batch) { if (r.error) throw r.error; out.push(...r.data); }
    if (batch[2].data.length < 1000) break;
  }
  return out;
}

const RAW_TTL = 60 * 1000;        // ennyi ideig friss
const RAW_STALE = 10 * 60 * 1000; // ennyi ideig adható azonnal régi adat (közben háttérben frissül)
const rawCache = new Map();
function fetchRaw(db, all) {
  const since = all ? null : addDays(new Date(), -89).toISOString();
  return Promise.all([
    fetchAll(() => {
      const q = db.from('result_history').select('id,tester_id,discord_id,gamemode,tier,source,created_at');
      return (since ? q.gte('created_at', since) : q).order('id');
    }),
    fetchAll(() => {
      const q = db.from('tickets').select('channel_id,type,claimed_by,claimed_at,closed_by,closed_at').in('type', ['high', 'help', 'partner']);
      return (since ? q.or(`claimed_at.gte.${since},closed_at.gte.${since}`) : q).order('channel_id');
    }),
    fetchAll(() => db.from('staff').select('discord_id,name,mc_uuid,is_regulator,is_tester').order('discord_id')),
  ]);
}
// stale-while-revalidate: a lejárt (de 10 percnél nem régebbi) adatot azonnal visszaadjuk, a frissítés a háttérben fut,
// így az irányítópult nem várja végig a több ezer soros lekérdezést minden egyes percben.
function loadRaw(db, all) {
  const key = all ? 'all' : 'recent';
  const hit = rawCache.get(key);
  const age = hit ? Date.now() - hit.at : Infinity;
  if (hit && age < RAW_TTL) return hit.promise;
  if (hit && age < RAW_STALE) {
    if (!hit.refreshing) {
      hit.refreshing = true;
      const p = fetchRaw(db, all);
      p.then(() => rawCache.set(key, { at: Date.now(), promise: p }), () => { hit.refreshing = false; });
    }
    return hit.promise;
  }
  const promise = fetchRaw(db, all);
  rawCache.set(key, { at: Date.now(), promise });
  promise.catch(() => { if (rawCache.get(key)?.promise === promise) rawCache.delete(key); });
  return promise;
}

const needAll = (period) => period === 'all' || Date.now() - new Date(POINTS_START + 'T00:00:00Z').getTime() > 85 * 86400000;

export const clearStatsCache = () => { rawCache.clear(); };

export const REVIEW_BOARD_ROLE = 'admin';

async function getReviewBoard(db, session, from) {
  let adm = await db.from('admins').select('username,role,discord_id,display_name');
  if (adm.error) adm = await db.from('admins').select('username,role,discord_id');
  if (adm.error) throw adm.error;
  const allAdmins = adm.data || [];
  const admins = allAdmins.filter((a) => a.role === 'manager' || a.role === 'coowner' || a.role === 'admin');
  const apps = await fetchAll(() => db.from('applications').select('id,status,reviewed_by,reviewed_at').in('status', ['accepted', 'rejected']).not('reviewed_by', 'is', null).not('reviewed_at', 'is', null).order('id'));

  const dids = admins.map((a) => a.discord_id).filter(Boolean);
  const uuidOf = new Map();
  if (dids.length) {
    const [st, pl] = await Promise.all([
      db.from('staff').select('discord_id,mc_uuid').in('discord_id', dids),
      db.from('players').select('discord_id,mc_uuid').in('discord_id', dids),
    ]);
    for (const r of pl.data || []) if (r.mc_uuid) uuidOf.set(r.discord_id, r.mc_uuid);
    for (const r of st.data || []) if (r.mc_uuid) uuidOf.set(r.discord_id, r.mc_uuid);
  }

  const norm = (v) => String(v || '').trim().toLowerCase();
  const byName = new Map();
  const rows = admins.map((a) => {
    const row = { id: 'a:' + a.username, name: a.display_name || a.username, uuid: a.discord_id ? uuidOf.get(a.discord_id) || null : null, role: a.role, reviewed: 0, accepted: 0, rejected: 0, last: null, active: false, me: a.username === session.username };
    byName.set(norm(a.username), row); byName.set(norm(a.display_name), row);
    return row;
  });
  for (const a of apps) {
    const row = byName.get(norm(a.reviewed_by));
    if (!row) continue;
    const at = new Date(a.reviewed_at);
    if (!row.last || at > new Date(row.last)) row.last = at.toISOString();
    if (from && at < from) continue;
    row.reviewed++; row[a.status]++;
  }
  for (const r of rows) r.active = r.reviewed > 0;
  rows.sort((a, b) => b.reviewed - a.reviewed || b.accepted - a.accepted || a.name.localeCompare(b.name));
  const i = rows.findIndex((r) => r.me);
  const info = i < 0 ? null : {
    rank: i + 1, total: rows.length, value: rows[i].reviewed,
    before: i > 0 ? { name: rows[i - 1].name, diff: rows[i - 1].reviewed - rows[i].reviewed } : null,
    after: i < rows.length - 1 ? { name: rows[i + 1].name, diff: rows[i].reviewed - rows[i + 1].reviewed } : null,
  };
  return { rows, info, activeCount: rows.filter((r) => r.active).length };
}

let admCache = null;
async function loadAdminAccounts(db) {
  if (admCache && Date.now() - admCache.at < RAW_TTL) return admCache.value;
  let q = await db.from('admins').select('username,discord_id,display_name,role');
  if (q.error) q = await db.from('admins').select('username,discord_id,role');
  if (q.error) q = await db.from('admins').select('username,discord_id');
  const list = (q.data || []).filter((a) => a.discord_id);
  const uuidOf = new Map();
  if (list.length) {
    const pl = await db.from('players').select('discord_id,mc_uuid').in('discord_id', list.map((a) => a.discord_id));
    for (const r of pl.data || []) if (r.mc_uuid) uuidOf.set(r.discord_id, r.mc_uuid);
  }
  const value = list.map((a) => ({ discord_id: a.discord_id, name: a.display_name || a.username, role: a.role || null, mc_uuid: uuidOf.get(a.discord_id) || null }));
  admCache = { at: Date.now(), value };
  return value;
}

const blank = () => ({ test: 0, kiiras: 0, magas: 0, magasTicket: 0, ticket: 0, closed: 0 });

export function warmDashboard(period) {
  const p = loadRaw(adminDb(), needAll(period));
  p.catch(() => {});
}

export async function getDashboard(session, period) {
  if (!atLeast(session, 'admin')) period = BOARD_DEFAULT; // admin alatt max. 1 hét, bármit kér a kliens
  const now = new Date();
  const todayStart = dayStart(now), wkStart = weekStart(now);
  const startOf = (p) => (p === 'month' ? addDays(now, -29) : p === 'quarter' ? addDays(now, -89) : p === 'all' ? null : addDays(now, -6));
  const db = adminDb();
  const isTester = session.role === 'tester';
  const settingsP = loadPointSettings(db);
  const wantAll = needAll(period);
  let rawP = loadRaw(db, wantAll);
  const adminP = loadAdminAccounts(db);
  const canPick = atLeast(session, 'admin');
  const reviewFrom = canPick ? (period === 'all' ? null : startOf(period)) : startOf(BOARD_DEFAULT);
  const reviewP = !isTester && atLeast(session, REVIEW_BOARD_ROLE)
    ? getReviewBoard(db, session, reviewFrom).catch((e) => { console.error('review board:', e); return null; })
    : null;
  const pointsP = settingsP.then(() => {
    const since = buildWeeks(now).weeks[0].toISOString();
    return Promise.all([
      fetchAll(() => db.from('ticket_handling').select('type,claimed_by,claimed_at,closed_at,handler_msgs').gte('closed_at', since).order('channel_id'))
        .catch((e) => { console.error('ticket_handling (futott a sql/tester_role.sql?):', e?.message || e); return []; }),
      db.from('tester_warnings').select('discord_id,created_at').eq('kind', 'warn').gte('created_at', since),
      db.from('promote_log').select('discord_id,delta'),
    ]);
  });
  for (const pr of [rawP, adminP, pointsP]) pr.catch(() => {});
  await settingsP;
  if (needAll(period) !== wantAll) rawP = loadRaw(db, !wantAll);
  const [[hist, tix, staffRaw], adminAcc] = await Promise.all([rawP, adminP]);
  const staff = [...staffRaw];
  const adminIds = new Set(adminAcc.filter((x) => x.role !== 'tester' && x.role !== 'moderator').map((x) => x.discord_id));
  const haveStaff = new Set(staffRaw.map((x) => x.discord_id));
  for (const x of adminAcc) if (!haveStaff.has(x.discord_id)) staff.push({ discord_id: x.discord_id, name: x.name, mc_uuid: x.mc_uuid, is_regulator: false, is_tester: x.role === 'tester' });

  const ev = [];
  for (const h of hist) if (h.source !== 'rollback') ev.push({ id: h.id, did: h.discord_id, who: h.tester_id, at: new Date(h.created_at), kind: h.source === 'test' ? 'test' : 'kiiras', gm: h.gamemode, tier: h.tier, high: isHighTier(h.tier) });
  for (const t of tix) {
    if (t.claimed_by && t.claimed_at) ev.push({ who: t.claimed_by, at: new Date(t.claimed_at), kind: t.type === 'high' ? 'magasTicket' : 'ticket' });
    if (t.closed_by && t.closed_at) ev.push({ who: t.closed_by, at: new Date(t.closed_at), kind: 'closed' });
  }

  const firstAt = ev.reduce((m, e) => (!m || e.at < m ? e.at : m), null);
  const rangeStart = startOf(period) || (firstAt ? dayStart(firstAt) : dayStart(now));
  const canPickBoard = atLeast(session, 'admin');
  const boardPeriod = canPickBoard ? period : BOARD_DEFAULT;
  const boardStart = canPickBoard ? rangeStart : startOf(BOARD_DEFAULT);

  const me = session.discordId;
  const mine = (e) => (me ? e.who === me : true);
  const count = (from, kind, scope = mine, extra = () => true) => ev.filter((e) => e.kind === kind && e.at >= from && scope(e) && extra(e)).length;

  const staffName = new Map(staff.map((s) => [s.discord_id, s.name]));
  const tally = new Map(staff.map((s) => [s.discord_id, blank()]));
  const last = new Map();
  const { weeks, counts: pointsOn } = buildWeeks(now);
  const evBy = new Map();
  for (const e of ev) {
    if (!tally.has(e.who)) continue;
    if (!last.has(e.who) || e.at > last.get(e.who)) last.set(e.who, e.at);
    if ((e.kind === 'test' || e.kind === 'kiiras') && e.at >= weeks[0]) { if (!evBy.has(e.who)) evBy.set(e.who, []); evBy.get(e.who).push(e); }
  }
  const [handled, warnRes, adjRes] = await pointsP;
  for (const t of handled) {
    if (!tally.has(t.claimed_by) || !ticketHandledWell(t)) continue;
    if (!evBy.has(t.claimed_by)) evBy.set(t.claimed_by, []);
    evBy.get(t.claimed_by).push({ kind: 'ticketOk', at: new Date(t.closed_at), who: t.claimed_by, partner: t.type === 'partner' });
  }
  const warnBy = new Map(), adjBy = new Map();
  for (const w of warnRes.error ? [] : warnRes.data || []) warnBy.set(w.discord_id, [...(warnBy.get(w.discord_id) || []), w]);
  for (const a of adjRes.error ? [] : adjRes.data || []) adjBy.set(a.discord_id, (adjBy.get(a.discord_id) || 0) + a.delta);
  const isReg = (s) => s.is_regulator || adminIds.has(s.discord_id);
  const pointsBoard = (rank) => {
    const rows = staff.filter((s) => (rank === 'regulator' ? isReg(s) : s.is_tester))
    .map((s) => {
      // Aki regulátor és teszter is, a magasabb rang szerint számít mindkét listán (regulátori szabályok, 40 pont a cél), így nincs külön teszteres promote pontja.
      const st = standing({ rank: isReg(s) ? 'regulator' : rank, events: evBy.get(s.discord_id) || [], warns: warnBy.get(s.discord_id) || [], adjust: adjBy.get(s.discord_id) || 0, weeks, counts: pointsOn });
      const l = last.get(s.discord_id);
      return { id: s.discord_id, name: s.name, uuid: s.mc_uuid, last: l ? l.toISOString() : null, active: Boolean(l && l >= wkStart), me: s.discord_id === me, ...st };
    }).sort((a, b) => b.pts - a.pts || b.promote - a.promote || b.test + b.kiiras - (a.test + a.kiiras) || a.name.localeCompare(b.name));
    return rows;
  };
  const boards = { tester: pointsBoard('tester'), ...(isTester ? {} : { regulator: pointsBoard('regulator') }) };
  const myStanding = me ? [boards.regulator, boards.tester].flat().find((r) => r?.me) || null : null;  // aki regulátor és teszter is, annak a regulátori állása számít
  // Promote pontot csak a manager láthat: másnak a szerver sem küldi el.
  const showPromote = isManager(session);
  const strip = (r) => { if (!r || showPromote) return r; const { promote, tgf, earned, adjust, ...rest } = r; return rest; };
  if (!showPromote) for (const k of Object.keys(boards)) boards[k] = boards[k].map(strip);
  const pointsInfo = {
    showPromote,
    needed: showPromote ? PROMOTE_NEEDED : null,
    startsAt: pointsOn ? null : POINTS_START,
    resetsAt: addDays(wkStart, 7).toISOString(),
    me: strip(myStanding),
    boards,
    rules: (isTester ? [ruleInfo('tester')] : atLeast(session, 'admin') ? [ruleInfo('regulator'), ruleInfo('tester')] : [ruleInfo(myStanding?.rank || 'regulator')]).map((r) => (showPromote ? r : { ...r, needed: null })),
  };

  const weekly = period !== 'week';
  const keyOf = (d) => dayKey(weekly ? weekStart(d) : d);
  const buckets = [];
  for (let d = weekly ? weekStart(rangeStart) : rangeStart; d <= now; d = addDays(d, weekly ? 7 : 1)) buckets.push(d);
  const days = buckets.map(keyOf);
  const idx = new Map(days.map((k, i) => [k, i]));
  const zero = () => days.map(() => 0);
  const series = { test: zero(), kiiras: zero(), magas: zero(), claimed: zero(), closed: zero() };
  for (const e of ev) {
    if (!mine(e) || e.at < rangeStart) continue;
    const i = idx.get(keyOf(e.at));
    if (i === undefined) continue;
    if (e.kind === 'test' || e.kind === 'kiiras') { series[e.kind][i]++; if (e.high && e.kind === 'kiiras') series.magas[i]++; }
    else if (e.kind === 'closed') series.closed[i]++;
    else series.claimed[i]++;
  }
  const dates = weekly
    ? buckets.map((b) => `${fullDay(dayKey(b)).replace(/, [^,]+$/, '')} – ${fmtDay(dayKey(new Date(b.getTime() + 6 * 86400000 + 12 * 3600000)))}`)
    : days.map(fullDay);
  const sum = (a) => a.reduce((x, y) => x + y, 0);

  const gmFrom = isTester || !canPick ? wkStart : rangeStart;
  const gms = GAMEMODES.map((g) => {
    const inR = (e) => e.gm === g.label && e.at >= gmFrom;
    const c = (kind) => ev.filter((e) => e.kind === kind && inR(e) && mine(e)).length;
    return { slug: g.slug, label: g.label, myTest: c('test'), myKiiras: c('kiiras') };
  }).filter((g) => g.myTest || g.myKiiras);

  if (isTester) return { tester: true, points: pointsInfo, gms, hasDiscord: Boolean(me) };

  const reviewers = reviewP ? await reviewP : null;

  return {
    team: !me,
    bucket: weekly ? 'week' : 'day',
    boardLabel: PERIODS.find(([k]) => k === boardPeriod)[1],
    canPickBoard,
    allTime: period === 'all',
    labels: days.map(fmtDay),
    dates,
    series,
    totals: { test: sum(series.test), kiiras: sum(series.kiiras), magas: sum(series.magas), claimed: sum(series.claimed), closed: sum(series.closed) },
    avgTest: Math.round((sum(series.test) / days.length) * 10) / 10,
    tiles: {
      testToday: count(todayStart, 'test'), testWeek: count(wkStart, 'test'),
      kiirasToday: count(todayStart, 'kiiras'), kiirasWeek: count(wkStart, 'kiiras'),
      magasToday: count(todayStart, 'kiiras', mine, (e) => e.high), magasWeek: count(wkStart, 'kiiras', mine, (e) => e.high),
    },
    gms,
    reviewers,
    points: pointsInfo,
  };
}
