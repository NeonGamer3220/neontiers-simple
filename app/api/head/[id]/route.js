import { NextResponse, after } from 'next/server';
import { supabaseUrl } from '../../../../lib/env';

export const dynamic = 'force-dynamic';

const ID_RE = /^[0-9a-f]{32}$/i;
const NAME_RE = /^[A-Za-z0-9_]{1,16}$/;
const SIZES = { avatar: [32, 44, 64, 128, 256], body: [64, 130, 260], bust: [64, 128, 256] };
const STEVE_UUID = 'c06f89064c8a49119c29ea1dbd1aab82';
const ALEX_UUID = '6ab4317889fd490597f60f67d9d76fd9';

const MOJANG = { name: 'mojang' };
let sharpLib;
const getSharp = () => (sharpLib ||= import('sharp').then((m) => m.default || m).catch(() => null));

async function getJson(url, p) {
  await acquire(p.name);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(FETCH_TIMEOUT), headers: { 'User-Agent': 'NeonTiers (neontiers-web)' } });
    if (res.status >= 500 || res.status === 429) mark(p, false); else if (res.ok) mark(p, true);
    return res.ok ? await res.json() : null;
  } catch { mark(p, false); return null; } finally { release(p.name); }
}

const skins = new Map();
async function fetchSkin(uuid) {
  const j = await getJson(`https://sessionserver.mojang.com/session/minecraft/profile/${uuid}`, MOJANG);
  if (!j) return null;
  const prop = (j.properties || []).find((x) => x.name === 'textures');
  if (!prop) return { none: true };
  let tex;
  try { tex = JSON.parse(Buffer.from(prop.value, 'base64').toString('utf8')); } catch { return null; }
  const skin = tex?.textures?.SKIN;
  if (!skin?.url) return { none: true };
  let u;
  try { u = new URL(skin.url); } catch { return null; }
  if (u.hostname !== 'textures.minecraft.net') return null;
  u.protocol = 'https:';
  const img = await getImg(u.toString(), MOJANG);
  return img ? { buf: img.buf, slim: skin.metadata?.model === 'slim' } : null;
}
function loadSkin(uuid) {
  const hit = skins.get(uuid);
  if (hit && hit.exp > Date.now()) return hit.p;
  if (skins.size >= 300) skins.delete(skins.keys().next().value);
  const p = fetchSkin(uuid);
  const entry = { p, exp: Date.now() + 5 * 60 * 1000 };
  skins.set(uuid, entry);
  p.then((r) => { if (!r) entry.exp = Date.now() + 15 * 1000; });
  return p;
}

const opaque = async (sharp, buf) => {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 3; i < data.length; i += info.channels) if (data[i] < 255) return false;
  return true;
};

const piece = (sharp, skin, k, [l, t, w, h]) => sharp(skin).extract({ left: l * k, top: t * k, width: w * k, height: h * k }).ensureAlpha().png().toBuffer();

