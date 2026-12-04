import { adminConfigured, adminDb } from './admin';

const MISSING = ['PGRST205', '42P01'];
let last = 0, hourStart = 0, hourCount = 0, busy = false;
const MIN_GAP_MS = 1500;
const MAX_PER_HOUR = 200;

const clean = (s) => String(s ?? '').replace(/https?:\/\/\S+/g, '<url>').replace(/\b[A-Za-z0-9_\-.]{32,}\b/g, '<rejtett>').slice(0, 300);

export async function noteServerError(message, data = {}) {
  if (busy || !adminConfigured()) return;
  const now = Date.now();
  if (now - last < MIN_GAP_MS) return;
  if (now - hourStart > 3600e3) { hourStart = now; hourCount = 0; }
  if (hourCount >= MAX_PER_HOUR) return;
  last = now; hourCount += 1; busy = true;
  try {
    const { error } = await adminDb().from('system_events').insert({ service: 'web', kind: 'server_error', message: clean(message), data });
    if (error && !MISSING.includes(String(error.code))) process.stderr.write(`system_events: ${error.message}\n`);
  } catch {} finally { busy = false; }
}

export async function recordJob(job, { ok = true, message = null, every_min, label, data } = {}) {
  if (!adminConfigured()) return false;
  try {
    const db = adminDb();
    const now = new Date().toISOString();
    const row = { job, status: ok ? 'ok' : 'fail', last_run_at: now, message: message ? clean(message) : null };
    if (ok) row.last_ok_at = now;
    if (every_min !== undefined) row.every_min = every_min;
    if (label) row.label = label;
    if (data) row.data = data;
    const { error } = await db.from('system_jobs').upsert(row, { onConflict: 'job' });
    if (error) { if (!MISSING.includes(String(error.code))) process.stderr.write(`system_jobs: ${error.message}\n`); return false; }
    return true;
  } catch { return false; }
}
