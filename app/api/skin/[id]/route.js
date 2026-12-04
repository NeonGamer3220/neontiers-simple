import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const ID_RE = /^[0-9a-f]{32}$/i;
const NAME_RE = /^[A-Za-z0-9_]{1,16}$/;
const TIMEOUT = 3500;
const UA = { 'User-Agent': 'NeonTiers (neontiers-web)' };

const GOOD = 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000';
const MEM_MAX = 300, MEM_TTL = 10 * 60 * 1000;
const mem = new Map();
const inflight = new Map();

async function getBuf(url) {
  try {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT), headers: UA });
    const type = res.headers.get('content-type') || '';
    if (!res.ok || !type.startsWith('image/')) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch { return null; }
}

async function fromMojang(uuid) {
  try {
    const res = await fetch(`https://sessionserver.mojang.com/session/minecraft/profile/${uuid}`, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT), headers: UA });
    if (!res.ok) return null;
    const j = await res.json();
    const prop = (j.properties || []).find((x) => x.name === 'textures');
    if (!prop) return null;
    const tex = JSON.parse(Buffer.from(prop.value, 'base64').toString('utf8'));
    const skin = tex?.textures?.SKIN;
    if (!skin?.url) return null;
    const u = new URL(skin.url);
    if (u.hostname !== 'textures.minecraft.net') return null;
    u.protocol = 'https:';
    const buf = await getBuf(u.toString());
    return buf ? { buf, model: skin.metadata?.model === 'slim' ? 'slim' : 'classic' } : null;
  } catch { return null; }
}

async function find(key) {
  if (ID_RE.test(key)) {
    const m = await fromMojang(key);
    if (m) return m;
  }
  for (const url of [`https://minotar.net/skin/${key}`, `https://crafatar.com/skins/${key}`]) {
    const buf = await getBuf(url);
    if (buf) return { buf, model: 'unknown' };
  }
  return null;
}

export async function GET(_req, { params }) {
  const { id } = await params;
  const raw = String(id || '').replace(/-/g, '');
  const key = ID_RE.test(raw) ? raw.toLowerCase() : NAME_RE.test(String(id)) ? String(id) : null;
  if (!key) return new NextResponse('Hibás azonosító.', { status: 400 });

  let hit = mem.get(key);
  if (hit && hit.exp < Date.now()) { mem.delete(key); hit = null; }
  if (!hit) {
    let p = inflight.get(key);
    if (!p) { p = find(key).finally(() => inflight.delete(key)); inflight.set(key, p); }
    const skin = await p;
    if (skin) {
      if (mem.size >= MEM_MAX) mem.delete(mem.keys().next().value);
      hit = { skin, exp: Date.now() + MEM_TTL };
      mem.set(key, hit);
    }
  }
  if (!hit) return new NextResponse('A skin most nem érhető el.', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  return new NextResponse(hit.skin.buf, { headers: { 'Content-Type': 'image/png', 'Cache-Control': GOOD, 'X-Skin-Model': hit.skin.model } });
}
