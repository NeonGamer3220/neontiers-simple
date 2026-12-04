import { NextResponse } from 'next/server';
import { adminDb, atLeast, getSession } from '../../../../lib/admin';
import { logAudit } from '../../../../lib/audit';
import { reviewApplication, reviewOral } from '../../../../lib/aiReview';
import { REVIEWABLE, getApplication, listApplications, srcOf, tableOf } from '../../../../lib/applications';
import { createPanelAccount } from '../../../../lib/panelAccount';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const err = (error, status = 400) => NextResponse.json({ error }, { status });
const NEEDS_SQL = 'Futtasd le az sql/application_oral.sql fájlt (szóbeli / partner jelentkezés oszlopok).';

async function guard() {
  const s = await getSession();
  if (!s) return { res: err('Nincs jogosultság.', 401) };
  if (!atLeast(s, 'admin')) return { res: err('A jelentkezéseket csak manager vagy admin nézheti meg.', 403) };
  return { session: s };
}

export async function GET(req) {
  const g = await guard();
  if (g.res) return g.res;
  const db = adminDb();
  const p = new URL(req.url).searchParams;
  const id = p.get('id');
  if (id) {
    if (!/^\d{1,12}$/.test(id)) return err('Hibás azonosító.');
    let app;
    try { app = await getApplication(db, srcOf(p.get('src')), id); } catch { return err('Adatbázis hiba.', 500); }
    if (!app) return err('Nincs ilyen jelentkezés.', 404);
    return NextResponse.json({ application: app });
  }
  const out = await listApplications();
  if (out.error) return err(out.error, 500);
  return NextResponse.json({ applications: out.applications });
}

