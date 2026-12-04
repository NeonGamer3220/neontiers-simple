import { NextResponse } from 'next/server';
import { adminDb, atLeast, getSession } from '../../../../lib/admin';
import { logAudit } from '../../../../lib/audit';
import { invalidate } from '../../../../lib/cache';
import { clearAccountsCache } from '../../../../lib/accountsList';
import { dc, discordConfigured, guildId, isSnowflake, mapMember, mapPool, testerRoleIds } from '../../../../lib/discord';
import { GAMEMODES } from '../../../../lib/tiers';

export const dynamic = 'force-dynamic';

const err = (error, status = 400) => NextResponse.json({ error }, { status });

// A "mode_testers" a weboldali pipa: a bot ezt (és a Discord rangot együtt) ellenőrzi a várólistánál.
// A Discord rangból NEM pipálunk vissza automatikusan (hiába van meg a rang, a pipát egy adminnak kell megadnia),
// csak azt töröljük, akinek már nincs meg a Discord rangja az adott játékmódban.
async function syncModeTesters(db, people) {
  try {
    const ids = people.map((p) => p.id);
    if (!ids.length) return;
    const { data: cur, error } = await db.from('mode_testers').select('discord_id,gamemode').in('discord_id', ids);
    if (error) return;
    const have = new Set((cur || []).map((r) => `${r.discord_id}:${r.gamemode}`));
    const hasRole = new Set();
    for (const p of people) if (p.inGuild !== false) for (const [gm, on] of Object.entries(p.modes || {})) if (on) hasRole.add(`${p.id}:${gm}`);
    const del = [...have].filter((k) => !hasRole.has(k));
    for (const k of del) { const i = k.indexOf(':'); await db.from('mode_testers').delete().eq('discord_id', k.slice(0, i)).eq('gamemode', k.slice(i + 1)); }
  } catch (e) { console.error('mode_testers szinkron sikertelen', e); }
}

async function guard() {
  const s = await getSession();
  if (!s) return { res: err('Nincs jogosultság.', 401) };
  if (!atLeast(s, 'admin')) return { res: err('A tester rangokat csak manager vagy admin kezelheti.', 403) };
  if (!discordConfigured()) return { res: err('A Discord kapcsolat nincs beállítva (DISCORD_BOT_TOKEN, DISCORD_GUILD_ID).', 503) };
  return { session: s };
}

export async function GET(req) {
  const g = await guard();
  if (g.res) return g.res;
  const db = adminDb();
  const roles = await testerRoleIds(db);
  const rolesSet = Object.fromEntries(GAMEMODES.map((m) => [m.label, Boolean(roles[m.label])]));
  const q = (new URL(req.url).searchParams.get('q') || '').trim().slice(0, 32);

  if (q) {
    const r = isSnowflake(q)
      ? await dc('GET', `/guilds/${guildId()}/members/${q}`)
      : await dc('GET', `/guilds/${guildId()}/members/search?query=${encodeURIComponent(q)}&limit=10`);
    if (r.status === 404 && isSnowflake(q)) return NextResponse.json({ rolesSet, results: [] });
    if (r.status !== 200) return err(`Discord hiba (${r.status}) a keresésnél.`, 502);
    const list = (Array.isArray(r.data) ? r.data : [r.data]).filter((m) => m?.user && !m.user.bot);
    return NextResponse.json({ rolesSet, results: list.map((m) => mapMember(m, roles)) });
  }

  const { data: staff, error } = await db.from('staff').select('discord_id,name').order('name');
  if (error) return err('Adatbázis hiba.', 500);
  let failed = 0;
  const people = await mapPool(staff, 6, async (s) => {
    const r = await dc('GET', `/guilds/${guildId()}/members/${s.discord_id}`);
    if (r.status === 200) return mapMember(r.data, roles);
    if (r.status !== 404) failed++;
    return { id: s.discord_id, name: s.name, avatar: null, inGuild: false, modes: {} };
  });
  if (failed && failed === staff.length) return err('A Discord nem válaszol, próbáld újra.', 502);
  if (!failed) await syncModeTesters(db, people);

  const warns = {}, verbals = {};
  const ws = await db.from('tester_warnings').select('discord_id,kind,expires_at').in('discord_id', staff.map((x) => x.discord_id));
  const now = Date.now();
  for (const r of ws.data || []) {
    if (r.kind === 'verbal') verbals[r.discord_id] = (verbals[r.discord_id] || 0) + 1;
    else if (r.expires_at && new Date(r.expires_at).getTime() > now) warns[r.discord_id] = (warns[r.discord_id] || 0) + 1;
  }
  return NextResponse.json({ rolesSet, people: people.map((p) => ({ ...p, warns: warns[p.id] || 0, verbals: verbals[p.id] || 0 })) });
}

