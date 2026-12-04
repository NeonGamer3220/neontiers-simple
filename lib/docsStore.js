const MISSING = ['PGRST205', '42P01'];

export async function loadDocOverrides(db) {
  const r = await db.from('staff_docs').select('slug,body,updated_at,updated_by');
  if (r.error) {
    if (!MISSING.includes(String(r.error.code))) console.error('staff_docs:', r.error.message);
    return { map: new Map(), missing: MISSING.includes(String(r.error.code)), failed: !MISSING.includes(String(r.error.code)) };
  }
  return { map: new Map((r.data || []).map((x) => [x.slug, x])), missing: false, failed: false };
}

export async function loadDocOverride(db, slug) {
  const r = await db.from('staff_docs').select('slug,body,updated_at,updated_by').eq('slug', slug).maybeSingle();
  if (r.error) { if (!MISSING.includes(String(r.error.code))) console.error('staff_docs:', r.error.message); return null; }
  return r.data || null;
}
