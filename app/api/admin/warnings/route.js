import { clearAccountsCache } from '../../../../lib/accountsList';
import { canWarnRole, isManager } from '../../../../lib/permissions';
import { botSetting } from '../../../../lib/botSettings';
import { NextResponse } from 'next/server';
import { adminDb, atLeast, getSession } from '../../../../lib/admin';
import { dc, isSnowflake } from '../../../../lib/discord';

export const dynamic = 'force-dynamic';

const err = (error, status = 400) => NextResponse.json({ error }, { status });
const MAX_WARNS = 5;
const MONTHS = [1, 2, 3, 6];
const DEFAULT_MONTHS = 2;
const MISSING = ['PGRST205', '42P01'];
const MISSING_MSG = 'A figyelmeztetések táblája még nincs létrehozva (sql/full_setup.sql, vagy sql/tester_warnings.sql a tesztelőknél).';
const clip = (s, n) => String(s ?? '').replace(/\r/g, '').trim().slice(0, n);

async function guard() {
  const s = await getSession();
  if (!s) return { res: err('Nincs jogosultság.', 401) };
  if (!atLeast(s, 'admin')) return { res: err('Figyelmeztetést csak manager, co-owner vagy admin adhat.', 403) };
  return { session: s };
}

const canManage = (session, role) => canWarnRole(session, role);

const SCOPES = {
  account: { table: 'admin_warnings', key: 'username' },
  tester: { table: 'tester_warnings', key: 'discord_id' },
};
const scopeOf = (v) => (v === 'tester' ? SCOPES.tester : SCOPES.account);

const activeCount = async (db, scope, value) => {
  const { count, error } = await db.from(scope.table).select('id', { count: 'exact', head: true })
    .eq(scope.key, value).eq('kind', 'warn').gt('expires_at', new Date().toISOString());
  return { count: count || 0, error };
};

async function postToDiscord({ target, kind, n, reason, suggestion, expires, issuer }) {
  const channel = process.env.WARNS_CHANNEL_ID || (await botSetting('staffmain:warnings'));
  if (!process.env.DISCORD_BOT_TOKEN) return 'A DISCORD_BOT_TOKEN nincs beállítva.';
  if (!channel || !isSnowflake(channel)) return 'Nincs figyelmeztetések csatorna: egy admin futtassa a Discordon a /setup parancsot.';
  const mention = target.discord_id ? `<@${target.discord_id}>` : `**${target.display_name || target.username}** (nincs Discord ID a fiókhoz kötve)`;
  const lines = [`**Felhasználó:** ${mention}`, '', `**Indok:** ${reason}`, `**Javaslat:** ${suggestion || '–'}`, ''];
  if (kind === 'verbal') lines.push('Nem kerül warn pont felszámításba.');
  else lines.push(`**Lejárat:** <t:${Math.floor(expires.getTime() / 1000)}:R>`);
  const title = kind === 'verbal' ? 'Szóbeli figyelmeztetés!' : `Figyelmeztetés ${n}/${MAX_WARNS}`;
  // Components V2 kártya: a szövegben lévő említés valóban értesít, ezért nincs szükség a "pingelj, majd töröld a szöveget" trükkre.
  // V2 üzenetben nincs content és embed; a flags 32768 (IS_COMPONENTS_V2) kötelező.
  const card = {
    type: 17,
    accent_color: kind === 'verbal' ? 0xfee75c : 0xed4245,
    components: [
      { type: 10, content: `## ${title}\n${lines.join('\n')}`.slice(0, 3500) },
      { type: 14, divider: true, spacing: 1 },
      { type: 10, content: `-# Kiadta: ${issuer} · <t:${Math.floor(Date.now() / 1000)}:f>`.slice(0, 300) },
    ],
  };
  try {
    const uid = target.discord_id && isSnowflake(target.discord_id) ? String(target.discord_id) : null;
    const r = await dc('POST', `/channels/${channel}/messages`, null, { flags: 32768, components: [card], allowed_mentions: uid ? { parse: [], users: [uid] } : { parse: [] } });
    if (r.status >= 200 && r.status < 300) return null;
    console.error('warn discord', r.status, JSON.stringify(r.data).slice(0, 300));
    if (r.status === 403) return 'A botnak nincs jogosultsága írni a figyelmeztetések csatornába.';
    if (r.status === 404) return 'A figyelmeztetések csatorna nem található (törölték?). Futtasd újra a /setup parancsot.';
    return `Discord hiba (${r.status}).`;
  } catch (e) { console.error('warn discord:', e?.message); return 'A Discord nem érhető el.'; }
}

