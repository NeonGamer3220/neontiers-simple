export async function postPanel(body) {
  const r = await fetch('/api/admin/panel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { window.location.reload(); return { ok: false, error: 'A munkamenet lejárt.' }; }
  return r.ok ? { ok: true, data: j } : { ok: false, error: j.error || 'Hiba történt.' };
}
