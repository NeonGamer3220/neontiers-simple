import { NextResponse } from 'next/server';
import { adminDb, atLeast, getSession } from '../../../../lib/admin';
import { dc, discordConfigured, guildId } from '../../../../lib/discord';
import { logPanel } from '../../../../lib/settings';
import { applyTier, announce } from '../../../../lib/resultsWrite';
import { predictTiers, selectableTiers } from '../../../../lib/tierPredict';
import {
  BRACKET_TYPES, COMMAND_COLS, ENTRY_COLS, MATCH_COLS, MAX_PENDING, MAX_PLAYERS, MODES, STATUS_LABELS,
  TABLE_MISSING, TOURNAMENT_COLS, buildPayload, tt, ttConfigured,
} from '../../../../lib/tournaments';

export const dynamic = 'force-dynamic';

const err = (error, status = 400) => NextResponse.json({ error }, { status });
const noTable = (e) => TABLE_MISSING.includes(String(e?.code));
const SETUP = 'A tournament táblák nem érhetők el: futtasd le a bot schema.sql és a web sql/tournament_commands.sql fájlját a Supabase SQL Editorban.';

async function guard() {
  const s = await getSession();
  if (!s) return { res: err('Nincs jogosultság.', 401) };
  if (!atLeast(s, 'admin')) return { res: err('A tournamenteket csak manager vagy admin kezelheti.', 403) };
  if (!ttConfigured()) return { res: err('Hiányzik a DISCORD_GUILD_ID környezeti változó.', 503) };
  return { session: s };
}

let chCache = { at: 0, value: null };
async function textChannels() {
  if (!discordConfigured()) return { configured: false, channels: [] };
  if (chCache.value && Date.now() - chCache.at < 60_000) return chCache.value;
  const r = await dc('GET', `/guilds/${guildId()}/channels`);
  if (r.status !== 200 || !Array.isArray(r.data)) return { configured: true, channels: [], error: 'A csatornák listáját nem sikerült lekérni (a bot rajta van a szerveren?).' };
  const cats = new Map(r.data.filter((c) => c.type === 4).map((c) => [c.id, c.name]));
  const channels = r.data.filter((c) => c.type === 0 || c.type === 5)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .map((c) => ({ id: String(c.id), name: c.name, category: cats.get(c.parent_id) || null }));
  chCache = { at: Date.now(), value: { configured: true, channels } };
  return chCache.value;
}

async function tournamentOf(db, id) {
  const { data, error } = await tt(db, 'tournaments').select(TOURNAMENT_COLS).eq('id', id).eq('guild_id', guildId()).maybeSingle();
  return { data, error };
}

