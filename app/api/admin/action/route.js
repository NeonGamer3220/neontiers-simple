import { botSetting } from '../../../../lib/botSettings';
import { NextResponse } from 'next/server';
import { adminDb, atLeast, canControl, getSession } from '../../../../lib/admin';
import { logAudit } from '../../../../lib/audit';
import { GAMEMODES, POINTS } from '../../../../lib/tiers';
import { isHighLadder } from '../../../../lib/tiers';
import { savedTier, validateHigh } from '../../../../lib/highresult';
import { applyFightStrikes } from '../../../../lib/strikes';
import { applyFightBridges } from '../../../../lib/bridges';
import { announce, applyTier } from '../../../../lib/resultsWrite';
import { dc, isSnowflake, guildId } from '../../../../lib/discord';
import { resolveMods } from '../../../../lib/banRequests';
import { ACTION_KIND, applyEdit, applyResend, applyUnban, submitChange, validateEdit, activeBan } from '../../../../lib/banChanges';
import { BAN_BUCKET, BAN_IMAGE_PATH, BAN_MAX_IMAGES, BAN_REASON_MAX, BAN_REASON_MIN, parseDiscordId } from '../../../../lib/bans';

export const dynamic = 'force-dynamic';

const bad = (m, s = 400) => NextResponse.json({ error: m }, { status: s });

