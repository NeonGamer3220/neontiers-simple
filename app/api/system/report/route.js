import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { adminConfigured, tooMany } from '../../../../lib/admin';
import { clientIp } from '../../../../lib/security';
import { recordJob } from '../../../../lib/systemEvents';

export const dynamic = 'force-dynamic';

const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const JOB_RE = /^[a-z0-9_]{2,40}$/;

export async function POST(req) {
  const token = process.env.SYSTEM_REPORT_TOKEN || '';
  if (token.length < 24 || !adminConfigured()) return NextResponse.json({ error: 'Nincs engedélyezve.' }, { status: 404 });
  if (tooMany(`sysreport:${clientIp(req)}`, 60)) return NextResponse.json({ error: 'Túl sok kérés.' }, { status: 429 });
  const auth = req.headers.get('authorization') || '';
  if (!auth.startsWith('Bearer ') || !safeEq(auth.slice(7), token)) return NextResponse.json({ error: 'Hibás token.' }, { status: 401 });
  const b = await req.json().catch(() => null);
  if (!b || !JOB_RE.test(String(b.job || ''))) return NextResponse.json({ error: 'Hibás feladat név (a-z, 0-9, _).' }, { status: 400 });
  const every = b.every_min === undefined || b.every_min === null ? undefined : Number(b.every_min);
  if (every !== undefined && !(Number.isInteger(every) && every >= 1 && every <= 60 * 24 * 60)) return NextResponse.json({ error: 'Hibás every_min.' }, { status: 400 });
  const ok = await recordJob(b.job, { ok: b.ok !== false, message: b.message ? String(b.message).slice(0, 300) : null, every_min: every, label: b.label ? String(b.label).slice(0, 60) : undefined });
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'Nem sikerült rögzíteni (futtattad az sql/system.sql fájlt?).' }, { status: 500 });
}