export async function POST(req) {
  const g = await guard();
  if (g.res) return g.res;
  const b = await req.json().catch(() => null);

  // Tömeges döntés a kijelölt függő jelentkezésekre (ugyanaz az üzenet mindenkinek; saját jelentkezést kihagy).
  if (b?.action === 'bulk') {
    if (!['accepted', 'rejected'].includes(b.status)) return err('Ismeretlen státusz.');
    const items = (Array.isArray(b.items) ? b.items : []).slice(0, 50).filter((x) => /^\d{1,12}$/.test(String(x?.id ?? '')));
    if (!items.length) return err('Nincs kijelölt jelentkezés.');
    const message = typeof b.message === 'string' ? b.message.trim().slice(0, 500) : '';
    const db = adminDb();
    let done = 0, skipped = 0;
    for (const it of items) {
      const src = srcOf(it.src), table = tableOf(src), id = String(it.id);
      const { data: row } = await db.from(table).select(src === 'discord' ? 'id,status,discord_id' : 'id,status').eq('id', id).maybeSingle();
      if (!row || row.status !== 'submitted' || (row.discord_id && g.session.discordId && String(row.discord_id) === String(g.session.discordId))) { skipped++; continue; }
      const patch = { status: b.status, reviewed_by: g.session.displayName, reviewed_at: new Date().toISOString(), note: null, decision_message: message || null, ...(src === 'discord' ? { notified_at: null } : {}) };
      const { error } = await db.from(table).update(patch).eq('id', id).eq('status', 'submitted');
      if (error) { console.error(error.message); skipped++; } else done++;
    }
    await logAudit(db, g.session.displayName, 'jelentkezesek', 'bulk_decision', { status: b.status, done, skipped, message });
    return NextResponse.json({ ok: true, done, skipped });
  }

  const id = String(b?.id ?? '');
  if (!/^\d{1,12}$/.test(id)) return err('Hibás kérés.');
  const src = srcOf(b.src), table = tableOf(src);
  const db = adminDb();
  const { data: row } = await db.from(table).select(src === 'discord' ? 'id,status,discord_id,discord_name,position' : 'id,status,discord_name,mc_name').eq('id', id).maybeSingle();
  if (!row || !REVIEWABLE.includes(row.status)) return err('Nincs ilyen jelentkezés.', 404);
  const isOwn = Boolean(row.discord_id && g.session.discordId && String(row.discord_id) === String(g.session.discordId));

  if (b.action === 'review') {
    let app;
    try { app = await getApplication(db, src, id); } catch { return err('Nincs ilyen jelentkezés.', 404); }
    if (!app) return err('Nincs ilyen jelentkezés.', 404);
    if (app.ai_review && !b.force) return NextResponse.json({ ok: true, score: app.ai_score, review: app.ai_review, at: app.ai_at, cached: true });
    let out;
    try { out = await reviewApplication(app); } catch (e) { return err(e.message || 'Az AI értékelés nem sikerült.', e.code === 'not_configured' ? 503 : 502); }
    const at = new Date().toISOString();
    const { error: ue } = await db.from(table).update({ ai_score: out.score, ai_review: { ...out.review, model: out.model }, ai_at: at }).eq('id', id);
    if (ue) { console.error(ue); return err('Az értékelés elkészült, de nem menthető: futtasd le az sql/application_oral.sql (és az sql/full_setup.sql) fájlt.', 500); }
    return NextResponse.json({ ok: true, score: out.score, review: { ...out.review, model: out.model }, at });
  }

  if (b.action === 'review_oral') {
    const text = typeof b.text === 'string' ? b.text.trim().slice(0, 3000) : '';
    if (text.length < 10) return err('Írj legalább néhány mondatot a szóbeliről.');
    let app;
    try { app = await getApplication(db, src, id); } catch { return err('Nincs ilyen jelentkezés.', 404); }
    if (!app) return err('Nincs ilyen jelentkezés.', 404);
    let out;
    try { out = await reviewOral(app, text); } catch (e) { return err(e.message || 'Az AI értékelés nem sikerült.', e.code === 'not_configured' ? 503 : e.code === 'no_base' ? 400 : 502); }
    const at = new Date().toISOString();
    const { error: ue } = await db.from(table).update({ oral_text: text, ai_oral_score: out.score, ai_oral_review: out.review, ai_oral_at: at }).eq('id', id);
    if (ue) { console.error(ue); return err('Az értékelés elkészült, de nem menthető: futtasd le az sql/application_oral_ai.sql fájlt.', 500); }
    await logAudit(db, g.session.displayName, 'jelentkezesek', 'oral_ai', { id, src, before: out.review.before, after: out.score });
    return NextResponse.json({ ok: true, score: out.score, review: out.review, at, text });
  }

  if (b.action === 'oral') {
    if (row.status !== 'accepted') return err('Szóbelit csak elfogadott jelentkezéshez lehet rögzíteni.');
    if (!['passed', 'failed', 'pending'].includes(b.result)) return err('Ismeretlen eredmény.');
    const note = typeof b.note === 'string' ? b.note.trim().slice(0, 500) : '';
    const patch = b.result === 'pending'
      ? { oral_status: 'pending', oral_by: null, oral_at: null, oral_note: null }
      : { oral_status: b.result, oral_by: g.session.displayName, oral_at: new Date().toISOString(), oral_note: note || null };
    let account = null;
    if (b.result === 'passed') {
      const app = await getApplication(db, src, id).catch(() => null);
      if (!app) return err('Nincs ilyen jelentkezés.', 404);
      if (g.session.discordId && String(app.discord_id || '') === String(g.session.discordId)) return err('A saját jelentkezésedhez nem rögzíthetsz szóbelit, mert az rangot adna neked. Kérj meg egy másik admint vagy managert.', 403);
      const r = await createPanelAccount(db, app, g.session);
      patch.panel_account = r.account; patch.panel_note = r.note;
      account = r;
    }
    const { error } = await db.from(table).update(patch).eq('id', id);
    if (error) { console.error(error); return err(/oral_|panel_/.test(String(error.message)) ? NEEDS_SQL : 'Nem sikerült menteni.', 500); }
    await logAudit(db, g.session.displayName, 'jelentkezesek', 'oral', { id, src, result: b.result, panel_account: account?.account || null });
    return NextResponse.json({ ok: true, oral: patch, panel: account });
  }

  if (b.action === 'delete') {
    if (g.session.role !== 'manager') return err('Jelentkezést csak manager törölhet.', 403);
    const { error } = await db.from(table).delete().eq('id', id);
    if (error) return err('Nem sikerült törölni.', 500);
    await logAudit(db, g.session.displayName, 'jelentkezesek', 'app_delete', { id, src, name: row.mc_name || row.discord_name, position: row.position || 'partner_manager', status: row.status });
    return NextResponse.json({ ok: true });
  }
  if (!REVIEWABLE.includes(b.status)) return err('Ismeretlen státusz.');
  if (isOwn && b.status !== 'submitted') return err('A saját jelentkezésedet nem bírálhatod el, kérj meg egy másik admint vagy managert.', 403);
  const note = typeof b.note === 'string' ? b.note.trim().slice(0, 500) : '';
  const message = typeof b.message === 'string' ? b.message.trim().slice(0, 500) : '';
  const changed = row.status !== b.status;
  const notify = src === 'discord';
  const resetOral = b.status === 'accepted' ? {} : { oral_status: 'pending', oral_by: null, oral_at: null, oral_note: null };
  const patch = b.status === 'submitted'
    ? { status: 'submitted', reviewed_by: null, reviewed_at: null, note: null, decision_message: null, ...(notify ? { notified_at: new Date().toISOString() } : {}) }
    : { status: b.status, reviewed_by: g.session.displayName, reviewed_at: new Date().toISOString(), note: note || null, decision_message: message || null, ...(notify && changed ? { notified_at: null } : {}) };
  let { error } = await db.from(table).update({ ...patch, ...resetOral }).eq('id', id);
  if (error && Object.keys(resetOral).length) ({ error } = await db.from(table).update(patch).eq('id', id));
  if (error) return err(/decision_message/.test(String(error.message)) ? 'Futtasd le az sql/update_decision_message.sql fájlt (decision_message oszlop).' : /partner_applications/.test(String(error.message)) || /note|status/.test(String(error.message)) ? NEEDS_SQL : 'Nem sikerült menteni.', 500);
  return NextResponse.json({ ok: true });
}
