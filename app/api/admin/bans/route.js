import { NextResponse } from 'next/server';
import { adminDb, atLeast, canControl, getSession } from '../../../../lib/admin';
import { logAudit } from '../../../../lib/audit';
import { remember } from '../../../../lib/cache';
import { BAN_BUCKET } from '../../../../lib/bans';
import { REQ_MISSING } from '../../../../lib/banRequests';
import { CHG_MISSING, CHG_SETUP, cancelChange, reviewChange } from '../../../../lib/banChanges';

export const dynamic = 'force-dynamic';

const err = (error, status = 400) => NextResponse.json({ error }, { status });
const MONTHS = 6;
const SETUP = 'A ban kérelmek táblája hiányzik: futtasd le egyszer az sql/ban_requests.sql fájlt a Supabase SQL Editorban.';

const monthKey = (iso) => iso.slice(0, 7);
const lastMonths = () => {
  const out = [];
  const d = new Date();
  for (let i = MONTHS - 1; i >= 0; i--) out.push(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
  return out;
};
const top = (map, n = 8) => Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, count]) => ({ name, count }));

export async function GET(req) {
  const s = await getSession();
  if (!s) return err('Nincs jogosultság.', 401);
  if (!atLeast(s, 'regulator')) return err('Nincs jogosultság.', 403);
  const db = adminDb();
  const sp = new URL(req.url).searchParams;

  if (sp.get('mods')) {
    const { data } = await db.from('admins').select('username,display_name');
    return NextResponse.json({ mods: (data || []).map((a) => a.display_name || a.username).sort((a, b) => a.localeCompare(b)) });
  }

  const reqCols = 'id,discord_id,mc_name,reason,expires_at,images,mod1,mod2,submitted_by,status,reviewed_by,reviewed_at,review_note,ban_id,created_at';
  const mineQ = await db.from('ban_requests').select(reqCols).eq('submitted_by', s.displayName).order('id', { ascending: false }).limit(60);
  if (mineQ.error && !REQ_MISSING.includes(String(mineQ.error.code))) { console.error(mineQ.error); return err('Adatbázis hiba.', 500); }
  const setupMissing = Boolean(mineQ.error);
  const urls = (arr) => (arr || []).map((x) => db.storage.from(BAN_BUCKET).getPublicUrl(x).data.publicUrl);
  // Az indok, a képek és az elbírálási jegyzet csak a managernek jár: másnak a szerver el sem küldi (nem csak a felület rejti el).
  const hide = !canControl(s);
  const clean = (r) => { if (!hide) return r; const { reason, images, imgUrls, review_note, ...rest } = r; return rest; };
  const withImg = (r) => clean({ ...r, imgUrls: urls(r.images) });
  mineQ.data = (mineQ.data || []).map(withImg);
  // Módosítási kérelmek (feloldás / szerkesztés / újraküldés): a payload és a jegyzetek csak a managernek és a beküldőnek jár.
  const chgCols = 'id,kind,discord_id,mc_name,ban_id,payload,note,submitted_by,status,reviewed_by,reviewed_at,review_note,created_at';
  const cleanChg = (r) => (hide && r.submitted_by !== s.displayName ? (({ payload, note, review_note, ...rest }) => rest)(r) : r);
  const mineChg = await db.from('ban_change_requests').select(chgCols).eq('submitted_by', s.displayName).order('id', { ascending: false }).limit(60);
  if (mineChg.error && !CHG_MISSING.includes(String(mineChg.error.code))) console.error(mineChg.error);
  const chgMissing = Boolean(mineChg.error);
  const out = { me: { name: s.displayName, manager: canControl(s), full: atLeast(s, 'coowner'), admin: atLeast(s, 'admin') }, setupMissing, setupText: setupMissing ? SETUP : (chgMissing ? CHG_SETUP : null), mine: mineQ.data, mineChanges: (mineChg.data || []).map(cleanChg) };
  if (!atLeast(s, 'coowner')) return NextResponse.json(out);

  const nowIso = new Date().toISOString();
  const banCols = 'id,discord_id,mc_name,reason,expires_at,active,banned_by,created_at,lifted_by,lifted_at,images,edited_by,edited_at';
  const player = String(sp.get('player') || '').trim().slice(0, 40);

  const [reqs, active, hist, all, chgs] = await Promise.all([
    setupMissing ? { data: [] } : db.from('ban_requests').select(reqCols).order('id', { ascending: false }).limit(400),
    db.from('bans').select(banCols).eq('active', true).order('created_at', { ascending: false }).limit(500),
    db.from('bans').select(banCols).order('created_at', { ascending: false }).limit(300),
    // A statisztikához használt nagy lekérdezés 30 mp-ig gyorsítótárban marad, így az oldal újranyitása nem terheli az adatbázist.
    remember('bans:stats-rows', 30 * 1000, () => db.from('bans').select('discord_id,active,expires_at,banned_by,created_at,lifted_by,lifted_at').order('created_at', { ascending: false }).limit(10000).then((r) => { if (r.error) throw r.error; return r; })).catch((error) => ({ data: null, error })),
    chgMissing ? { data: [] } : db.from('ban_change_requests').select(chgCols).order('id', { ascending: false }).limit(300),
  ]);
  if (active.error || hist.error || all.error) { console.error(active.error || hist.error || all.error); return err('A kitiltások nem tölthetők be.', 500); }

  const reqRows = reqs.data || [];
  let playerBans = null;
  if (player) {
    let ids = [];
    if (/^\d{5,25}$/.test(player)) ids = [player];
    else {
      const pr = await db.from('players').select('discord_id').ilike('mc_name', player.replace(/[%_,()]/g, '')).limit(5);
      ids = (pr.data || []).map((x) => x.discord_id);
    }
    playerBans = ids.length ? (await db.from('bans').select(banCols).in('discord_id', ids).order('created_at', { ascending: false }).limit(100)).data || [] : [];
  }

  const modByBan = new Map(reqRows.filter((r) => r.ban_id).map((r) => [r.ban_id, r]));
  const dress = (b) => { const r = modByBan.get(b.id); return clean({ ...b, imgUrls: urls(b.images), mod1: r?.mod1 || null, mod2: r?.mod2 || null, requested_by: r?.submitted_by || null, approved_by: r?.reviewed_by || null }); };
  const live = (b) => b.active && (!b.expires_at || b.expires_at > nowIso);

  const rows = all.data || [];
  const months = lastMonths();
  const perMonth = Object.fromEntries(months.map((m) => [m, 0]));
  const byBanner = {}, perPlayer = {};
  let perm = 0, activeN = 0, d7 = 0, d30 = 0, lifted = 0;
  for (const b of rows) {
    const mk = monthKey(b.created_at);
    if (perMonth[mk] !== undefined) perMonth[mk] += 1;
    const who = b.banned_by || 'Ismeretlen';
    byBanner[who] = (byBanner[who] || 0) + 1;
    perPlayer[b.discord_id] = (perPlayer[b.discord_id] || 0) + 1;
    if (live(b)) { activeN += 1; if (!b.expires_at) perm += 1; }
    if (b.lifted_at) lifted += 1;
    const age = Date.now() - Date.parse(b.created_at);
    if (age <= 7 * 86400000) d7 += 1;
    if (age <= 30 * 86400000) d30 += 1;
  }
  const rc = { pending: 0, approved: 0, rejected: 0 };
  const waits = [];
  for (const r of reqRows) { rc[r.status] = (rc[r.status] || 0) + 1; if (r.reviewed_at) waits.push(Date.parse(r.reviewed_at) - Date.parse(r.created_at)); }
  const decided = rc.approved + rc.rejected;
  const byMod = {};
  for (const r of reqRows.filter((x) => x.status === 'approved')) for (const m of [r.mod1, r.mod2]) byMod[m] = (byMod[m] || 0) + 1;

  Object.assign(out, {
    pending: reqRows.filter((r) => r.status === 'pending').reverse().map(withImg),
    changesPending: (chgs.data || []).filter((r) => r.status === 'pending').reverse().map(cleanChg),
    changesReviewed: (chgs.data || []).filter((r) => r.status !== 'pending').slice(0, 100).map(cleanChg),
    reviewed: reqRows.filter((r) => r.status !== 'pending').slice(0, 150).map(withImg),
    active: (active.data || []).filter(live).map(dress),
    history: (hist.data || []).map(dress),
    playerBans: playerBans ? playerBans.map(dress) : null,
    stats: {
      total: rows.length, active: activeN, permanent: perm, last7: d7, last30: d30, lifted,
      repeat: Object.values(perPlayer).filter((n) => n > 1).length, players: Object.keys(perPlayer).length,
      months: months.map((m) => ({ month: m, count: perMonth[m] })),
      byBanner: top(byBanner), byMod: top(byMod),
      requests: { ...rc, changesPending: (chgs.data || []).filter((r) => r.status === 'pending').length, approvalRate: decided ? Math.round((rc.approved / decided) * 100) : null, avgReviewHours: waits.length ? Math.round((waits.reduce((a, c) => a + c, 0) / waits.length / 3600000) * 10) / 10 : null },
    },
  });
  return NextResponse.json(out);
}

