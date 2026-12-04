import crypto from 'node:crypto';

// 6 jegyű, 30 mp-es időalapú kód (RFC 6238, SHA-1): minden hitelesítő app (Google/Microsoft Authenticator, Authy, 1Password, Aegis...) támogatja.
export const TOTP_ISSUER = 'NeonTiers Admin';
const STEP = 30;
const DIGITS = 6;
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export const newSecret = () => {
  const buf = crypto.randomBytes(20);
  let bits = '';
  for (const b of buf) bits += b.toString(2).padStart(8, '0');
  let out = '';
  for (let i = 0; i < bits.length; i += 5) out += ALPHA[parseInt(bits.slice(i, i + 5), 2)];
  return out;
};

const fromBase32 = (s) => {
  let bits = '';
  for (const c of String(s).replace(/=+$/, '')) {
    const i = ALPHA.indexOf(c);
    if (i < 0) throw new Error('base32');
    bits += i.toString(2).padStart(5, '0');
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
};

const hotp = (key, counter) => {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', key).update(msg).digest();
  const o = h[h.length - 1] & 0xf;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 10 ** DIGITS).padStart(DIGITS, '0');
};

export const cleanCode = (c) => String(c ?? '').replace(/\s+/g, '');

// Visszaadja a talált időszelet számát (vagy null-t). ±1 szelet eltérést (órakülönbség) elfogad.
export function verifyTotp(secret, code, { after = 0, now = Date.now() } = {}) {
  const c = cleanCode(code);
  if (!/^\d{6}$/.test(c)) return null;
  const key = fromBase32(secret);
  const cur = Math.floor(now / 1000 / STEP);
  const want = Buffer.from(c);
  let hit = null;
  for (const d of [-1, 0, 1]) {
    const step = cur + d;
    const ok = crypto.timingSafeEqual(Buffer.from(hotp(key, step)), want);
    if (ok && step > Number(after || 0)) hit = step;
  }
  return hit;
}

export const otpauthUri = (account, secret) =>
  `otpauth://totp/${encodeURIComponent(`${TOTP_ISSUER}:${account}`)}?secret=${secret}&issuer=${encodeURIComponent(TOTP_ISSUER)}&algorithm=SHA1&digits=${DIGITS}&period=${STEP}`;

export const prettySecret = (s) => String(s).replace(/(.{4})/g, '$1 ').trim();

// A titkot titkosítva tároljuk (AES-256-GCM, kulcs: ADMIN_SESSION_SECRET-ből), hogy egy adatbázis-szivárgás ne adja ki a kódgenerátort.
const encKey = () => crypto.createHash('sha256').update(`totp-key:${process.env.ADMIN_SESSION_SECRET || ''}`).digest();
export function encryptSecret(secret) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', encKey(), iv);
  const ct = Buffer.concat([c.update(secret, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), ct].map((b) => b.toString('base64url')).join('.');
}
export function decryptSecret(stored) {
  const [iv, tag, ct] = String(stored).split('.').map((x) => Buffer.from(x, 'base64url'));
  const d = crypto.createDecipheriv('aes-256-gcm', encKey(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]).toString('utf8');
}
