import { botSetting } from './botSettings';
import { dc, discordConfigured, guildId, isSnowflake } from './discord';
import { diffRoles } from './permissions';
import { recordJob } from './systemEvents';

const MAP = { regulator: 'role:regulator', moderator: 'role:moderator', admin: 'role:admin' };
const ENV = { regulator: 'DISCORD_ROLE_REGULATOR', moderator: 'DISCORD_ROLE_MODERATOR', admin: 'DISCORD_ROLE_ADMIN' };

async function roleId(role) {
  const env = process.env[ENV[role]];
  if (env && isSnowflake(env)) return env;
  const v = await botSetting(MAP[role]);
  return v && isSnowflake(v) ? v : null;
}

export async function syncDiscordRoles(args) {
  const out = await runSync(args);
  const { add, remove } = diffRoles(args.before || [], args.after || []);
  if (add.length || remove.length) await recordJob('discord_sync', { ok: !out.note, message: out.note || `${add.length + remove.length} rang szinkronizálva`, label: 'Discord rang szinkron' });
  return out;
}

async function runSync({ discordId, before = [], after = [], by = 'weboldal' }) {
  const { add, remove } = diffRoles(before, after);
  if (!add.length && !remove.length) return { note: null };
  if (!discordId || !isSnowflake(discordId)) return { note: 'A Discord rangok nem szinkronizálódtak: a fiókhoz nincs Discord ID.' };
  if (!discordConfigured()) return { note: 'A Discord rangok nem szinkronizálódtak: a Discord kapcsolat nincs beállítva.' };
  try {
    const mem = await dc('GET', `/guilds/${guildId()}/members/${discordId}`);
    if (mem.status === 404) return { note: 'A Discord rangok nem szinkronizálódtak: a felhasználó nincs a Discord szerveren.' };
    if (mem.status !== 200) return { note: `A Discord rangok nem szinkronizálódtak (Discord hiba: ${mem.status}).` };
    const problems = [];
    for (const [list, method] of [[add, 'PUT'], [remove, 'DELETE']]) {
      for (const role of list) {
        const id = await roleId(role);
        if (!id) { problems.push(`${role}: nincs mentett Discord rang (futtasd a /setup parancsot)`); continue; }
        const r = await dc(method, `/guilds/${guildId()}/members/${discordId}/roles/${id}`, `NeonTiers weboldal: ${by} ${method === 'PUT' ? 'megadta' : 'elvette'} (${role})`);
        if (r.status !== 204) problems.push(`${role}: Discord hiba ${r.status}${r.status === 403 ? ' (a bot rangja legyen a rang fölött)' : ''}`);
      }
    }
    return { note: problems.length ? `Discord rang szinkron hiba: ${problems.join('; ')}.` : null };
  } catch (e) {
    console.error('discordSync:', e?.message || e);
    return { note: 'A Discord rangok nem szinkronizálódtak (a Discord nem érhető el).' };
  }
}
