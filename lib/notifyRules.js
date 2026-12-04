
export const BULK = { windowMs: 10 * 60000, tiers: 12, bans: 5, deletes: 5 };

export function burst(times, n, windowMs) {
  const t = times.map((x) => (typeof x === 'number' ? x : Date.parse(x))).filter(Number.isFinite).sort((a, b) => a - b);
  for (let i = 0, j = 0; j < t.length; j++) {
    while (t[j] - t[i] > windowMs) i++;
    if (j - i + 1 >= n) return { start: t[i], at: t[j], count: j - i + 1 };
  }
  return null;
}

export const SECURITY_AUDIT = {
  acc_password: ['Staff jelszó módosítva', (d) => `Fiók: ${d.target || '?'}`],
  acc_passkeys: ['Staff passkey-ek törölve (fiók-visszaállítás)', (d) => `Fiók: ${d.target || '?'}`],
  acc_passkey_add: ['Új passkey regisztrálva', (d) => d.target || ''],
  acc_passkey_remove: ['Passkey törölve', (d) => `Fiók: ${d.target || '?'}`],
  acc_totp_add: ['6 jegyű kód (TOTP) beállítva', (d) => d.target || ''],
  acc_totp_remove: ['6 jegyű kód (TOTP) törölve', (d) => `Fiók: ${d.target || '?'}`],
  acc_unlink: ['Staff Minecraft összekötés bontva', (d) => `Fiók: ${d.target || '?'}`],
  acc_self_delete: ['Staff fiók saját törlése', (d) => `Fiók: ${d.target || '?'}`],
};

export const SECURITY_ALERTS = {
  brute_ip: 'Sok sikertelen belépés (jelszó-találgatás gyanú)',
  shared_account: 'Egy fiók több különböző IP-ről lépett be',
  alt_accounts: 'Több fiók ugyanarról az IP-ről lépett be',
};

export const alertText = (kind, key) => {
  const [a, b] = String(key).split('|');
  if (kind === 'brute_ip') return `IP-cím: ${key}`;
  if (kind === 'alt_accounts') return `IP-cím: ${a} · fiókok: ${(b || '?').split(',').join(', ')}`;
  return `Fiók: ${a} · ${b || '?'} különböző IP (24 óra)`;
};

export function bulkItems(kind, byActor, { n, label, href = '/admin/logok', windowMs = BULK.windowMs }) {
  const out = [];
  for (const [actor, times] of Object.entries(byActor)) {
    const b = burst(times, n, windowMs);
    if (!b) continue;
    out.push({ id: `b${kind}:${actor}:${b.start}`, kind: 'bulk', at: new Date(b.at).toISOString(), title: `Tömeges művelet: ${label}`, text: `${actor} · ${b.count} db ${Math.round(windowMs / 60000)} percen belül`, href });
  }
  return out;
}
