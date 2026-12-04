// Ban módosítások (feloldás, szerkesztés, újraküldés) közös logikája.
// Manager közvetlenül hajtja végre; mindenki más kérelmet küld (ban_change_requests), amit a manager fogad el.
import { BAN_BUCKET, BAN_IMAGE_PATH, BAN_MAX_IMAGES, BAN_REASON_MAX, BAN_REASON_MIN } from './bans';
import { logAudit } from './audit';

export const CHG_MISSING = ['PGRST205', '42P01'];
export const CHG_SETUP = 'A ban módosítási kérelmek táblája hiányzik: futtasd le egyszer az sql/ban_change_requests.sql fájlt a Supabase SQL Editorban.';
export const ACTION_KIND = { unban: 'unban', editBan: 'edit', resendBan: 'resend' };
export const KIND_LABEL = { unban: 'Feloldás', edit: 'Módosítás', resend: 'Újraküldés' };

export async function activeBan(db, discordId, cols) {
  const { data, error } = await db.from('bans').select(cols).eq('discord_id', discordId).eq('active', true).order('created_at', { ascending: false });
  if (error) return { error };
  const nowIso = new Date().toISOString();
  return { ban: (data || []).find((x) => !x.expires_at || x.expires_at > nowIso) || null };
}

export function parseExpiry(value) {
  if (!value) return { expiresAt: null };
  const t = Date.parse(String(value));
  if (!Number.isFinite(t)) return { error: 'Érvénytelen lejárati időpont.' };
  if (t <= Date.now()) return { error: 'A lejárat nem lehet múltbeli időpont.' };
  if (t > Date.UTC(2100, 0, 1)) return { error: 'A lejárat túl távoli (üresen hagyva végleges a kitiltás).' };
  return { expiresAt: new Date(t).toISOString() };
}

// A szerkesztés beküldött adatainak ellenőrzése (a már a bannon lévő képeket nem kell újra ellenőrizni).
export async function validateEdit(db, b, had = []) {
  const reason = String(b.reason || '').trim();
  if (reason.length < BAN_REASON_MIN) return { error: `Az indoklás legalább ${BAN_REASON_MIN} karakter legyen.` };
  if (reason.length > BAN_REASON_MAX) return { error: `Az indoklás legfeljebb ${BAN_REASON_MAX} karakter lehet.` };
  const ex = parseExpiry(b.expires_at);
  if (ex.error) return ex;
  const images = [...new Set((Array.isArray(b.images) ? b.images : []).map(String))];
  if (images.length > BAN_MAX_IMAGES) return { error: `Legfeljebb ${BAN_MAX_IMAGES} kép csatolható.` };
  const known = new Set(had || []);
  for (const p of images) {
    if (!BAN_IMAGE_PATH.test(p)) return { error: 'Érvénytelen képhivatkozás.' };
    if (known.has(p)) continue;
    const name = p.slice('bans/'.length);
    const { data: found, error } = await db.storage.from(BAN_BUCKET).list('bans', { limit: 5, search: name });
    if (error || !(found || []).some((x) => x.name === name)) return { error: 'Egy kép feltöltése nem sikerült, töltsd fel újra.' };
  }
  return { reason, expiresAt: ex.expiresAt, images };
}

export async function applyEdit(db, actor, discordId, { reason, expiresAt, images }) {
  const got = await activeBan(db, discordId, 'id,expires_at,images,announced_at,sync_request,reason,mc_name');
  if (got.error) { console.error(got.error); return { error: 'A kitiltások tábla nem elérhető.', status: 500 }; }
  const cur = got.ban;
  if (!cur) return { error: 'Ehhez a Discord fiókhoz nincs aktív kitiltás.' };
  const nowIso = new Date().toISOString();
  const patch = { reason, expires_at: expiresAt, duration_key: expiresAt ? 'custom' : 'perm', images, edited_by: actor, edited_at: nowIso };
  if (cur.announced_at) patch.sync_request = cur.sync_request === 'resend' ? 'resend' : 'edit';
  const r = await db.from('bans').update(patch).eq('id', cur.id);
  if (r.error) {
    console.error(r.error);
    return { error: 'A módosítás mentése nem sikerült. Futtasd le egyszer az sql/update_logs_restore.sql fájlt a Supabase SQL Editorban.', status: 500 };
  }
  const ms = (v) => (v ? new Date(v).getTime() : null);
  const changes = [];
  if ((cur.reason || '') !== reason) changes.push({ k: 'reason', from: cur.reason || null, to: reason });
  if (ms(cur.expires_at) !== ms(expiresAt)) changes.push({ k: 'expires_at', from: cur.expires_at || null, to: expiresAt });
  if ([...(cur.images || [])].sort().join('|') !== [...images].sort().join('|')) changes.push({ k: 'images', from: (cur.images || []).length, to: images.length });
  if (changes.length) await logAudit(db, actor, 'kitiltasok', 'ban_edit', { ban_id: cur.id, discord_id: discordId, mc_name: cur.mc_name || null, changes });
  return { ok: true };
}

export async function applyResend(db, discordId) {
  const got = await activeBan(db, discordId, 'id,expires_at,announced_at');
  if (got.error) { console.error(got.error); return { error: 'A kitiltások tábla nem elérhető.', status: 500 }; }
  if (!got.ban) return { error: 'Ehhez a Discord fiókhoz nincs aktív kitiltás.' };
  if (!got.ban.announced_at) return { ok: true };
  const r = await db.from('bans').update({ sync_request: 'resend' }).eq('id', got.ban.id);
  if (r.error) {
    console.error(r.error);
    return { error: 'Az újraküldés nem sikerült. Futtasd le egyszer az sql/update_ban_edit.sql fájlt a Supabase SQL Editorban.', status: 500 };
  }
  return { ok: true };
}

