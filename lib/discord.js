import { GAMEMODES } from './tiers';

const API = () => process.env.DISCORD_API_BASE || 'https://discord.com/api/v10';
export const guildId = () => process.env.DISCORD_GUILD_ID || '';
export const isSnowflake = (s) => /^\d{5,25}$/.test(String(s));
export const discordConfigured = () => Boolean(process.env.DISCORD_BOT_TOKEN && isSnowflake(guildId()));

export async function dc(method, path, reason, body) {
  const headers = { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}`, 'User-Agent': 'NeonTiersAdmin (neontiers-web, 1.0)' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (reason) headers['X-Audit-Log-Reason'] = encodeURIComponent(reason).slice(0, 500);
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${API()}${path}`, { method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}), cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (res.status === 429 && attempt === 0) {
      const j = await res.json().catch(() => ({}));
      await new Promise((r) => setTimeout(r, Math.min(Number(j.retry_after) || 1, 3) * 1000));
      continue;
    }
    return { status: res.status, data: res.status === 204 ? null : await res.json().catch(() => null) };
  }
}

export async function testerRoleIds(db) {
  const { data } = await db.from('bot_settings').select('key,value').like('key', 'tester:%');
  const saved = new Map((data || []).map((r) => [r.key.slice('tester:'.length), r.value]));
  return Object.fromEntries(GAMEMODES.map((g) => {
    const v = process.env[`TESTER_ROLE_${g.label.toUpperCase()}`] || saved.get(g.label) || null;
    return [g.label, v && isSnowflake(v) ? String(v) : null];
  }));
}

export function mapMember(m, roles) {
  const u = m.user || {};
  const id = String(u.id || '');
  const avatar = u.avatar
    ? `https://cdn.discordapp.com/avatars/${id}/${u.avatar}.png?size=64`
    : `https://cdn.discordapp.com/embed/avatars/${id ? Number((BigInt(id) >> BigInt(22)) % BigInt(6)) : 0}.png`;
  const has = new Set(m.roles || []);
  return {
    id, avatar, inGuild: true,
    name: m.nick || u.global_name || u.username || id,
    modes: Object.fromEntries(GAMEMODES.map((g) => [g.label, Boolean(roles[g.label] && has.has(roles[g.label]))])),
  };
}

export async function mapPool(items, size, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}