async function renderAvatar(sharp, skin, size) {
  const meta = await sharp(skin.buf).metadata();
  const k = meta.width / 64;
  if (!Number.isInteger(k) || k < 1 || (meta.height !== 64 * k && meta.height !== 32 * k)) return null;
  const parts = [{ input: await piece(sharp, skin.buf, k, [8, 8, 8, 8]), left: 0, top: 0 }];
  const hat = await piece(sharp, skin.buf, k, [40, 8, 8, 8]);
  if (meta.height === 64 * k || !(await opaque(sharp, hat))) parts.push({ input: hat, left: 0, top: 0 });
  const canvas = sharp({ create: { width: 8 * k, height: 8 * k, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });
  const flat = await canvas.composite(parts).png().toBuffer();
  return sharp(flat).resize(size, size, { kernel: 'nearest' }).png().toBuffer();
}

async function renderBody(sharp, skin, size, crop = false) {
  const meta = await sharp(skin.buf).metadata();
  const k = meta.width / 64;
  if (!Number.isInteger(k) || k < 1 || (meta.height !== 64 * k && meta.height !== 32 * k)) return null;
  const modern = meta.height === 64 * k;
  const aw = skin.slim ? 3 : 4;
  const P = (r) => piece(sharp, skin.buf, k, r);
  const flop = async (b) => sharp(b).flop().png().toBuffer();
  const base = [], over = [];
  const put = (list, input, x, y) => list.push({ input, left: x * k, top: y * k });

  put(base, await P([8, 8, 8, 8]), 4, 0);
  put(base, await P([20, 20, 8, 12]), 4, 8);
  const rArm = await P([44, 20, aw, 12]);
  put(base, rArm, skin.slim ? 1 : 0, 8);
  put(base, modern ? await P([36, 52, aw, 12]) : await flop(rArm), 12, 8);
  const rLeg = await P([4, 20, 4, 12]);
  put(base, rLeg, 4, 20);
  put(base, modern ? await P([20, 52, 4, 12]) : await flop(rLeg), 8, 20);

  const hat = await P([40, 8, 8, 8]);
  if (modern || !(await opaque(sharp, hat))) put(over, hat, 4, 0);
  if (modern) {
    put(over, await P([20, 36, 8, 12]), 4, 8);
    put(over, await P([44, 36, aw, 12]), skin.slim ? 1 : 0, 8);
    put(over, await P([52, 52, aw, 12]), 12, 8);
    put(over, await P([4, 36, 4, 12]), 4, 20);
    put(over, await P([4, 52, 4, 12]), 8, 20);
  }
  const canvas = sharp({ create: { width: 16 * k, height: 32 * k, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });
  const flat = await canvas.composite([...base, ...over]).png().toBuffer();
  if (crop) {
    const top = await sharp(flat).extract({ left: 0, top: 0, width: 16 * k, height: 16 * k }).png().toBuffer();
    return sharp(top).resize(size, size, { kernel: 'nearest' }).png().toBuffer();
  }
  const scale = Math.max(1, Math.round(size / 32));
  return sharp(flat).resize(16 * scale, 32 * scale, { kernel: 'nearest' }).png().toBuffer();
}

function MOJANG_PROVIDER(type) {
  return {
    name: MOJANG.name,
    render: async (key, size) => {
      if (!ID_RE.test(key)) return null;
      const sharp = await getSharp();
      if (!sharp) return null;
      try {
        const skin = await loadSkin(key);
        if (!skin || skin.none) return null;
        const buf = type === 'bust' ? await renderBody(sharp, skin, size, true) : await (type === 'body' ? renderBody : renderAvatar)(sharp, skin, size);
        return buf ? { buf, type: 'image/png', modified: null } : null;
      } catch (e) { console.error('head render:', e?.message || e); return null; }
    },
  };
}

const PROVIDERS = {
  avatar: [
    MOJANG_PROVIDER('avatar'),
    { name: 'mc-heads', defaults: ['MHF_Steve', 'MHF_Alex'], url: (k, s) => `https://mc-heads.net/avatar/${k}/${s}` },
    { name: 'minotar', defaults: ['MHF_Steve', 'MHF_Alex'], url: (k, s) => `https://minotar.net/helm/${k}/${s}.png` },
    { name: 'crafatar', defaults: [STEVE_UUID, ALEX_UUID], url: (k, s) => `https://crafatar.com/avatars/${k}?size=${s}&overlay` },
    { name: 'mineatar', defaults: [STEVE_UUID, ALEX_UUID], url: (k, s) => `https://api.mineatar.io/face/${k}?scale=${Math.max(1, Math.round(s / 8))}&overlay=true` },
  ],
  body: [
    MOJANG_PROVIDER('body'),
    { name: 'mc-heads', defaults: ['MHF_Steve', 'MHF_Alex'], url: (k, s) => `https://mc-heads.net/body/${k}/${s}` },
    { name: 'minotar', defaults: ['MHF_Steve', 'MHF_Alex'], url: (k, s) => `https://minotar.net/armor/body/${k}/${s}.png` },
    { name: 'crafatar', defaults: [STEVE_UUID, ALEX_UUID], url: (k, s) => `https://crafatar.com/renders/body/${k}?scale=${Math.max(1, Math.round(s / 32))}&overlay` },
  ],
  bust: [
    MOJANG_PROVIDER('bust'),
    { name: 'minotar-bust', defaults: ['MHF_Steve', 'MHF_Alex'], url: (k, s) => `https://minotar.net/armor/bust/${k}/${s}.png` },
  ],
};

const GOOD = 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000';
const SHORT = 'public, max-age=60, s-maxage=60';

const PER_PROVIDER = 4;
const gates = new Map();
const acquire = (name) => {
  const g = gates.get(name) || gates.set(name, { active: 0, waiting: [] }).get(name);
  return g.active < PER_PROVIDER ? (g.active++, Promise.resolve()) : new Promise((res) => g.waiting.push(res));
};
const release = (name) => { const g = gates.get(name); const next = g.waiting.shift(); if (next) next(); else g.active--; };

const health = new Map();
const isDown = (p) => (health.get(p.name)?.until || 0) > Date.now();
function mark(p, ok) {
  const h = health.get(p.name) || { fails: 0, until: 0 };
  if (ok) { h.fails = 0; h.until = 0; } else if (++h.fails >= 3) { h.until = Date.now() + 60 * 1000; h.fails = 0; }
  health.set(p.name, h);
}

const FETCH_TIMEOUT = 3000;

async function getImg(url, p = null) {
  if (p) await acquire(p.name);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(FETCH_TIMEOUT), headers: { 'User-Agent': 'NeonTiers (neontiers-web)' } });
    const type = res.headers.get('content-type') || '';
    if (p) { if (res.status >= 500 || res.status === 429) mark(p, false); else if (res.ok) mark(p, true); }
    if (!res.ok || !type.startsWith('image/')) return null;
    return { buf: Buffer.from(await res.arrayBuffer()), type, modified: res.headers.get('last-modified') };
  } catch { if (p) mark(p, false); return null; } finally { if (p) release(p.name); }
}

