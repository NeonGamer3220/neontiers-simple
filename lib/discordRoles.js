import { botSettings } from './botSettings';
import { dc, discordConfigured, guildId, isSnowflake } from './discord';

export const GATE_ROLES = [
  { key: 'admin', label: 'Admin', env: 'DISCORD_LOGIN_ROLE_ADMIN', setting: 'role:admin', rank: 'Admin' },
  { key: 'regulator', label: 'Regulátor', env: 'DISCORD_LOGIN_ROLE_REGULATOR', setting: 'role:regulator', rank: 'Regulátor' },
  { key: 'moderator', label: 'Moderátor', env: 'DISCORD_LOGIN_ROLE_MODERATOR', setting: 'role:moderator', rank: 'Moderátor' },
  { key: 'tester', label: 'Teszter', env: 'DISCORD_LOGIN_ROLE_TESTER', prefix: 'tester:', rank: 'Teszter' },
];
const gateOf = (role) => GATE_ROLES.find((g) => g.key === role);

export const roleCheckOff = () => String(process.env.DISCORD_LOGIN_CHECK || '').trim().toLowerCase() === 'off';
const envIds = (env) => String(process.env[env] || '').split(',').map((s) => s.trim()).filter(isSnowflake);
async function idsOf(g) {
  const fromEnv = envIds(g.env);
  if (fromEnv.length) return fromEnv;
  const m = await botSettings();
  return (g.prefix ? [...m].filter(([k]) => k.startsWith(g.prefix)).map(([, v]) => v) : [m.get(g.setting)]).filter((v) => v && isSnowflake(v));
}

export async function roleGateStatus() {
  const ready = discordConfigured();
  const off = roleCheckOff();
  const counts = await Promise.all(GATE_ROLES.map((g) => idsOf(g)));
  return { off, ready, rows: GATE_ROLES.map((g, i) => ({ label: g.label, env: g.env, rank: g.rank, ids: counts[i].length, active: !off && ready && counts[i].length > 0 })) };
}

const OK_TTL = 60 * 1000;
const BAD_TTL = 5 * 1000;
const ERR_TTL = 10 * 1000;
const GRACE = 30 * 60 * 1000;
const STALE_OK = 60 * 1000;
const pending = new Map();
const cache = new Map();
const lastOk = new Map();
export const clearRoleCache = () => cache.clear();

const who = (role) => (role === 'admin' || role === 'coowner' ? 'egy admint' : 'a managert vagy egy admint');

async function lookup({ username, role, discordId }, need, rank) {
  if (!discordId) {
    return { ttl: BAD_TTL, res: { title: 'Nincs Discord fiók a fiókodhoz', text: `Az admin panelbe csak a(z) ${rank} rangot birtokló felhasználók léphetnek be, de a fiókodhoz nincs Discord ID rendelve, ezért nem tudjuk ellenőrizni a rangodat, és nem tudsz belépni. Kérd meg ${who(role)}, hogy adja meg a Discord ID-dat a Staff fiókok oldalon.` } };
  }
  let r;
  try { r = await dc('GET', `/guilds/${guildId()}/members/${discordId}`); } catch { r = { status: 0 }; }
  if (r.status === 200) {
    if ((r.data?.roles || []).some((id) => need.includes(String(id)))) { lastOk.set(username, Date.now()); return { ttl: OK_TTL, res: null }; }
    return { ttl: BAD_TTL, res: { title: 'Nincs meg a szükséges Discord rangod', text: `Az admin panelbe csak a(z) ${rank} rangot birtokló felhasználók léphetnek be. Neked ez a rang jelenleg nincs meg a Discordon, ezért nem tudsz belépni. Kérd meg ${who(role)}, hogy adja meg a rangot, majd próbáld újra.` } };
  }
  if (r.status === 404) {
    return { ttl: BAD_TTL, res: { title: 'Nem vagy a Discord szerveren', text: `Az admin panelbe csak a(z) ${rank} rangot birtokló felhasználók léphetnek be, te viszont jelenleg nem vagy tagja a Discord szervernek, ezért nem tudsz belépni. Lépj vissza a szerverre, és kérd meg ${who(role)}, hogy adja meg a rangot.` } };
  }
  console.error('discord rang ellenőrzés:', r.status);
  if (Date.now() - (lastOk.get(username) || 0) < GRACE) return { ttl: ERR_TTL, res: null };
  return { ttl: ERR_TTL, res: { title: 'A Discord rang ellenőrzése nem sikerült', text: 'Most nem tudtuk ellenőrizni a Discord rangodat, ezért nem tudsz belépni. Próbáld újra egy perc múlva.' } };
}

export async function discordRoleBlock({ username, role, discordId }) {
  if (roleCheckOff() || !discordConfigured()) return null;
  const gate = gateOf(role);
  if (!gate) return null;
  const need = await idsOf(gate);
  if (!need.length) return null;
  const key = `${username}|${discordId || ''}|${role}`;
  const hit = cache.get(key);
  const age = hit ? Date.now() - hit.at : Infinity;
  if (hit && age < hit.ttl) return hit.res;
  const refresh = async () => {
    const { res, ttl } = await lookup({ username, role, discordId }, need, gate.rank);
    if (cache.size > 500) cache.clear();
    cache.set(key, { at: Date.now(), ttl, res });
    return res;
  };
  // Ha a rang az utóbbi ellenőrzéskor megvolt, az oldal nem várja meg a Discord API-t: a régi (jó) eredménnyel azonnal kirajzol,
  // az ellenőrzés a háttérben megy. A rang elvesztése így legfeljebb ~2 percen belül derül ki. Elutasított/hibás állapotnál mindig vár.
  if (hit && !hit.res && age < hit.ttl + STALE_OK) {
    if (!pending.has(key)) pending.set(key, refresh().catch(() => {}).finally(() => pending.delete(key)));
    return hit.res;
  }
  return refresh();
}
