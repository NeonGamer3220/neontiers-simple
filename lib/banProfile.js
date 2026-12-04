// Moderációs előzmény és ban részletek (admin+): egy játékos (Discord ID) minden ban adata, kérelme, eseménye, strike-ja,
// fellebbezése és az automatikus ellenőrzés (másodfiók-gyanú) a meglévő táblákból. Csak szerveroldalon fut, a hívó ellenőrzi a rangot.
import { BAN_BUCKET, parseDiscordId } from './bans';
import { KIND_LABEL } from './banChanges';
import { remember } from './cache';
import { dc, discordConfigured, guildId } from './discord';
import { REASONS as STRIKE_REASONS, STATUSES as STRIKE_STATUSES } from './strikes.js';
import { TYPE_LABEL } from './tickets';

const MISSING = ['PGRST205', '42P01', '42703', 'PGRST204'];
const DAY = 86400000;
const lower = (s) => String(s || '').toLowerCase();

// Hiányzó tábla / oszlop esetén null (a hívó fallbackelhet), egyéb hibát naplóz.
async function soft(q) {
  const r = await q;
  if (r.error) { if (!MISSING.includes(String(r.error.code))) console.error('banProfile:', r.error.message); return null; }
  return r.data || [];
}
async function softTry(...makers) {
  for (const m of makers) { const d = await soft(m()); if (d) return d; }
  return [];
}

export const snowflakeMs = (id) => Number((BigInt(id) >> BigInt(22)) + BigInt(1420070400000));

// Discord ID vagy Minecraft név -> Discord ID (egyező nevet keresünk a linkelt fiókok, a bannok és a ticketek között).
export async function resolveWho(db, who) {
  const raw = String(who || '').trim().slice(0, 40);
  const id = parseDiscordId(raw);
  if (id) return id;
  const name = raw.replace(/[%_,()\\]/g, '');
  if (name.length < 2) return null;
  const p = await soft(db.from('players').select('discord_id').ilike('mc_name', name).limit(1));
  if (p?.[0]) return p[0].discord_id;
  const b = await soft(db.from('bans').select('discord_id').ilike('mc_name', name).order('created_at', { ascending: false }).limit(1));
  if (b?.[0]) return b[0].discord_id;
  const t = await soft(db.from('tickets').select('player_id').ilike('mc_name', name).limit(1));
  return t?.[0]?.player_id || null;
}

async function discordInfo(id) {
  const out = { id, createdMs: snowflakeMs(id), configured: discordConfigured(), inGuild: null, username: null, display: null, joinedAt: null, roles: [] };
  if (!out.configured) return out;
  try {
    const m = await dc('GET', `/guilds/${guildId()}/members/${id}`);
    if (m.status === 200 && m.data) {
      const u = m.data.user || {};
      Object.assign(out, { inGuild: true, username: u.username || null, display: m.data.nick || u.global_name || u.username || null, joinedAt: m.data.joined_at || null });
      const roles = await remember('banprofile:roles', 5 * 60 * 1000, async () => {
        const r = await dc('GET', `/guilds/${guildId()}/roles`);
        if (r.status !== 200 || !Array.isArray(r.data)) throw new Error('roles');
        return r.data.map((x) => ({ id: x.id, name: x.name, position: x.position }));
      }).catch(() => []);
      const has = new Set(m.data.roles || []);
      out.roles = roles.filter((r) => has.has(r.id) && r.name !== '@everyone').sort((a, b) => b.position - a.position).map((r) => r.name);
    } else if (m.status === 404) {
      out.inGuild = false;
      const u = await dc('GET', `/users/${id}`);
      if (u.status === 200 && u.data) { out.username = u.data.username || null; out.display = u.data.global_name || u.data.username || null; }
    }
  } catch (e) { console.error('banProfile discord:', e?.message || e); }
  return out;
}

const first = (list, key) => list.reduce((m, x) => (x[key] && (!m || x[key] < m) ? x[key] : m), null);

