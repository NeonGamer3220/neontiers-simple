import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { adminConfigured, adminDb, tooMany } from '../../../../lib/admin';
import { reviewApplication } from '../../../../lib/aiReview';
import { getApplication } from '../../../../lib/applications';
import { clientIp } from '../../../../lib/security';

export const dynamic = 'force-dynamic';
export const maxDuration = 120; // az AI értékelés akár fél percig is tarthat

const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

// A Discord bot ezt hívja egy staff jelentkezés beküldése után, hogy az AI előértékelés (és a %) rögtön elkészüljön.
// Védelem: közös titok (BOT_API_TOKEN a weben = WEB_API_TOKEN a botban, legalább 24 karakter). Titok nélkül a végpont nem létezik.
export async function POST(req) {
  const token = process.env.BOT_API_TOKEN || '';
  if (token.length < 24 || !adminConfigured()) return NextResponse.json({ error: 'Nincs engedélyezve.' }, { status: 404 });
  if (tooMany(`botai:${clientIp(req)}`, 30)) return NextResponse.json({ error: 'Túl sok kérés.' }, { status: 429 });
  const auth = req.headers.get('authorization') || '';
  if (!auth.startsWith('Bearer ') || !safeEq(auth.slice(7), token)) return NextResponse.json({ error: 'Hibás token.' }, { status: 401 });

  const b = await req.json().catch(() => null);
  const id = String(b?.id ?? '');
  if (!/^\d{1,12}$/.test(id)) return NextResponse.json({ error: 'Hibás kérés.' }, { status: 400 });

  const db = adminDb();
  let app;
  try { app = await getApplication(db, 'discord', id); } catch { return NextResponse.json({ error: 'Adatbázis hiba.' }, { status: 500 }); }
  if (!app) return NextResponse.json({ error: 'Nincs ilyen jelentkezés.' }, { status: 404 });
  if (app.status !== 'submitted') return NextResponse.json({ error: 'Ez a jelentkezés már nem függő.' }, { status: 409 });
  if (app.ai_review) return NextResponse.json({ ok: true, score: app.ai_score, cached: true }); // ismételt hívás nem költ újabb AI kérést

  let out;
  try { out = await reviewApplication(app); } catch (e) {
    console.error('bot ai-review:', e?.message || e);
    return NextResponse.json({ error: e?.message || 'Az AI értékelés nem sikerült.' }, { status: e?.code === 'not_configured' ? 503 : 502 });
  }
  const { error } = await db.from('applications').update({ ai_score: out.score, ai_review: { ...out.review, model: out.model }, ai_at: new Date().toISOString() }).eq('id', id);
  if (error) { console.error('bot ai-review mentés:', error); return NextResponse.json({ error: 'Az értékelés elkészült, de nem menthető.' }, { status: 500 }); }
  return NextResponse.json({ ok: true, score: out.score });
}
