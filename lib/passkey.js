import crypto from 'node:crypto';

export const PK_PENDING = 'lt_pk2';
export const PK_CHALLENGE = 'lt_pkch';
export const PK_TTL = 5 * 60;
export const RP_NAME = 'NeonTiers Admin';
export const PK_ALGS = [-7, -8, -257];
export const pkCookieOpts = { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: PK_TTL };

export const b64u = (buf) => Buffer.from(buf).toString('base64url');
export const unb64u = (s) => Buffer.from(String(s ?? ''), 'base64url');
const sha256 = (b) => crypto.createHash('sha256').update(b).digest();

const mac = (body) => crypto.createHmac('sha256', process.env.ADMIN_SESSION_SECRET || '').update(`passkey:${body}`).digest('base64url');
export function seal(obj, ttlSec = PK_TTL) {
  const body = b64u(JSON.stringify({ ...obj, exp: Date.now() + ttlSec * 1000 }));
  return `${body}.${mac(body)}`;
}
export function unseal(token) {
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig) return null;
  const a = Buffer.from(sig), b = Buffer.from(mac(body));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const o = JSON.parse(unb64u(body).toString('utf8'));
    return o && o.exp > Date.now() ? o : null;
  } catch { return null; }
}
export const newChallenge = () => b64u(crypto.randomBytes(32));

const isIp = (h) => /^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(':');
export function rpInfo(req) {
  const envOrigins = (process.env.WEBAUTHN_ORIGIN || '').split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean);
  let origin, rpId;
  if (envOrigins.length) {
    origin = envOrigins[0];
    rpId = (process.env.WEBAUTHN_RP_ID || new URL(origin).host.replace(/:\d+$/, '')).trim();
  } else {
    const host = String(req.headers.get('x-forwarded-host') || req.headers.get('host') || '').split(',')[0].trim();
    const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
    const proto = String(req.headers.get('x-forwarded-proto') || (local ? 'http' : 'https')).split(',')[0].trim();
    origin = `${proto}://${host}`;
    rpId = (process.env.WEBAUTHN_RP_ID || host.replace(/:\d+$/, '')).trim();
  }
  const origins = new Set([origin, ...envOrigins]);
  if (rpId.includes('.') && !isIp(rpId)) {
    const base = rpId.replace(/^www\./, '');
    origins.add(`https://${base}`); origins.add(`https://www.${base}`);
  }
  return { origin, origins: [...origins], rpId };
}

const fail = (m) => { throw new Error(m); };

function checkClientData(b64, { type, challenge, origin, origins }) {
  const raw = unb64u(b64);
  let cd;
  try { cd = JSON.parse(raw.toString('utf8')); } catch { fail('clientData'); }
  if (cd.type !== type) fail('type');
  if (cd.challenge !== challenge) fail('challenge');
  if (!(Array.isArray(origins) && origins.length ? origins : [origin]).includes(cd.origin)) fail('origin');
  if (cd.crossOrigin === true) fail('crossOrigin');
  return raw;
}

export function parseAuthData(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 37) fail('authData');
  const flags = buf[32];
  const out = { rpIdHash: buf.subarray(0, 32), flags, up: !!(flags & 0x01), uv: !!(flags & 0x04), be: !!(flags & 0x08), bs: !!(flags & 0x10), at: !!(flags & 0x40), counter: buf.readUInt32BE(33), credentialId: null };
  if (out.at) {
    if (buf.length < 55) fail('authData');
    const len = buf.readUInt16BE(53);
    if (buf.length < 55 + len) fail('authData');
    out.credentialId = buf.subarray(55, 55 + len);
  }
  return out;
}

function checkAuthData(ad, rpId) {
  if (!crypto.timingSafeEqual(ad.rpIdHash, sha256(Buffer.from(rpId)))) fail('rpId');
  if (!ad.up) fail('user presence');
  if (!ad.uv) fail('user verification');
}

function loadKey(spkiB64, alg) {
  if (!PK_ALGS.includes(alg)) fail('alg');
  const key = crypto.createPublicKey({ key: unb64u(spkiB64), format: 'der', type: 'spki' });
  const t = key.asymmetricKeyType;
  if (alg === -7 && !(t === 'ec' && key.asymmetricKeyDetails?.namedCurve === 'prime256v1')) fail('key');
  if (alg === -8 && t !== 'ed25519') fail('key');
  if (alg === -257 && t !== 'rsa') fail('key');
  return key;
}

function sigOk(alg, key, data, sig) {
  if (alg === -7) return crypto.verify('sha256', data, { key, dsaEncoding: 'der' }, sig);
  if (alg === -257) return crypto.verify('sha256', data, key, sig);
  if (alg === -8) return crypto.verify(null, data, key, sig);
  return false;
}

export function verifyRegistration({ id, clientDataJSON, authenticatorData, publicKey, alg }, { challenge, origin, origins, rpId }) {
  checkClientData(clientDataJSON, { type: 'webauthn.create', challenge, origin, origins });
  const ad = parseAuthData(unb64u(authenticatorData));
  checkAuthData(ad, rpId);
  const credId = unb64u(id);
  if (!ad.at || !ad.credentialId || credId.length < 16 || credId.length > 1023 || !ad.credentialId.equals(credId)) fail('credential');
  loadKey(publicKey, alg);
  return { credentialId: b64u(credId), publicKey: String(publicKey), alg, counter: ad.counter, backupEligible: ad.be };
}

export function verifyAssertion({ clientDataJSON, authenticatorData, signature }, cred, { challenge, origin, origins, rpId }) {
  const cd = checkClientData(clientDataJSON, { type: 'webauthn.get', challenge, origin, origins });
  const adBuf = unb64u(authenticatorData);
  const ad = parseAuthData(adBuf);
  checkAuthData(ad, rpId);
  const key = loadKey(cred.public_key, Number(cred.alg));
  if (!sigOk(Number(cred.alg), key, Buffer.concat([adBuf, sha256(cd)]), unb64u(signature))) fail('signature');
  const prev = Number(cred.counter) || 0;
  if ((ad.counter !== 0 || prev !== 0) && ad.counter <= prev) fail('counter');
  return { newCounter: ad.counter };
}
