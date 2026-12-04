const toB64u = (buf) => {
  const b = new Uint8Array(buf instanceof ArrayBuffer ? buf : buf.buffer ? buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) : buf);
  let s = ''; for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64u = (s) => {
  const p = String(s).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(p + '='.repeat((4 - (p.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0)).buffer;
};
const postJson = async (url, body) => {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { ok: r.ok, status: r.status, ...(await r.json().catch(() => ({}))) };
};

export const passkeySupported = () => typeof window !== 'undefined' && !!window.PublicKeyCredential && !!navigator.credentials;

export function passkeyError(e) {
  const n = e?.name;
  if (n === 'NotAllowedError' || n === 'AbortError') return 'A passkey használata megszakadt vagy lejárt az idő. Próbáld újra.';
  if (n === 'InvalidStateError') return 'Ez a passkey már regisztrálva van ezen az eszközön.';
  if (n === 'SecurityError') return 'A passkey csak biztonságos (https) kapcsolaton és a megfelelő domainen működik.';
  if (n === 'NotSupportedError') return 'Ez az eszköz / böngésző nem támogatja a kért passkey típust.';
  return e?.message || 'A passkey művelet nem sikerült.';
}

export function deviceLabel() {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/iPhone|iPad|iPod/.test(ua)) return 'Telefon (iPhone/iPad)';
  if (/Android/.test(ua)) return 'Telefon (Android)';
  if (/Windows/.test(ua)) return 'Windows gép';
  if (/Macintosh|Mac OS X/.test(ua)) return 'Mac';
  if (/Linux|X11/.test(ua)) return 'Linux gép';
  return 'Passkey';
}

export async function loginWithPasskey({ otherDevice = false } = {}) {
  if (!passkeySupported()) throw new Error('Ez a böngésző nem támogatja a passkey-t.');
  const o = await postJson('/api/admin/passkey/login/options');
  if (!o.ok) throw new Error(o.error || 'Nem sikerült elindítani a passkey ellenőrzést.');
  const cred = await navigator.credentials.get({ publicKey: {
    challenge: fromB64u(o.challenge), rpId: o.rpId, timeout: o.timeout, userVerification: o.userVerification,
    hints: otherDevice ? ['hybrid', 'security-key'] : ['client-device'],
    allowCredentials: o.allowCredentials.map((c) => ({ type: 'public-key', id: fromB64u(c.id) })),
  } });
  if (!cred) throw new Error('A passkey használata megszakadt.');
  const r = cred.response;
  const v = await postJson('/api/admin/passkey/login/verify', { id: cred.id, response: {
    clientDataJSON: toB64u(r.clientDataJSON), authenticatorData: toB64u(r.authenticatorData), signature: toB64u(r.signature),
  } });
  if (!v.ok) throw new Error(v.error || 'A passkey ellenőrzése nem sikerült.');
}

export async function registerPasskey(name, { platform = false } = {}) {
  if (!passkeySupported()) throw new Error('Ez a böngésző nem támogatja a passkey-t.');
  const o = await postJson('/api/admin/passkey/register/options', { platform });
  if (!o.ok) throw new Error(o.error || 'Nem sikerült elindítani a regisztrációt.');
  const cred = await navigator.credentials.create({ publicKey: {
    challenge: fromB64u(o.challenge), rp: o.rp, timeout: o.timeout, attestation: 'none',
    user: { id: fromB64u(o.user.id), name: o.user.name, displayName: o.user.displayName },
    pubKeyCredParams: o.pubKeyCredParams, authenticatorSelection: o.authenticatorSelection,
    excludeCredentials: o.excludeCredentials.map((c) => ({ type: 'public-key', id: fromB64u(c.id) })),
    extensions: { credProps: true },
    ...(platform ? { hints: ['client-device'] } : {}),
  } });
  if (!cred) throw new Error('A regisztráció megszakadt.');
  const r = cred.response;
  if (!r.getPublicKey || !r.getAuthenticatorData || !r.getPublicKeyAlgorithm) throw new Error('A böngésződ túl régi a passkey regisztrációhoz, frissítsd.');
  if (cred.getClientExtensionResults?.().credProps?.rk === false) throw new Error('Ez az eszköz csak eszközhöz kötött passkey-t tud létrehozni. Válaszd a telefont / jelszókezelőt (iCloud kulcstartó, Google jelszókezelő, 1Password...) vagy egy biztonsági kulcsot.');
  const pk = r.getPublicKey();
  if (!pk) throw new Error('Ez az eszköz nem adott használható kulcsot, próbálj másik passkey-t.');
  const v = await postJson('/api/admin/passkey/register/verify', {
    id: cred.id, name: name || deviceLabel(), transports: r.getTransports ? r.getTransports() : [],
    response: { clientDataJSON: toB64u(r.clientDataJSON), authenticatorData: toB64u(r.getAuthenticatorData()), publicKey: toB64u(pk), publicKeyAlgorithm: r.getPublicKeyAlgorithm() },
  });
  if (!v.ok) throw new Error(v.error || 'A passkey mentése nem sikerült.');
  return { synced: v.synced !== false, loggedIn: v.loggedIn === true };
}

// Érzékeny művelet megerősítése passkey-jel: a visszaadott érték a /api/admin/self stb. "confirm" mezőjébe megy.
export async function confirmWithPasskey() {
  if (!passkeySupported()) throw new Error('Ez a böngésző nem támogatja a passkey-t.');
  const o = await postJson('/api/admin/confirm/options');
  if (!o.ok) throw new Error(o.error || 'Nem sikerült elindítani a passkey ellenőrzést.');
  const cred = await navigator.credentials.get({ publicKey: {
    challenge: fromB64u(o.challenge), rpId: o.rpId, timeout: o.timeout, userVerification: o.userVerification,
    allowCredentials: o.allowCredentials.map((c) => ({ type: 'public-key', id: fromB64u(c.id) })),
  } });
  if (!cred) throw new Error('A passkey használata megszakadt.');
  const r = cred.response;
  return { type: 'passkey', id: cred.id, response: { clientDataJSON: toB64u(r.clientDataJSON), authenticatorData: toB64u(r.authenticatorData), signature: toB64u(r.signature) } };
}
