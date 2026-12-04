export const api = async (url, opts) => {
  const r = await fetch(url, { cache: 'no-store', ...opts });
  if (r.status === 401) { window.location.reload(); return { ok: false, error: 'A munkamenet lejárt.' }; }
  const j = await r.json().catch(() => ({}));
  return r.ok ? { ok: true, ...j } : { ok: false, error: j.error || 'Hiba történt.' };
};
export const post = (body) => api('/api/admin/tournaments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
export const fmt = (iso) => (iso ? new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'short', timeStyle: 'short' }) : '');