export async function GET(req) {
  const g = await guard();
  if (g.res) return g.res;
  const db = adminDb();
  const sp = new URL(req.url).searchParams;

  if (sp.get('channels')) return NextResponse.json(await textChannels());

  if (sp.get('cmds')) {
    const ids = sp.get('cmds').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 30);
    if (!ids.length) return NextResponse.json({ commands: [] });
    const { data, error } = await tt(db, 'commands').select(COMMAND_COLS).in('id', ids);
    if (error) return err(noTable(error) ? SETUP : 'Adatbázis hiba.', 500);
    return NextResponse.json({ commands: data });
  }

  if (sp.get('predict')) {
    const id = Number(sp.get('predict'));
    if (!Number.isInteger(id) || id < 1) return err('Hibás azonosító.');
    const { data: t, error } = await tournamentOf(db, id);
    if (error) return err(noTable(error) ? SETUP : 'Adatbázis hiba.', 500);
    if (!t) return err('Nincs ilyen tournament.', 404);
    if (t.status !== 'finished') return err('Tier javaslat csak befejezett tournamentre kérhető.');
    const [es, ms] = await Promise.all([
      tt(db, 'entries').select(ENTRY_COLS).eq('tournament_id', id),
      tt(db, 'matches').select(MATCH_COLS).eq('tournament_id', id),
    ]);
    if (es.error || ms.error) { console.error(es.error || ms.error); return err('Adatbázis hiba.', 500); }
    const ids = es.data.map((e) => e.discord_id);
    const cur = ids.length ? await db.from('results').select('discord_id,tier').eq('gamemode', t.mode).in('discord_id', ids) : { data: [] };
    if (cur.error) { console.error(cur.error.message); return err('Adatbázis hiba.', 500); }
    const current = Object.fromEntries((cur.data || []).map((r) => [String(r.discord_id), r.tier]));
    return NextResponse.json({ tournament: { id: t.id, name: t.name, mode: t.mode }, tiers: selectableTiers(), rows: predictTiers({ tournament: t, entries: es.data, matches: ms.data, current }) });
  }

  if (sp.get('id')) {
    const id = Number(sp.get('id'));
    if (!Number.isInteger(id) || id < 1) return err('Hibás azonosító.');
    const { data: t, error } = await tournamentOf(db, id);
    if (error) return err(noTable(error) ? SETUP : 'Adatbázis hiba.', 500);
    if (!t) return err('Nincs ilyen tournament.', 404);
    const [es, ms, ev] = await Promise.all([
      tt(db, 'entries').select(ENTRY_COLS).eq('tournament_id', id).order('joined_at').order('discord_id'),
      tt(db, 'matches').select(MATCH_COLS).eq('tournament_id', id).order('round').order('idx'),
      tt(db, 'event_log').select('type,text,created_at').eq('tournament_id', id).order('id', { ascending: false }).limit(40),
    ]);
    if (es.error || ms.error) { console.error(es.error || ms.error); return err('Adatbázis hiba.', 500); }
    const matchIds = ms.data.map((m) => m.id);
    const tk = matchIds.length ? await tt(db, 'tickets').select('match_id,channel_id::text,status').in('match_id', matchIds) : { data: [] };
    const names = new Map(es.data.map((e) => [e.discord_id, e.mc_name]));
    const plain = (s) => String(s || '').replace(/<@!?(\d+)>/g, (_, id2) => names.get(id2) || `#${id2}`).replace(/[*`_]{1,2}/g, '');
    return NextResponse.json({
      tournament: t,
      entries: es.data,
      matches: ms.data.map((m) => ({ ...m, ticket: (tk.data || []).filter((x) => x.match_id === m.id).sort((a, b) => b.status.localeCompare(a.status))[0] || null })),
      events: (ev.data || []).map((e) => ({ ...e, text: plain(e.text) })),
    });
  }

  const [ts, cmds] = await Promise.all([
    tt(db, 'tournaments').select(TOURNAMENT_COLS).eq('guild_id', guildId()).order('id', { ascending: false }).limit(50),
    tt(db, 'commands').select(COMMAND_COLS).eq('guild_id', guildId()).order('id', { ascending: false }).limit(15),
  ]);
  if (ts.error) { if (!noTable(ts.error)) console.error(ts.error); return err(noTable(ts.error) ? SETUP : 'Adatbázis hiba.', 500); }
  const counts = {};
  if (ts.data.length) {
    const en = await tt(db, 'entries').select('tournament_id').in('tournament_id', ts.data.map((t) => t.id)).limit(10000);
    for (const e of en.data || []) counts[e.tournament_id] = (counts[e.tournament_id] || 0) + 1;
  }
  const winnerIds = ts.data.map((t) => t.winner_id).filter(Boolean);
  const winners = {};
  if (winnerIds.length) {
    const w = await tt(db, 'entries').select('discord_id::text,mc_name,tournament_id').in('discord_id', winnerIds);
    for (const e of w.data || []) winners[`${e.tournament_id}:${e.discord_id}`] = e.mc_name;
  }
  return NextResponse.json({
    tournaments: ts.data.map((t) => ({ ...t, players: counts[t.id] || 0, winner_name: t.winner_id ? winners[`${t.id}:${t.winner_id}`] || null : null })),
    commands: cmds.error ? [] : cmds.data,
    commandsMissing: Boolean(cmds.error && noTable(cmds.error)),
    modes: MODES, bracketTypes: BRACKET_TYPES, statusLabels: STATUS_LABELS, maxPlayers: MAX_PLAYERS,
  });
}

// A manager által áttekintett és jóváhagyott tier javaslatok rögzítése. Soronként ellenőrzi, hogy a játékos tényleg
// a tournament résztvevője, és hogy a tiere közben nem változott meg (különben kihagyja, és jelzi).
async function applyTiers(session, b) {
  const tid = Number(b.tournament_id);
  if (!Number.isInteger(tid) || tid < 1) return err('Hibás tournament.');
  const db = adminDb();
  const { data: t, error } = await tournamentOf(db, tid);
  if (error) return err(noTable(error) ? SETUP : 'Adatbázis hiba.', 500);
  if (!t) return err('Nincs ilyen tournament.', 404);
  if (t.status !== 'finished') return err('Csak befejezett tournament tierei rögzíthetők.');
  const items = Array.isArray(b.items) ? b.items : [];
  if (!items.length || items.length > MAX_PLAYERS) return err('Nincs rögzíthető sor.');

  const allowed = new Set(selectableTiers());
  const es = await tt(db, 'entries').select('discord_id::text,mc_name,disqualified').eq('tournament_id', tid);
  if (es.error) return err('Adatbázis hiba.', 500);
  const entry = new Map(es.data.map((e) => [e.discord_id, e]));
  const seen = new Set();
  for (const it of items) {
    const id = String(it?.discord_id || '');
    const e = entry.get(id);
    if (!e || e.disqualified) return err('Ismeretlen vagy diszkvalifikált résztvevő a listában.');
    if (seen.has(id)) return err('Egy játékos kétszer szerepel a listában.');
    seen.add(id);
    if (!allowed.has(it.tier)) return err(`Érvénytelen tier (${String(it.tier).slice(0, 10)}). HT3 vagy afeletti tier csak a magas eredmény űrlappal adható ki.`);
  }

  const cur = await db.from('results').select('discord_id,tier').eq('gamemode', t.mode).in('discord_id', items.map((i) => i.discord_id));
  if (cur.error) return err('Adatbázis hiba.', 500);
  const now = Object.fromEntries((cur.data || []).map((r) => [String(r.discord_id), r.tier]));
  const who = session.discordId || 'web-admin';
  const skipped = [], failed = [];
  let applied = 0;
  const todo = [];
  for (const it of items) {
    const e = entry.get(it.discord_id);
    if ((it.current || null) !== (now[it.discord_id] || null)) { skipped.push({ mc_name: e.mc_name, reason: 'Közben megváltozott a tierje, töltsd újra a javaslatot.' }); continue; }
    todo.push({ it, e });
  }
  for (let i = 0; i < todo.length; i += 8) {
    await Promise.all(todo.slice(i, i + 8).map(async ({ it, e }) => {
      const r = await applyTier(db, it.discord_id, t.mode, it.tier, who);
      if (r.error) { console.error('applyTiers:', r.error.message); failed.push({ mc_name: e.mc_name, reason: 'Adatbázis hiba.' }); return; }
      await announce(db, session, it.discord_id, t.mode, it.tier, now[it.discord_id] || null);
      applied += 1;
    }));
  }
  await logPanel(db, session.displayName || session.username, 'tournament_applyTiers', `${t.name} (#${t.id}): ${applied} tier rögzítve, ${skipped.length} kihagyva, ${failed.length} hibás`);
  return NextResponse.json({ ok: true, applied, skipped, failed });
}

export async function POST(req) {
  const g = await guard();
  if (g.res) return g.res;
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== 'object') return err('Hibás kérés.');
  const action = String(b.action || '');
  if (action === 'applyTiers') return applyTiers(g.session, b);
  const built = buildPayload(action, b);
  if (built.error) return err(built.error);
  const db = adminDb();
  const who = g.session.displayName || g.session.username;

  let tid = built.payload.tournament_id || null;
  if (built.payload.match_id) {
    const m = await tt(db, 'matches').select('id,tournament_id').eq('id', built.payload.match_id).maybeSingle();
    if (m.error) return err(noTable(m.error) ? SETUP : 'Adatbázis hiba.', 500);
    if (!m.data) return err('Nincs ilyen meccs.', 404);
    tid = m.data.tournament_id;
  }
  let t = null;
  if (tid) {
    const r = await tournamentOf(db, tid);
    if (r.error) return err(noTable(r.error) ? SETUP : 'Adatbázis hiba.', 500);
    if (!r.data) return err('Nincs ilyen tournament.', 404);
    t = r.data;
  }

  const open = await tt(db, 'commands').select('id,tournament_id').in('status', ['pending', 'processing']).limit(100);
  if (open.error) return err(noTable(open.error) ? SETUP : 'Adatbázis hiba.', 500);
  if (open.data.length >= MAX_PENDING) return err('Túl sok függő parancs. A bot valószínűleg nem fut, ellenőrizd a bot állapotát.', 429);
  if (tid && open.data.some((c) => c.tournament_id === tid)) return err('Ehhez a tournamenthez már van folyamatban lévő parancs, várd meg a végét.', 409);

  const { data, error } = await tt(db, 'commands')
    .insert({ guild_id: guildId(), type: action, payload: built.payload, requested_by: String(who).slice(0, 80), tournament_id: tid })
    .select('id').single();
  if (error) { console.error('tt_commands:', error.message); return err(noTable(error) ? SETUP : 'Nem sikerült a parancs mentése.', 500); }

  const label = t ? `${t.name} (#${t.id})` : built.payload.name ? `${built.payload.name}` : '';
  await logPanel(db, who, `tournament_${action}`, label);
  return NextResponse.json({ ok: true, id: data.id });
}