const MSG_LIMIT = 1990;
let emojiCache = { at: 0, map: {}, tiers: {} };
async function loadEmojis() {
  if (Date.now() - emojiCache.at < 10 * 60 * 1000) return emojiCache;
  const byName = {};
  const add = (e) => { if (e?.id && e?.name && e.available !== false) byName[String(e.name).toLowerCase()] = `<${e.animated ? 'a' : ''}:${e.name}:${e.id}>`; };
  try { const r = await dc('GET', '/applications/@me/emojis'); if (r.status === 200) (r.data?.items || []).forEach(add); } catch {}
  try { if (guildId()) { const r = await dc('GET', `/guilds/${guildId()}/emojis`); if (r.status === 200 && Array.isArray(r.data)) r.data.forEach(add); } } catch {}
  const map = {};
  for (const g of GAMEMODES) if (byName[g.slug] || byName[g.label.toLowerCase()]) map[g.label] = byName[g.slug] || byName[g.label.toLowerCase()];
  if (!map.Vanilla) map.Vanilla = '<:vanilla:1557001035988602921>';
  const tiers = {};
  for (const t of Object.keys(POINTS)) {
    const a = byName[`${t.toLowerCase()}_a`], b = byName[`${t.toLowerCase()}_b`];
    if (a && b) tiers[t] = a + b;
  }
  emojiCache = { at: Date.now(), map, tiers };
  return emojiCache;
}
const esc = (t) => String(t).replace(/([\\*_~`|])/g, '\\$1');

function highFightLine(f, left) {
  const note = String(f.note || '').trim();
  if (!f.opp || f.l == null || f.r == null) return note ? `> ${esc(note)}` : null;
  const line = `> **${f.l > f.r ? 'Nyert' : 'Vesztett'}** ${esc(left)} ${f.l} - ${f.r} ${esc(f.opp)}`;
  return note ? `${line} (${esc(note)})` : line;
}

function highResultMessages({ id, gmLabel, tested, success, mcName, fights, reason }, { map: emojis = {}, tiers = {} } = {}) {
  const te = (t) => tiers[t] || `**${t}**`;
  const head = `<@${id}> (\`${mcName}\`) - **${success ? 'Sikeres' : 'Sikertelen'} volt a** ${te(tested)} **teszten**`;
  const emoji = emojis[gmLabel] || '';
  const blocks = [head, `${emoji ? emoji + ' ' : ''}__**${gmLabel}**__`];
  for (const t of [...new Set(fights.map((f) => f.tier))]) {
    const lines = fights.filter((f) => f.tier === t).map((f) => highFightLine(f, mcName)).filter(Boolean);
    if (lines.length) blocks.push(`${te(t)} **__Fightok:__**\n${lines.join('\n')}`);
  }
  if (reason) blocks.push(`**Indok:** ${esc(reason)}`);
  const out = [];
  let cur = '';
  for (const b of blocks) {
    if (cur && cur.length + 2 + b.length > MSG_LIMIT) { out.push(cur); cur = b; }
    else cur = cur ? `${cur}\n\n${b}` : b;
  }
  out.push(cur);
  return out;
}

async function postHighResult(info) {
  const channel = process.env.HIGH_RESULTS_CHANNEL_ID || (await botSetting('highresults:channel')) || (await botSetting('results:channel'));
  if (!process.env.DISCORD_BOT_TOKEN || !channel || !isSnowflake(channel)) return false;
  try {
    const emojis = await loadEmojis();
    for (const content of highResultMessages(info, emojis)) {
      const r = await dc('POST', `/channels/${channel}/messages`, null, { content, allowed_mentions: { parse: [] } });
      if (!(r.status >= 200 && r.status < 300)) { console.error('high result discord', r.status, JSON.stringify(r.data).slice(0, 300)); return false; }
    }
    return true;
  } catch (e) { console.error('high result discord:', e?.message); return false; }
}

export async function POST(req) {
  const session = await getSession();
  if (!session) return bad('Nincs jogosultság.', 401);
  const b = await req.json().catch(() => null);
  const id = parseDiscordId(b?.discord_id);
  if (!b || !id) return bad('Hibás kérés: érvénytelen Discord ID.');
  const gm = GAMEMODES.find((g) => g.slug === String(b.gamemode || '').toLowerCase());
  const db = adminDb();
  const who = session.discordId || 'web-admin';
  let r;

  if (session.role === 'regulator' && ['setTier', 'setHighResult', 'removeTier', 'ban', 'editBan', 'resendBan'].includes(b.action)) {
    let self = Boolean(session.discordId) && id === session.discordId;
    if (!self && session.mcUuid) {
      const { data: tp } = await db.from('players').select('mc_uuid').eq('discord_id', id).maybeSingle();
      self = tp?.mc_uuid === session.mcUuid;
    }
    if (self) return bad(b.action === 'ban' ? 'Saját magadat nem bannolhatod.' : ['editBan', 'resendBan'].includes(b.action) ? 'Saját kitiltásodat nem módosíthatod.' : 'Saját tiereidet nem szerkesztheted.', 403);
  }

  // Kitiltás feloldása / módosítása / újraküldése: csak manager hajthatja végre közvetlenül, mindenki más kérelmet küld, amit a manager bírál el.
  if (ACTION_KIND[b.action] && !canControl(session)) {
    if (b.action === 'unban' && !atLeast(session, 'admin')) return bad('Kitiltást feloldani csak manager vagy admin tud.', 403);
    const out = await submitChange(db, session, ACTION_KIND[b.action], id, b);
    if (out.error) return bad(out.error, out.status || 400);
    return NextResponse.json({ ok: true, pending: true });
  }

  switch (b.action) {
    case 'setTier': {
      if (!gm || !(b.tier in POINTS) || /^R?[LH]T6$/.test(b.tier)) return bad('Ismeretlen játékmód vagy tier.');
      if (isHighLadder(b.tier)) return bad('HT3 vagy afeletti tierhez a „Magas eredmény adatai” űrlapot kell kitölteni (legalább egy fighttal vagy megjegyzéssel).');
      const { data: prev } = await db.from('results').select('tier').eq('discord_id', id).eq('gamemode', gm.label).maybeSingle();
      r = await applyTier(db, id, gm.label, b.tier, who);
      if (!r.error) await announce(db, session, id, gm.label, b.tier, prev?.tier);
      break;
    }
    case 'setHighResult': {
      if (!gm) return bad('Ismeretlen játékmód.');
      const { data: pl } = await db.from('players').select('mc_name').eq('discord_id', id).maybeSingle();
      if (!pl) return bad('A játékos nincs Minecraft fiókhoz kötve.');
      const v = validateHigh(b, pl.mc_name, gm.label);
      if (v.error) return bad(v.error);
      const { tested, success, fights, reason } = v.value;
      const final = savedTier(tested, success);
      const { data: prev } = await db.from('results').select('tier').eq('discord_id', id).eq('gamemode', gm.label).maybeSingle();
      r = await applyTier(db, id, gm.label, final, who);
      if (!r.error) {
        const posted = await postHighResult({ id, gmLabel: gm.label, tested, success, mcName: pl.mc_name, fights, reason });
        await announce(db, session, id, gm.label, final, prev?.tier, { tested, success, mc_name: pl.mc_name, fights, ...(reason ? { reason } : {}) }, posted);
        // Strike rendszer: a védők (ellenfelek) strike-ja / védése a fightok alapján; a demotet és a DM-et a bot végzi
        await applyFightStrikes(db, { gm: gm.label, fights, prevTier: prev?.tier || null, actor: session.displayName, ref: `web:${id}:${gm.label}:${Date.now()}` });
        // Bridge: a kihívóval azonos tierű védő, ha tiergap nélkül nyert
        await applyFightBridges(db, { gm: gm.label, fights, prevTier: prev?.tier || null, challenger: { discord_id: id, name: pl.mc_name }, actor: session.displayName, ref: `web:${id}:${gm.label}` });
      }
      break;
    }
    case 'removeTier': {
      if (!gm) return bad('Ismeretlen játékmód.');
      const { data: prev } = await db.from('results').select('tier').eq('discord_id', id).eq('gamemode', gm.label).maybeSingle();
      r = await db.from('results').delete().eq('discord_id', id).eq('gamemode', gm.label);
      // Unranked (tier eltávolítás): a napló miatt a sor megmarad, de posted_at-tel jelöljük, így a bot nem küld róla embedet.
      if (!r.error && prev) await announce(db, session, id, gm.label, null, prev.tier, null, true);
      break;
    }
    case 'rename': {
      const n = String(b.mc_name || '').trim();
      if (!/^[A-Za-z0-9_]{3,16}$/.test(n)) return bad('Érvénytelen Minecraft név.');
      r = await db.from('players').update({ mc_name: n }).eq('discord_id', id);
      break;
    }
    case 'deletePlayer':
      if (!atLeast(session, 'admin')) return bad('Játékost törölni csak manager vagy admin tud.', 403);
      r = await db.from('results').delete().eq('discord_id', id);
      if (!r.error) r = await db.from('players').delete().eq('discord_id', id);
      break;
    case 'ban': {
      const reason = String(b.reason || '').trim();
      if (reason.length < BAN_REASON_MIN) return bad(`Az indoklás legalább ${BAN_REASON_MIN} karakter legyen.`);
      if (reason.length > BAN_REASON_MAX) return bad(`Az indoklás legfeljebb ${BAN_REASON_MAX} karakter lehet.`);

      let expiresAt = null;
      if (b.expires_at) {
        const t = Date.parse(String(b.expires_at));
        if (!Number.isFinite(t)) return bad('Érvénytelen lejárati időpont.');
        if (t <= Date.now()) return bad('A lejárat nem lehet múltbeli időpont.');
        if (t > Date.UTC(2100, 0, 1)) return bad('A lejárat túl távoli (üresen hagyva végleges a kitiltás).');
        expiresAt = new Date(t).toISOString();
      }

      const images = [...new Set((Array.isArray(b.images) ? b.images : []).map(String))];
      if (images.length > BAN_MAX_IMAGES) return bad(`Legfeljebb ${BAN_MAX_IMAGES} kép csatolható.`);
      for (const p of images) {
        if (!BAN_IMAGE_PATH.test(p)) return bad('Érvénytelen képhivatkozás.');
        const name = p.slice('bans/'.length);
        const { data: found, error: fe } = await db.storage.from(BAN_BUCKET).list('bans', { limit: 5, search: name });
        if (fe || !(found || []).some((x) => x.name === name)) return bad('Egy kép feltöltése nem sikerült, töltsd fel újra.');
      }

      const { data: pl } = await db.from('players').select('mc_name').eq('discord_id', id).maybeSingle();
      const nowIso = new Date().toISOString();
      const { data: act, error: ae } = await db.from('bans').select('id,expires_at').eq('discord_id', id).eq('active', true);
      if (ae) { console.error(ae); return bad('A kitiltások tábla nem elérhető (futtasd le az sql/full_setup.sql fájlt).', 500); }
      if ((act || []).some((x) => !x.expires_at || x.expires_at > nowIso)) return bad('Ez a Discord fiók már ki van tiltva.');

      // Regulátor nem bannol közvetlenül: kérelmet küld, amit a manager fogad el. Addig a játékos NINCS kitiltva.
      if (session.role === 'regulator') {
        const mods = await resolveMods(db, b.mod1, b.mod2);
        if (mods.error) return bad(mods.error);
        const dup = await db.from('ban_requests').select('id').eq('discord_id', id).eq('status', 'pending').limit(1);
        if (dup.error) { console.error(dup.error); return bad('A kérelmek tábla nem elérhető: futtasd le egyszer az sql/ban_requests.sql fájlt a Supabase SQL Editorban.', 500); }
        if (dup.data?.length) return bad('Ehhez a játékoshoz már van felülvizsgálatra váró ban kérelem.');
        const ins = await db.from('ban_requests').insert({
          discord_id: id, mc_name: pl?.mc_name || null, reason, expires_at: expiresAt, images,
          mod1: mods.mod1, mod2: mods.mod2, submitted_by: session.displayName, submitted_by_discord: session.discordId || null,
        });
        if (ins.error) { console.error(ins.error); return bad('A kérelem mentése nem sikerült. Futtasd le egyszer az sql/ban_requests.sql fájlt a Supabase SQL Editorban.', 500); }
        await logAudit(db, session.displayName, 'kitiltasok', 'ban_request', { discord_id: id, mc_name: pl?.mc_name || null, reason, expires_at: expiresAt, mod1: mods.mod1, mod2: mods.mod2 });
        return NextResponse.json({ ok: true, pending: true });
      }
      r = await db.from('bans').insert({
        discord_id: id, mc_name: pl?.mc_name || null, reason, duration_key: expiresAt ? 'custom' : 'perm',
        expires_at: expiresAt, active: true, banned_by: session.displayName,
        ...(images.length ? { images } : {}),
      });
      if (r.error) {
        console.error(r.error);
        return bad('A kitiltás mentése nem sikerült. Futtasd le egyszer az sql/full_setup.sql fájlt a Supabase SQL Editorban.', 500);
      }
      break;
    }
    case 'editBan': {
      const got = await activeBan(db, id, 'id,images');
      if (got.error) { console.error(got.error); return bad('A kitiltások tábla nem elérhető.', 500); }
      if (!got.ban) return bad('Ehhez a Discord fiókhoz nincs aktív kitiltás.');
      const v = await validateEdit(db, b, got.ban.images);
      if (v.error) return bad(v.error);
      const out = await applyEdit(db, session.displayName, id, v);
      if (out.error) return bad(out.error, out.status || 400);
      break;
    }
    case 'resendBan': {
      const out = await applyResend(db, id);
      if (out.error) return bad(out.error, out.status || 400);
      break;
    }
    case 'unban': {
      if (!atLeast(session, 'admin')) return bad('Kitiltást feloldani csak manager vagy admin tud.', 403);
      const out = await applyUnban(db, session.displayName, id);
      if (out.error) return bad(out.error, out.status || 400);
      break;
    }
    default:
      return bad('Ismeretlen művelet.');
  }
  if (r?.error) { console.error(r.error); return bad('Adatbázis hiba (név foglalt vagy nem engedélyezett játékmód?).', 500); }
  return NextResponse.json({ ok: true });
}
