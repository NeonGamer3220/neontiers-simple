export function headUrl(id, size = 64, type = 'avatar') {
  const raw = String(id || '').replace(/-/g, '');
  const key = headKey(id);
  return `https://mc-heads.net/${type === 'body' ? 'body' : 'avatar'}/${key}/${size}`;
}

export function headKey(id) {
  const str = String(id || '');
  const raw = str.replace(/-/g, '');
  if (/^[0-9a-f]{32}$/i.test(raw)) return raw.toLowerCase();
  // Importált (még fel nem oldott) UUID: 'pending-neon-<név>' -> a névből kérjük a fejet, 'pending-<discord_id>' -> Steve
  const m = /^pending-neon-([A-Za-z0-9_]{1,16})$/.exec(str);
  if (m) return encodeURIComponent(m[1]);
  if (str.startsWith('pending-')) return 'MHF_Steve';
  return encodeURIComponent(str || 'MHF_Steve');
}

export function bustUrl(id, size = 128) {
  return `/api/head/${headKey(id)}?t=bust&s=${size}`;
}
export const bustFallbackUrl = (id, size = 128) => `https://minotar.net/armor/bust/${headKey(id)}/${size}.png`;
