import { dc, discordConfigured, isSnowflake } from './discord';

const OK_TTL = 10 * 60 * 1000;
const FAIL_TTL = 60 * 1000;
const cache = new Map();

export async function discordUsername(id) {
  if (!discordConfigured() || !isSnowflake(id)) return null;
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < hit.ttl) return hit.name;
  let name = null;
  try {
    const r = await dc('GET', `/users/${id}`);
    if (r.status === 200 && r.data?.username) name = String(r.data.username);
  } catch {}
  if (cache.size > 200) cache.clear();
  cache.set(id, { at: Date.now(), ttl: name ? OK_TTL : FAIL_TTL, name });
  return name;
}

export const discordUsernameFast = (id, ms = 2500) => Promise.race([discordUsername(id), new Promise((res) => setTimeout(() => res(null), ms))]);