export async function GET(req) {
  const g = await guard();
  if (g.res) return g.res;
  const sp = new URL(req.url).searchParams;
  const tester = sp.has('discord_id');
  const scope = scopeOf(tester ? 'tester' : 'account');
  const value = tester ? String(sp.get('discord_id') || '') : String(sp.get('username') || '').toLowerCase();
  if (tester ? !isSnowflake(value) : !/^[a-z0-9_-]{3,32}$/.test(value)) return err('Hibás azonosító.');
  const { data, error } = await adminDb().from(scope.table)
    .select('id,kind,reason,suggestion,issued_by,created_at,expires_at').eq(scope.key, value).order('created_at', { ascending: false }).limit(100);
  if (error) return err(MISSING.includes(String(error.code)) ? MISSING_MSG : 'Adatbázis hiba.', 500);
  return NextResponse.json({ warnings: data, max: MAX_WARNS });
}

export async function POST(req) {
  try { return await handlePOST(req); } finally { clearAccountsCache(); }
}

async function handlePOST(req) {
  const g = await guard();
  if (g.res) return g.res;
  const b = await req.json().catch(() => null);
  if (!b) return err('Hibás kérés.');
  const db = adminDb();

  const roleOfDiscord = async (id) => (await db.from('admins').select('role,username').eq('discord_id', id).maybeSingle()).data || null;

  if (b.action === 'delete') {
    const id = String(b.id ?? '');
    if (!/^\d{1,12}$/.test(id)) return err('Hibás azonosító.');
    const scope = scopeOf(b.scope);
    const { data: w } = await db.from(scope.table).select(`id,${scope.key}`).eq('id', id).maybeSingle();
    if (!w) return err('Nincs ilyen figyelmeztetés.', 404);
    const { data: t } = scope === SCOPES.tester
      ? { data: await roleOfDiscord(w.discord_id) }
      : await db.from('admins').select('role').eq('username', w.username).maybeSingle();
    if (t && !canManage(g.session, t.role)) return err('Nincs jogosultságod ehhez a fiókhoz.', 403);
    const { error } = await db.from(scope.table).delete().eq('id', id);
    if (error) return err('Nem sikerült törölni.', 500);
    return NextResponse.json({ ok: true });
  }

  if (b.action !== 'create') return err('Ismeretlen művelet.');
  const tester = b.scope === 'tester' || (b.discord_id && !b.username);
  const scope = scopeOf(tester ? 'tester' : 'account');
  const kind = b.kind === 'verbal' ? 'verbal' : b.kind === 'warn' ? 'warn' : null;
  if (!kind) return err('Válaszd ki a figyelmeztetés típusát.');
  const reason = clip(b.reason, 500), suggestion = clip(b.suggestion, 500);
  if (reason.length < 3) return err('Add meg az indokot.');
  const months = MONTHS.includes(Number(b.months)) ? Number(b.months) : DEFAULT_MONTHS;

  let target, key, name = null;
  if (tester) {
    key = String(b.discord_id || '');
    if (!isSnowflake(key)) return err('Hibás Discord ID.');
    if (!isManager(g.session) && g.session.discordId && key === g.session.discordId) return err('Magadnak nem adhatsz figyelmeztetést.');
    const acc = await roleOfDiscord(key);
    if (acc && !canManage(g.session, acc.role)) return err('Nincs jogosultságod ehhez a fiókhoz.', 403);
    const { data: st } = await db.from('staff').select('name').eq('discord_id', key).maybeSingle();
    name = clip(st?.name || b.name, 64) || null;
    target = { discord_id: key, display_name: name || key, username: null };
  } else {
    key = String(b.username || '').toLowerCase();
    const { data: acc } = await db.from('admins').select('username,role,discord_id,display_name').eq('username', key).maybeSingle();
    if (!acc) return err('Nincs ilyen fiók.', 404);
    if (!canManage(g.session, acc.role)) return err('Nincs jogosultságod ehhez a fiókhoz.', 403);
    if (!isManager(g.session) && key === g.session.username) return err('Magadnak nem adhatsz figyelmeztetést.');
    target = acc;
  }

  let n = 0, expires = null;
  if (kind === 'warn') {
    const c = await activeCount(db, scope, key);
    if (c.error) return err(MISSING.includes(String(c.error.code)) ? MISSING_MSG : 'Adatbázis hiba.', 500);
    n = c.count + 1;
    expires = new Date(); expires.setUTCMonth(expires.getUTCMonth() + months);
  }
  const issuer = g.session.displayName || g.session.username;
  const row = { [scope.key]: key, kind, reason, suggestion: suggestion || null, issued_by: issuer, expires_at: expires ? expires.toISOString() : null };
  if (tester) row.name = name;
  const { error } = await db.from(scope.table).insert(row);
  if (error) { console.error(error); return err(MISSING.includes(String(error.code)) ? MISSING_MSG : 'Nem sikerült elmenteni.', 500); }

  const discordError = await postToDiscord({ target, kind, n, reason, suggestion, expires, issuer });
  return NextResponse.json({ ok: true, n, max: MAX_WARNS, discord: !discordError, discordError });
}
