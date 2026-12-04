import { NextResponse } from 'next/server';
import { adminDb, atLeast, getSession } from '../../../../lib/admin';
import { logPanel } from '../../../../lib/settings';
import { parseDiscordId } from '../../../../lib/bans';
import { GAMEMODES } from '../../../../lib/tiers';
import { CONFIG_DEFS, STRIKE_TIERS, isMissing, mergeConfig, validateConfig } from '../../../../lib/strikes';

export const dynamic = 'force-dynamic';
const err = (error, status = 400) => NextResponse.json({ error }, { status });
const SETUP = 'A Strike táblák hiányoznak: futtasd le egyszer az sql/strikes.sql fájlt a Supabase SQL Editorban.';

// Látni regulátor rangtól, szerkeszteni co-ownertől lehet.
async function guard(edit = false) {
  const s = await getSession();
  if (!s) return { res: err('Nincs jogosultság.', 401) };
  if (!atLeast(s, 'regulator')) return { res: err('A Strike rendszert regulátor rangtól látod.', 403) };
  if (edit && !atLeast(s, 'coowner')) return { res: err('A Strike rendszert co-ownertől lehet szerkeszteni.', 403) };
  return { session: s };
}

export async function GET(req) {
  const g = await guard();
  if (g.res) return g.res;
  const db = adminDb();
  const sp = new URL(req.url).searchParams;
  const gm = GAMEMODES.find((x) => x.slug === sp.get('mode'));
  const all = sp.get('status') === 'all';
  const q = String(sp.get('q') || '').trim().toLowerCase();
  const canEdit = atLeast(g.session, 'coowner');
  const base = { defs: CONFIG_DEFS, canEdit, tiers: STRIKE_TIERS };

  const cf = await db.from('strike_config').select('key,value');
  if (cf.error && isMissing(cf.error)) return NextResponse.json({ ...base, missing: true, error: SETUP, config: mergeConfig([]), strikes: [], notices: [] });
  const config = mergeConfig(cf.data);

  let ids = null;
  if (q) {
    const byName = await db.from('players').select('discord_id').ilike('mc_name_lower', `%${q.replace(/[%_]/g, '')}%`).limit(200);
    ids = new Set((byName.data || []).map((p) => p.discord_id));
    if (/^\d{15,22}$/.test(q)) ids.add(q);
  }
  let sq = db.from('strikes').select('*').order('created_at', { ascending: false }).limit(500);
  if (!all) sq = sq.eq('status', 'active');
  if (gm) sq = sq.eq('gamemode', gm.label);
  if (ids) sq = ids.size ? sq.in('discord_id', [...ids]) : sq.eq('discord_id', '0');
  const [st, nt] = await Promise.all([
    sq,
    db.from('strike_notices').select('id,discord_id,gamemode,kind,payload,created_at,sent_at,dm_status').order('id', { ascending: false }).limit(80),
  ]);
  if (st.error) { console.error(st.error); return err('Adatbázis hiba.', 500); }

  const need = [...new Set([...(st.data || []).map((x) => x.discord_id), ...(nt.data || []).map((x) => x.discord_id)])];
  const pl = need.length ? await db.from('players').select('discord_id,mc_name,mc_uuid').in('discord_id', need.slice(0, 1000)) : { data: [] };
  const names = new Map((pl.data || []).map((p) => [p.discord_id, p]));
  const activeCount = new Map();
  for (const s of st.data || []) if (s.status === 'active') { const k = `${s.discord_id}|${s.gamemode}`; activeCount.set(k, (activeCount.get(k) || 0) + 1); }

  const strikes = (st.data || []).map((s) => ({ ...s, mc_name: names.get(s.discord_id)?.mc_name || null, mc_uuid: names.get(s.discord_id)?.mc_uuid || null, active: activeCount.get(`${s.discord_id}|${s.gamemode}`) || 0 }));
  const notices = (nt.data || []).map((n) => ({ ...n, mc_name: names.get(n.discord_id)?.mc_name || null }));
  return NextResponse.json({ ...base, config, strikes, notices });
}

export async function POST(req) {
  const g = await guard(true);
  if (g.res) return g.res;
  const b = await req.json().catch(() => null);
  if (!b) return err('Hibás kérés.');
  const db = adminDb();
  const me = g.session.displayName;
  const note = String(b.note || '').replace(/\s+/g, ' ').trim();

  if (b.action === 'saveConfig') {
    const v = validateConfig(b.config);
    if (v.error) return err(v.error);
    const rows = CONFIG_DEFS.map((d) => ({ key: d.key, value: v.value[d.key], label: d.label, updated_by: me, updated_at: new Date().toISOString() }));
    const { error } = await db.from('strike_config').upsert(rows, { onConflict: 'key' });
    if (error) { console.error(error); return err(isMissing(error) ? SETUP : 'Nem sikerült menteni.', 500); }
    await logPanel(db, me, 'strike', `Strike beállítások módosítva: ${CONFIG_DEFS.map((d) => `${d.label} ${v.value[d.key]}`).join(', ')}`);
    return NextResponse.json({ ok: true, config: v.value });
  }

  if (b.action === 'addStrike') {
    let id = parseDiscordId(b.discord_id);
    if (!id && /^[A-Za-z0-9_]{3,16}$/.test(String(b.discord_id || '').trim())) {
      const p = await db.from('players').select('discord_id').eq('mc_name_lower', String(b.discord_id).trim().toLowerCase()).maybeSingle();
      id = p.data?.discord_id || null;
    }
    const gm = GAMEMODES.find((x) => x.label === b.gamemode || x.slug === b.gamemode);
    if (!id || !gm) return err('Hibás játékos (Minecraft név vagy Discord ID) vagy játékmód.');
    if (note.length < 4) return err('Adj meg indokot (legalább 4 karakter).');
    const r = await db.rpc('strike_add', { p_discord_id: id, p_gamemode: gm.label, p_reason: 'manual', p_note: note.slice(0, 300), p_ref: null, p_actor: me });
    if (r.error) { console.error(r.error); return err(isMissing(r.error) ? SETUP : 'Nem sikerült menteni.', 500); }
    if (r.data == null) return err('Strike csak LT3, HT3, LT2, HT2 vagy LT1 tierű játékosnak adható (HT1-nél nincs).');
    await logPanel(db, me, 'strike', `${gm.label} strike adva (${id}). Indok: ${note.slice(0, 200)}${r.data.demote ? ' (3 strike: demote a botra vár)' : ''}`);
    return NextResponse.json({ ok: true, ...r.data });
  }

  if (b.action === 'removeStrike') {
    const sid = Number(b.id);
    if (!Number.isInteger(sid) || sid < 1) return err('Hibás strike.');
    if (note.length < 4) return err('Adj meg indokot (legalább 4 karakter).');
    const r = await db.rpc('strike_remove', { p_id: sid, p_actor: me, p_note: note.slice(0, 300) });
    if (r.error) { console.error(r.error); return err(isMissing(r.error) ? SETUP : 'Nem sikerült menteni.', 500); }
    if (!r.data) return err('Ez a strike már nem aktív.');
    await logPanel(db, me, 'strike', `Strike #${sid} visszavonva. Indok: ${note.slice(0, 200)}`);
    return NextResponse.json({ ok: true });
  }
  return err('Ismeretlen művelet.');
}