export async function POST(req) {
  const g = await guard();
  if (g.res) return g.res;
  const b = await req.json().catch(() => null);
  const id = String(b?.discord_id || '');
  const gm = GAMEMODES.find((m) => m.label === b?.gamemode || m.slug === b?.gamemode);
  if (!isSnowflake(id) || !gm || typeof b?.enabled !== 'boolean') return err('Hibás kérés.');

  if (g.session.discordId && id === String(g.session.discordId)) return err('Magadnak nem adhatsz és nem vehetsz el tester rangot. Kérj meg egy másik admint vagy managert.', 403);

  const db = adminDb();
  const roleId = (await testerRoleIds(db))[gm.label];
  if (!roleId) return err(`A(z) ${gm.label} Tester rang még nincs beállítva: futtasd a /setup parancsot a Discordon.`);

  const mem = await dc('GET', `/guilds/${guildId()}/members/${id}`);
  if (mem.status === 404) return err('A felhasználó nincs a Discord szerveren.', 404);
  if (mem.status !== 200) return err(`Discord hiba (${mem.status}).`, 502);

  const reason = `NeonTiers admin: ${g.session.displayName} ${b.enabled ? 'megadta' : 'elvette'} (${gm.label} Tester)`;
  const r = await dc(b.enabled ? 'PUT' : 'DELETE', `/guilds/${guildId()}/members/${id}/roles/${roleId}`, reason);
  if (r.status !== 204) {
    if (r.status === 403) return err('A bot nem kezelheti ezt a rangot: a bot rangja legyen a tester rangok FÖLÖTT (Szerver beállítások → Rangok), és legyen Manage Roles joga.', 403);
    if (r.status === 404) return err('A tester rang nem létezik a Discordon (törölték?). Futtasd újra a /setup parancsot.', 404);
    if (r.status === 429) return err('Túl sok kérés a Discord felé, próbáld újra egy pillanat múlva.', 429);
    return err(`Discord hiba (${r.status}).`, 502);
  }

  if (b.enabled) {
    try {
      const { data: row } = await db.from('staff').select('discord_id,is_tester').eq('discord_id', id).maybeSingle();
      if (!row) {
        const { data: pl } = await db.from('players').select('mc_uuid').eq('discord_id', id).maybeSingle();
        await db.from('staff').insert({ discord_id: id, name: mapMember(mem.data, {}).name, mc_uuid: pl?.mc_uuid || null, is_regulator: false, is_tester: true });
      } else if (!row.is_tester) {
        await db.from('staff').update({ is_tester: true }).eq('discord_id', id);
      }
    } catch (e) { console.error('staff frissítés sikertelen', e); }
  }
  try {
    if (b.enabled) await db.from('mode_testers').upsert({ discord_id: id, gamemode: gm.label }, { onConflict: 'discord_id,gamemode' });
    else await db.from('mode_testers').delete().eq('discord_id', id).eq('gamemode', gm.label);
  } catch (e) { console.error('mode_testers frissítés sikertelen', e); }
  await logAudit(db, g.session.displayName, 'tesztelok', b.enabled ? 'tester_add' : 'tester_remove', { discord_id: id, name: mapMember(mem.data, {}).name, gamemode: gm.label });
  invalidate('logs:');
  clearAccountsCache();
  return NextResponse.json({ ok: true, enabled: b.enabled });
}