const baselines = new Map();
function defaultsOf(p, type, size) {
  const k = `${p.name}:${type}:${size}`;
  if (!baselines.has(k)) {
    baselines.set(k, Promise.all(p.defaults.map((d) => getImg(p.url(d, size), p))).then((r) => {
      const imgs = r.filter(Boolean);
      if (!imgs.length) baselines.delete(k);
      return imgs;
    }));
  }
  return baselines.get(k);
}

const MEM_MAX = 1500, MEM_TTL = 10 * 60 * 1000;
const mem = new Map();
const remember = (k, img, good) => {
  if (mem.size >= MEM_MAX) mem.delete(mem.keys().next().value);
  mem.set(k, { img, good, exp: Date.now() + (good ? MEM_TTL : 30 * 1000) });
};

async function attempt(p, key, type, size) {
  if (p.render) { const img = await p.render(key, size); return img ? { ok: true, img } : { ok: false }; }
  const [img, defs] = await Promise.all([getImg(p.url(key, size), p), defaultsOf(p, type, size)]);
  if (!img) return { ok: false };
  if (defs.some((d) => img.buf.equals(d.buf))) return { ok: false, fallback: img };
  return { ok: true, img };
}

const HEDGE_MS = 700;
function resolveHead(type, key, size) {
  const all = PROVIDERS[type];
  const live = all.filter((p) => !isDown(p));
  const providers = live.length ? live : all;
  return new Promise((resolve) => {
    let next = 0, settled = 0, fallback = null, timer = null, done = false;
    const finish = (v) => { if (done) return; done = true; clearTimeout(timer); resolve(v); };
    const launch = () => {
      clearTimeout(timer);
      if (done || next >= providers.length) return;
      const p = providers[next++];
      if (next < providers.length) timer = setTimeout(launch, HEDGE_MS);
      attempt(p, key, type, size).then((r) => {
        settled++;
        if (r.ok) return finish({ img: r.img, good: true });
        if (r.fallback) fallback = fallback || r.fallback;
        if (settled === providers.length) return finish({ img: fallback, good: false });
        launch();
      });
    };
    launch();
  });
}