export async function loadProfile(db, id) {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const banCols = 'id,discord_id,mc_name,reason,duration_key,expires_at,active,banned_by,created_at,lifted_by,lifted_at,images,edited_by,edited_at';
  const baseCols = 'id,discord_id,mc_name,reason,expires_at,active,banned_by,created_at,lifted_by,lifted_at';
  const tkCols = 'channel_id,type,gamemode,mc_name,status,opened_at,closed_at,claimed_by,closed_by,result_tier';
  const [playerRows, bans, reqs, chgs, strikes, tickets, results, firstHist, staff, edits, discord] = await Promise.all([
    soft(db.from('players').select('discord_id,mc_name,mc_uuid,linked_at').eq('discord_id', id).limit(1)),
    softTry(() => db.from('bans').select(banCols).eq('discord_id', id).order('created_at', { ascending: false }).limit(200),
      () => db.from('bans').select(baseCols).eq('discord_id', id).order('created_at', { ascending: false }).limit(200)),
    softTry(() => db.from('ban_requests').select('id,mc_name,reason,expires_at,images,mod1,mod2,submitted_by,status,reviewed_by,reviewed_at,review_note,ban_id,created_at').eq('discord_id', id).order('id', { ascending: false }).limit(100)),
    softTry(() => db.from('ban_change_requests').select('id,kind,ban_id,payload,note,submitted_by,status,reviewed_by,reviewed_at,review_note,created_at').eq('discord_id', id).order('id', { ascending: false }).limit(100)),
    softTry(() => db.from('strikes').select('id,gamemode,reason,note,tier,status,created_by,created_at,expires_at,ended_at,ended_reason,ended_by').eq('discord_id', id).order('created_at', { ascending: false }).limit(100)),
    softTry(() => db.from('tickets').select(tkCols).eq('player_id', id).order('opened_at', { ascending: false }).limit(400),
      () => db.from('tickets').select('channel_id,type,gamemode,mc_name,status,opened_at,closed_at,result_tier').eq('player_id', id).order('opened_at', { ascending: false }).limit(400)),
    softTry(() => db.from('results').select('gamemode,tier').eq('discord_id', id)),
    softTry(() => db.from('result_history').select('created_at').eq('discord_id', id).order('created_at', { ascending: true }).limit(1)),
    softTry(() => db.from('staff').select('discord_id,name')),
    softTry(() => db.from('audit_log').select('created_at,actor,data').eq('action', 'ban_edit').contains('data', { discord_id: id }).order('created_at', { ascending: true }).limit(300)),
    discordInfo(id),
  ]);
  const player = playerRows?.[0] || null;
  const staffMap = new Map(staff.map((s) => [String(s.discord_id), s.name]));
  const person = (v) => (!v ? null : v === 'strike' ? 'Strike rendszer' : v === 'web-admin' ? 'Weboldal' : /^\d{5,25}$/.test(String(v)) ? staffMap.get(String(v)) || `Discord ${v}` : String(v));
  const urls = (arr) => (arr || []).map((p) => db.storage.from(BAN_BUCKET).getPublicUrl(p).data.publicUrl);

  // --- bannok ---
  const reqByBan = new Map(reqs.filter((r) => r.ban_id).map((r) => [r.ban_id, r]));
  const banList = bans.map((b) => {
    const r = reqByBan.get(b.id);
    const exp = b.expires_at ? Date.parse(b.expires_at) : null;
    const live = Boolean(b.active) && (!exp || exp > now);
    return {
      ...b, live, state: live ? 'active' : b.lifted_at ? 'lifted' : 'expired', imgUrls: urls(b.images),
      mod1: r?.mod1 || null, mod2: r?.mod2 || null, requestedBy: person(r?.submitted_by || b.banned_by), approvedBy: person(r?.reviewed_by),
      source: r ? 'Ban kérelem' : 'Panel', liftedBy: person(b.lifted_by), editedBy: person(b.edited_by),
      daysLeft: live && exp ? Math.ceil((exp - now) / DAY) : null,
      durationDays: exp ? Math.max(1, Math.round((exp - Date.parse(b.created_at)) / DAY)) : null,
    };
  });
  const openRequests = reqs.filter((r) => !r.ban_id).map((r) => ({ ...r, imgUrls: urls(r.images) }));

  // --- strike-ok ---
  const strikeList = strikes.map((s) => ({ ...s, reasonLabel: STRIKE_REASONS[s.reason] || s.reason, statusLabel: STRIKE_STATUSES[s.status] || s.status, by: person(s.created_by) }));

  // --- ban fellebbezések (Discord ticket) ---
  const appeals = tickets.filter((t) => t.type === 'ban_appeal').map((t) => ({ ...t, claimedByName: person(t.claimed_by), closedByName: person(t.closed_by) }));

  // --- események ---
  const events = [];
  // tone: req (kérelem) · ok (jóváhagyva) · bad (elutasítva) · ban (életbe lépett) · edit (módosítva) · lift (feloldva) · mute (lejárt, visszavonva) · appeal (fellebbezés)
  const ev = (at, title, who, note, banId = null, tone = 'req') => { if (at) events.push({ at: new Date(at).toISOString(), title, who: who || null, note: note || null, banId, tone }); };
  for (const r of reqs) {
    ev(r.created_at, 'Kérelem beküldve', person(r.submitted_by), r.mod1 ? `Moderátorok: ${r.mod1}, ${r.mod2}` : null, r.ban_id, 'req');
    if (r.status === 'approved') ev(r.reviewed_at, 'Jóváhagyva, a ban életbe lépett', person(r.reviewed_by), r.review_note, r.ban_id, 'ok');
    else if (r.status === 'rejected') { const own = r.review_note === 'Visszavonta a beküldő.'; ev(r.reviewed_at, own ? 'Kérelem visszavonva' : 'Kérelem elutasítva', person(r.reviewed_by), own ? null : r.review_note, r.ban_id, own ? 'mute' : 'bad'); }
  }
  for (const b of bans) if (!reqByBan.has(b.id)) ev(b.created_at, 'Ban életbe lépett', person(b.banned_by), null, b.id, 'ban');
  const unbanOk = chgs.filter((c) => c.kind === 'unban' && c.status === 'approved' && c.reviewed_at);
  for (const b of bans) {
    if (b.lifted_at && !unbanOk.some((c) => Math.abs(Date.parse(c.reviewed_at) - Date.parse(b.lifted_at)) < 60000)) ev(b.lifted_at, 'Feloldva', person(b.lifted_by), null, b.id, 'lift');
    if (!b.lifted_at && b.expires_at && b.expires_at <= nowIso) ev(b.expires_at, 'Lejárt', 'automatikus', null, b.id, 'mute');
  }
  const short = (v) => (v ? new Date(v).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'végleges');
  const changeText = (c) => ({
    reason: 'Az indoklás módosítva',
    expires_at: `Lejárat: ${short(c.from)} → ${short(c.to)}`,
    images: `Képek száma: ${c.from} → ${c.to}`,
  }[c.k] || null);
  for (const e of edits) {
    const note = (Array.isArray(e.data?.changes) ? e.data.changes : []).map(changeText).filter(Boolean).join(' · ') || null;
    ev(e.created_at, 'Ban módosítva', person(e.actor), note, e.data?.ban_id ?? null, 'edit');
  }
  for (const c of chgs) {
    const label = KIND_LABEL[c.kind] || 'Módosítás';
    ev(c.created_at, `${label} kérve`, person(c.submitted_by), c.note, c.ban_id, 'req');
    if (c.status === 'approved') ev(c.reviewed_at, `${label} elfogadva`, person(c.reviewed_by), c.review_note, c.ban_id, 'ok');
    else if (c.status === 'rejected') { const own = c.review_note === 'Visszavonta a beküldő.'; ev(c.reviewed_at, own ? `${label} kérelem visszavonva` : `${label} elutasítva`, person(c.reviewed_by), own ? null : c.review_note, c.ban_id, own ? 'mute' : 'bad'); }
  }
  for (const a of appeals) {
    ev(a.opened_at, 'Fellebbezés megnyitva', a.mc_name || 'játékos', null, null, 'appeal');
    if (a.status === 'closed' && a.closed_at) ev(a.closed_at, 'Fellebbezés lezárva', a.closedByName, null, null, 'appeal');
  }
  events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

  // --- ismert nevek ---
  const names = new Map();
  const addName = (n, src, at) => {
    if (!n) return;
    const k = lower(n);
    const e = names.get(k) || { name: n, sources: new Set(), first: at || null, last: at || null };
    e.sources.add(src);
    if (at && (!e.first || at < e.first)) e.first = at;
    if (at && (!e.last || at > e.last)) e.last = at;
    names.set(k, e);
  };
  if (player) addName(player.mc_name, 'tierlista / összekötés', player.linked_at);
  for (const t of tickets) addName(t.mc_name, 'ticket', t.opened_at);
  for (const b of bans) addName(b.mc_name, 'ban', b.created_at);
  for (const r of reqs) addName(r.mc_name, 'ban kérelem', r.created_at);
  const nameList = [...names.values()].map((n) => ({ ...n, sources: [...n.sources], current: Boolean(player) && lower(n.name) === lower(player.mc_name) }))
    .sort((a, b) => Number(b.current) - Number(a.current) || String(b.last || '').localeCompare(String(a.last || '')));

  const check = await buildCheck(db, { id, player, discord, tickets, bans, reqs, results, firstHist, nameList, now });

  return { id, player, discord, names: nameList, bans: banList, openRequests, changes: chgs, strikes: strikeList, appeals, events, check };
}

