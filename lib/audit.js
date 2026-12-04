const MISSING = ['PGRST205', '42P01'];

export async function logAudit(db, actor, cat, action, data = {}) {
  try {
    const { error } = await db.from('audit_log').insert({ actor: String(actor || 'Ismeretlen').slice(0, 80), cat, action, data });
    if (error && !MISSING.includes(String(error.code))) console.error('audit_log:', error.message);
  } catch (e) {
    console.error('audit_log:', e?.message || e);
  }
}