export async function applyUnban(db, actor, discordId) {
  const at = new Date().toISOString();
  let r = await db.from('bans').update({ active: false, lifted_by: actor, lifted_at: at, sync_request: null }).eq('discord_id', discordId).eq('active', true);
  if (r.error) r = await db.from('bans').update({ active: false, lifted_by: actor, lifted_at: at }).eq('discord_id', discordId).eq('active', true);
  if (r.error) { console.error(r.error); return { error: 'Adatbázis hiba.', status: 500 }; }
  return { ok: true };
}

// Kérelem létrehozása (nem manager). Validál, ellenőrzi az aktív bant és a duplikációt.
export async function submitChange(db, session, kind, discordId, b) {
  const got = await activeBan(db, discordId, 'id,expires_at,images,mc_name,reason');
  if (got.error) { console.error(got.error); return { error: 'A kitiltások tábla nem elérhető.', status: 500 }; }
  if (!got.ban) return { error: 'Ehhez a Discord fiókhoz nincs aktív kitiltás.' };
  let payload = {};
  if (kind === 'edit') {
    const v = await validateEdit(db, b, got.ban.images);
    if (v.error) return v;
    payload = { reason: v.reason, expires_at: v.expiresAt, images: v.images };
  }
  const note = String(b.note || '').trim().slice(0, 500) || null;
  if (kind === 'unban' && (!note || note.length < 5)) return { error: 'Add meg a feloldás indokát (legalább 5 karakter).' };
  const dup = await db.from('ban_change_requests').select('id').eq('discord_id', discordId).eq('status', 'pending').limit(1);
  if (dup.error) {
    if (CHG_MISSING.includes(String(dup.error.code))) return { error: CHG_SETUP, status: 500 };
    console.error(dup.error); return { error: 'Adatbázis hiba.', status: 500 };
  }
  if (dup.data?.length) return { error: 'Ehhez a kitiltáshoz már van a manager elbírálására váró módosítási kérelem.' };
  const ins = await db.from('ban_change_requests').insert({
    kind, discord_id: discordId, mc_name: got.ban.mc_name || null, ban_id: got.ban.id, payload, note,
    submitted_by: session.displayName, submitted_by_discord: session.discordId || null,
  });
  if (ins.error) { console.error(ins.error); return { error: CHG_SETUP, status: 500 }; }
  await logAudit(db, session.displayName, 'kitiltasok', 'ban_change_request', { kind, discord_id: discordId, mc_name: got.ban.mc_name || null, note, ...(kind === 'edit' ? { expires_at: payload.expires_at, reason: payload.reason } : {}) });
  return { ok: true, pending: true };
}

// Manager elbírálás. A kérelem előbb lefoglalódik (kettős jóváhagyás ellen), hiba esetén visszaáll.
export async function reviewChange(db, manager, row, decision, note) {
  const now = new Date().toISOString();
  const status = decision === 'approve' ? 'approved' : 'rejected';
  const claim = await db.from('ban_change_requests').update({ status, reviewed_by: manager, reviewed_at: now, review_note: note }).eq('id', row.id).eq('status', 'pending').select('id');
  if (claim.error) return { error: 'Adatbázis hiba.', status: 500 };
  if (!claim.data?.length) return { error: 'Ez a kérelem már el lett döntve.' };
  const base = { request_id: row.id, kind: row.kind, discord_id: row.discord_id, mc_name: row.mc_name, by: row.submitted_by, note };
  if (decision === 'reject') {
    await logAudit(db, manager, 'kitiltasok', 'ban_change_reject', base);
    return { ok: true };
  }
  let res;
  if (row.kind === 'unban') res = await applyUnban(db, manager, row.discord_id);
  else if (row.kind === 'resend') res = await applyResend(db, row.discord_id);
  else {
    const p = row.payload || {};
    const ex = parseExpiry(p.expires_at);
    res = ex.error ? { error: 'A kért lejárat közben elmúlt: utasítsd el, és kérd az újrabeküldését.' } : await applyEdit(db, manager, row.discord_id, { reason: p.reason, expiresAt: ex.expiresAt, images: p.images || [] });
  }
  if (res.error) {
    await db.from('ban_change_requests').update({ status: 'pending', reviewed_by: null, reviewed_at: null, review_note: null }).eq('id', row.id);
    return res;
  }
  await logAudit(db, manager, 'kitiltasok', 'ban_change_approve', base);
  return { ok: true };
}

export async function cancelChange(db, who, row) {
  if (row.submitted_by !== who) return { error: 'Csak a saját kérelmedet vonhatod vissza.', status: 403 };
  const u = await db.from('ban_change_requests').update({ status: 'rejected', reviewed_by: who, reviewed_at: new Date().toISOString(), review_note: 'Visszavonta a beküldő.' }).eq('id', row.id).eq('status', 'pending').select('id');
  if (u.error) return { error: 'Adatbázis hiba.', status: 500 };
  if (!u.data?.length) return { error: 'Ez a kérelem már el lett döntve.' };
  await logAudit(db, who, 'kitiltasok', 'ban_change_reject', { request_id: row.id, kind: row.kind, discord_id: row.discord_id, mc_name: row.mc_name, by: row.submitted_by, note: 'Visszavonta a beküldő.' });
  return { ok: true };
}