// Automatikus ellenőrzés: kizárólag a rendszerben meglévő adatokból (Discord, összekötés, ticketek, nevek). IP / skin adat itt nincs.
async function buildCheck(db, { id, player, discord, tickets, bans, reqs, results, firstHist, nameList }) {
  const primary = player?.mc_name
    || [...tickets.reduce((m, t) => (t.mc_name ? m.set(lower(t.mc_name), (m.get(lower(t.mc_name)) || 0) + 1) : m), new Map())].sort((a, b) => b[1] - a[1])[0]?.[0]
    || lower(bans[0]?.mc_name);
  const mine = lower(primary);
  const candidates = [];

  // 1) ugyanaz a Discord más Minecraft névvel (ticket / ban / kérelem)
  const others = new Map();
  const note = (n, kind) => { if (!n || lower(n) === mine) return; const e = others.get(lower(n)) || { name: n, tickets: 0, bans: 0 }; e[kind] += 1; others.set(lower(n), e); };
  for (const t of tickets) note(t.mc_name, 'tickets');
  for (const b of bans) note(b.mc_name, 'bans');
  for (const r of reqs) note(r.mc_name, 'bans');

  // 2) más Discord fiók ugyanazzal a Minecraft névvel
  const allNames = nameList.map((n) => n.name).slice(0, 30);
  const keys = allNames.map(lower);
  let linkedOther = [], ticketOther = [];
  if (keys.length) {
    [linkedOther, ticketOther] = await Promise.all([
      softTry(() => db.from('players').select('discord_id,mc_name,mc_name_lower').in('mc_name_lower', keys).neq('discord_id', id)),
      softTry(() => db.from('tickets').select('player_id,mc_name').in('mc_name', allNames).neq('player_id', id).limit(300)),
    ]);
  }
  const linkedByName = new Map(linkedOther.map((p) => [lower(p.mc_name), p.discord_id]));
  for (const o of others.values()) {
    const n = o.tickets + o.bans;
    const linkedTo = linkedByName.get(lower(o.name));
    candidates.push({
      kind: 'name', title: o.name, strength: n >= 3 ? 'Erős' : 'Közepes',
      text: `Ugyanaz a Discord ezzel a névvel ${[o.tickets ? `nyitott ticketet (${o.tickets} db)` : '', o.bans ? `szerepel bannál / kérelemben (${o.bans} db)` : ''].filter(Boolean).join(', ')}`,
      sub: linkedTo ? `összekötve másik Discord fiókkal (${linkedTo})` : 'nincs összekötve',
    });
  }
  const otherDiscords = new Map();
  const touch = (did, name) => { if (!did || did === id) return; const e = otherDiscords.get(did) || { id: did, names: new Set(), tickets: 0 }; e.names.add(name); otherDiscords.set(did, e); return e; };
  for (const p of linkedOther) touch(p.discord_id, p.mc_name);
  for (const t of ticketOther) { const e = touch(t.player_id, t.mc_name); if (e) e.tickets += 1; }
  if (otherDiscords.size) {
    const ids = [...otherDiscords.keys()].slice(0, 20);
    const nowIso = new Date().toISOString();
    const ob = await softTry(() => db.from('bans').select('discord_id,active,expires_at').in('discord_id', ids));
    const banned = new Set(ob.filter((b) => b.active && (!b.expires_at || b.expires_at > nowIso)).map((b) => b.discord_id));
    for (const o of otherDiscords.values()) {
      if (!ids.includes(o.id)) continue;
      candidates.push({
        kind: 'discord', title: `Discord ${o.id}`, strength: 'Erős',
        text: `Ugyanazt a Minecraft nevet használja: ${[...o.names].join(', ')}${o.tickets ? ` (${o.tickets} ticket)` : ''}`,
        sub: banned.has(o.id) ? 'aktív kitiltása van' : 'nincs aktív kitiltása',
      });
    }
  }
  candidates.sort((a, b) => Number(b.strength === 'Erős') - Number(a.strength === 'Erős'));
  const strong = candidates.find((c) => c.strength === 'Erős');

  // idővonal
  const tl = [{ at: new Date(discord.createdMs).toISOString(), text: 'Discord fiók létrehozva' }];
  const firstTicket = first(tickets, 'opened_at');
  if (firstTicket) tl.push({ at: firstTicket, text: 'Első ticket' });
  if (discord.joinedAt) tl.push({ at: discord.joinedAt, text: 'Belépett a Discord szerverre' });
  if (player?.linked_at) tl.push({ at: player.linked_at, text: 'Minecraft fiók összekötve' });
  if (firstHist[0]?.created_at) tl.push({ at: firstHist[0].created_at, text: 'Első tier eredmény' });
  const firstBan = first(bans, 'created_at');
  if (firstBan) tl.push({ at: firstBan, text: 'Első kitiltás' });
  tl.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

  // ticketek
  const counts = {};
  for (const t of tickets) counts[t.type] = (counts[t.type] || 0) + 1;
  return {
    banner: strong ? `Erős kapcsolat másik fiókkal: ${strong.title}` : null,
    candidates, timeline: tl,
    tiers: results.map((r) => ({ gamemode: r.gamemode, tier: r.tier })).sort((a, b) => a.gamemode.localeCompare(b.gamemode)),
    tickets: {
      total: tickets.length,
      counts: Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([type, n]) => ({ type, label: TYPE_LABEL[type] || type, n })),
      recent: tickets.slice(0, 10).map((t) => ({ at: t.opened_at, type: TYPE_LABEL[t.type] || t.type, mc: t.mc_name, gamemode: t.gamemode, outcome: t.result_tier || (t.status === 'open' ? 'nyitott' : null) })),
    },
  };
}

// Egy ban részletei: a ban, a hozzá tartozó események és a játékos teljes profilja.
export async function loadBan(db, banId) {
  const r = await soft(db.from('bans').select('discord_id').eq('id', banId).limit(1));
  const discordId = r?.[0]?.discord_id;
  if (!discordId) return null;
  const profile = await loadProfile(db, discordId);
  const ban = profile.bans.find((b) => b.id === banId);
  if (!ban) return null;
  return { profile, ban, events: profile.events.filter((e) => e.banId === banId) };
}