const BUCKET = 'heads';
const STORE_FRESH_MS = 7 * 24 * 3600 * 1000;
const storeOn = () => Boolean(supabaseUrl() && process.env.SUPABASE_SERVICE_KEY);
const storePath = (type, key, size) => `${type}/${key}-${size}.png`;

async function readStored(type, key, size) {
  if (!storeOn() || !ID_RE.test(key)) return null;
  const img = await getImg(`${supabaseUrl()}/storage/v1/object/public/${BUCKET}/${storePath(type, key, size)}`);
  if (!img) return null;
  const age = img.modified ? Date.now() - new Date(img.modified).getTime() : Infinity;
  return { img, fresh: age < STORE_FRESH_MS };
}

async function writeStored(type, key, size, img) {
  try {
    const k = process.env.SUPABASE_SERVICE_KEY;
    await fetch(`${supabaseUrl()}/storage/v1/object/${BUCKET}/${storePath(type, key, size)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${k}`, apikey: k, 'Content-Type': img.type || 'image/png', 'x-upsert': 'true', 'Cache-Control': 'max-age=604800' },
      body: img.buf,
      signal: AbortSignal.timeout(5000),
    });
  } catch {}
}

const send = (img, cache) => new NextResponse(img.buf, { headers: { 'Content-Type': img.type, 'Cache-Control': cache } });

const inflight = new Map();

async function refreshStored(type, key, size) {
  const r = await resolveHead(type, key, size);
  if (r.good && r.img) await writeStored(type, key, size, r.img);
}

async function findHead(mk, type, key, size) {
  const stored = await readStored(type, key, size);
  if (stored) {
    remember(mk, stored.img, true);
    if (!stored.fresh) after(() => refreshStored(type, key, size));
    return { img: stored.img, good: true };
  }
  const r = await resolveHead(type, key, size);
  if (r.good && r.img) {
    remember(mk, r.img, true);
    if (storeOn() && ID_RE.test(key)) after(() => writeStored(type, key, size, r.img));
    return { img: r.img, good: true };
  }
  if (r.img) { remember(mk, r.img, false); return { img: r.img, good: false }; }
  return null;
}

export async function GET(req, { params }) {
  const { id } = await params;
  const q = new URL(req.url).searchParams;
  const type = q.get('t') === 'body' ? 'body' : q.get('t') === 'bust' ? 'bust' : 'avatar';
  const raw = String(id || '').replace(/-/g, '');
  const key = ID_RE.test(raw) ? raw.toLowerCase() : NAME_RE.test(String(id)) ? String(id) : null;
  if (!key) return new NextResponse('Hibás azonosító.', { status: 400 });
  const want = Number(q.get('s')) || 64;
  const size = SIZES[type].reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));

  const mk = `${type}:${key}:${size}`;
  let hit = mem.get(mk);
  if (hit && hit.exp < Date.now()) { mem.delete(mk); hit = null; }
  if (!hit) {
    let p = inflight.get(mk);
    if (!p) {
      p = findHead(mk, type, key, size).finally(() => inflight.delete(mk));
      inflight.set(mk, p);
    }
    hit = await p;
  }
  const allowSteve = q.get('f') === '1';
  if (hit && (hit.good || allowSteve)) return send(hit.img, hit.good ? GOOD : SHORT);
  if (!allowSteve) return new NextResponse('A fej most nem érhető el.', { status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '2' } });
  return NextResponse.redirect(type === 'bust' ? `https://minotar.net/armor/bust/MHF_Steve/${size}.png` : `https://mc-heads.net/${type}/MHF_Steve/${size}`, { status: 307, headers: { 'Cache-Control': 'no-store' } });
}