export async function POST(req) {
  const s = await getSession();
  if (!s) return err('Nincs jogosultság.', 401);
  if (!atLeast(s, 'regulator')) return err('Nincs jogosultság.', 403);
  const b = await req.json().catch(() => null);
  const id = Number(b?.id);
  if (!b || !Number.isInteger(id) || id < 1) return err('Hibás kérés.');
  const db = adminDb();
  const who = s.displayName;

  if (b.scope === 'change') {
    const { data: c, error: ce } = await db.from('ban_change_requests').select('*').eq('id', id).maybeSingle();
    if (ce) return err(CHG_MISSING.includes(String(ce.code)) ? CHG_SETUP : 'Adatbázis hiba.', 500);
    if (!c) return err('A kérelem nem található.', 404);
    if (c.status !== 'pending') return err('Ez a kérelem már el lett döntve.');
    const note = String(b.note || '').trim().slice(0, 500) || null;
    let out;
    if (b.action === 'cancel') out = await cancelChange(db, who, c);
    else if (!canControl(s)) return err('A módosítási kérelmeket csak a manager bírálhatja el.', 403);
    else if (b.action === 'approve' || b.action === 'reject') out = await reviewChange(db, who, c, b.action, note);
    else return err('Ismeretlen művelet.');
    if (out.error) return err(out.error, out.status || 400);
    return NextResponse.json({ ok: true });
  }

  const { data: r, error } = await db.from('ban_requests').select('*').eq('id', id).maybeSingle();
  if (error) return err(REQ_MISSING.includes(String(error.code)) ? SETUP : 'Adatbázis hiba.', 500);
  if (!r) return err('A kérelem nem található.', 404);
  if (r.status !== 'pending') return err('Ez a kérelem már el lett döntve.');
  const now = new Date().toISOString();
  const note = String(b.note || '').trim().slice(0, 500) || null;
  const auditBase = { request_id: id, discord_id: r.discord_id, mc_name: r.mc_name, by: r.submitted_by };

  if (b.action === 'cancel') {
    if (r.submitted_by !== who) return err('Csak a saját kérelmedet vonhatod vissza.', 403);
    const u = await db.from('ban_requests').update({ status: 'rejected', reviewed_by: who, reviewed_at: now, review_note: 'Visszavonta a beküldő.' }).eq('id', id).eq('status', 'pending').select('id');
    if (u.error) return err('Adatbázis hiba.', 500);
    if (!u.data?.length) return err('Ez a kérelem már el lett döntve.');
    await logAudit(db, who, 'kitiltasok', 'ban_reject', { ...auditBase, note: 'Visszavonta a beküldő.' });
    return NextResponse.json({ ok: true });
  }

  if (!canControl(s)) return err('A ban kérelmeket csak a manager bírálhatja el.', 403);

  if (b.action === 'reject') {
    const u = await db.from('ban_requests').update({ status: 'rejected', reviewed_by: who, reviewed_at: now, review_note: note }).eq('id', id).eq('status', 'pending').select('id');
    if (u.error) return err('Adatbázis hiba.', 500);
    if (!u.data?.length) return err('Ez a kérelem már el lett döntve.');
    await logAudit(db, who, 'kitiltasok', 'ban_reject', { ...auditBase, note });
    return NextResponse.json({ ok: true });
  }

  if (b.action === 'approve') {
    if (r.expires_at && r.expires_at <= now) return err('A kérelem lejárata közben elmúlt: utasítsd el, és kérd az újrabeküldését.');
    const { data: act, error: ae } = await db.from('bans').select('id,expires_at').eq('discord_id', r.discord_id).eq('active', true);
    if (ae) { console.error(ae); return err('A kitiltások tábla nem elérhető.', 500); }
    if ((act || []).some((x) => !x.expires_at || x.expires_at > now)) return err('Ez a Discord fiók közben már ki lett tiltva: utasítsd el a kérelmet.');
    // Előbb lefoglaljuk a kérelmet (kettős jóváhagyás ellen), csak utána jön létre a ban.
    const claim = await db.from('ban_requests').update({ status: 'approved', reviewed_by: who, reviewed_at: now, review_note: note }).eq('id', id).eq('status', 'pending').select('id');
    if (claim.error) return err('Adatbázis hiba.', 500);
    if (!claim.data?.length) return err('Ez a kérelem már el lett döntve.');
    const ins = await db.from('bans').insert({
      discord_id: r.discord_id, mc_name: r.mc_name || null, reason: r.reason, duration_key: r.expires_at ? 'custom' : 'perm',
      expires_at: r.expires_at, active: true, banned_by: r.submitted_by,
      ...(r.images?.length ? { images: r.images } : {}),
    }).select('id').single();
    if (ins.error) {
      console.error(ins.error);
      await db.from('ban_requests').update({ status: 'pending', reviewed_by: null, reviewed_at: null, review_note: null }).eq('id', id);
      return err('A kitiltás mentése nem sikerült, a kérelem függőben maradt.', 500);
    }
    await db.from('ban_requests').update({ ban_id: ins.data.id }).eq('id', id);
    await logAudit(db, who, 'kitiltasok', 'ban_approve', { ...auditBase, ban_id: ins.data.id, mod1: r.mod1, mod2: r.mod2, note });
    return NextResponse.json({ ok: true });
  }
  return err('Ismeretlen művelet.');
}
