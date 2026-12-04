import { NextResponse } from 'next/server';
import { adminDb, canControl, getSession } from '../../../../lib/admin';
import { logAudit } from '../../../../lib/audit';
import { invalidate } from '../../../../lib/cache';
import { clearReauth, verifyReauth } from '../../../../lib/reauth';
import { logPanel } from '../../../../lib/settings';
import { applyRollback, parseRange, planRollback } from '../../../../lib/tierRollback';

export const dynamic = 'force-dynamic';
const err = (error, status = 400) => NextResponse.json({ error }, { status });
const MISSING = ['PGRST205', '42P01'];
const fmt = (iso) => new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'short', timeStyle: 'short' });

export async function POST(req) {
  const s = await getSession();
  if (!s) return err('Nincs jogosultság.', 401);
  if (!canControl(s)) return err('A tier visszaállítást csak manager végezheti.', 403);
  const b = await req.json().catch(() => null);
  if (!b || !['preview', 'apply'].includes(b.action)) return err('Hibás kérés.');
  const range = parseRange(b);
  if (range.error) return err(range.error);
  const db = adminDb();

  let plan;
  try { plan = await planRollback(db, range); } catch (e) {
    console.error('tier rollback plan:', e?.message || e);
    return err(MISSING.includes(String(e?.code)) ? 'Hiányzik egy adatbázis tábla.' : 'Adatbázis hiba az előnézetnél.', 500);
  }
  if (b.action === 'preview') return NextResponse.json({ ok: true, ...plan, rows: plan.rows.slice(0, 400), truncated: plan.rows.length > 400 });

  // A szerver újraszámolja a tervet (a kliens adatának nem hiszünk), és érzékeny műveletként megerősítést kér.
  if (!plan.summary.willApply) return err('Nincs visszaállítható tier ebben a tartományban.');
  const v = await verifyReauth(req, s, b.confirm);
  if (!v.ok) return err(v.error, v.status);

  const who = s.discordId || 'web-admin';
  const res = await applyRollback(db, plan, who);
  if (res.error) return err(res.error);

  const me = s.displayName || s.username;
  const scope = `${fmt(range.from)} – ${fmt(range.to)}${range.gamemode ? ` · ${range.gamemode}` : ' · minden játékmód'}`;
  await logPanel(db, me, 'tier_rollback', `${scope}: ${res.done} tier visszaállítva${res.removed ? ` (${res.removed} eltávolítva)` : ''}${res.failed ? `, ${res.failed} sikertelen` : ''}`);
  await logAudit(db, me, 'tier_visszaallitas', 'rollback', {
    from: range.from, to: range.to, gamemode: range.gamemode, done: res.done, failed: res.failed,
    items: plan.rows.filter((r) => r.apply).slice(0, 5000).map((r) => ({ discord_id: r.discord_id, name: r.name, gamemode: r.gamemode, from: r.current, to: r.target })),
  });
  invalidate('logs:'); invalidate('staffWork');
  const out = NextResponse.json({ ok: true, ...res });
  return v.clear ? clearReauth(out) : out;
}
