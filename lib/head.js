export function headUrl(id, size = 64, type = 'avatar') {
  const raw = String(id || '').replace(/-/g, '');
  const key = /^[0-9a-f]{32}$/i.test(raw) ? raw.toLowerCase() : encodeURIComponent(String(id || '') || 'MHF_Steve');
  return `https://mc-heads.net/${type === 'body' ? 'body' : 'avatar'}/${key}/${size}`;
}

export function headKey(id) {
  const raw = String(id || '').replace(/-/g, '');
  return /^[0-9a-f]{32}$/i.test(raw) ? raw.toLowerCase() : encodeURIComponent(String(id || '') || 'MHF_Steve');
}

export function bustUrl(id, size = 128) {
  return `/api/head/${headKey(id)}?t=bust&s=${size}`;
}
export const bustFallbackUrl = (id, size = 128) => `https://minotar.net/armor/bust/${headKey(id)}/${size}.png`;
