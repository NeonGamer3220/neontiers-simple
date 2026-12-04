// Küldetések: manager-eszközök (zseton, küldetés-progress, készlet / ár). Csak szerveroldalon használd.
// Minden zseton-változás a quest_apply SQL függvényen megy át (napló + egyenleg egy tranzakcióban).
import { QUEST_DEFS, applyShop, itemName, questMissing } from './quests';
import { isoWeek, loadWeeks, streakRun, weekAgo } from './questRewards';

export const SETUP = 'A Küldetés táblák / függvények hiányoznak: futtasd le az sql/quests.sql fájlt a Supabase SQL Editorban.';
export const NO_FUNDS = 'Nincs ennyi zseton az egyenlegen.';
export const ID_RE = /^\d{15,22}$/;
const SHOP_KEY = 'quest_shop';
const def = (id) => QUEST_DEFS.find((q) => q.id === id);

export function dbError(error) {
  if (questMissing(error)) return { msg: SETUP, status: 500 };
  if (String(error?.code) === '23514') return { msg: NO_FUNDS, status: 400 };
  console.error('quest db:', error?.message || error);
  return { msg: 'Adatbázis hiba.', status: 500 };
}

/** Atomikus módosítás. { balance } vagy { dup: true } (ref már kiadva) vagy { error }. */
export async function applyDelta(db, id, delta, source, note = null, ref = null) {
  const r = await db.rpc('quest_apply', { p_id: id, p_delta: delta, p_source: String(source).slice(0, 80), p_note: note, p_ref: ref });
  if (r.error) return { error: r.error };
  return r.data === null ? { dup: true } : { balance: r.data };
}

export async function getBalance(db, id) {
  const w = await db.from('quest_wallets').select('balance').eq('discord_id', id).maybeSingle();
  return w.error ? { error: w.error } : { balance: w.data?.balance || 0 };
}

async function sumAll(db, table, col, id) {
  let total = 0;
  for (let from = 0, page = 0; page < 50; page++, from += 1000) {
    const r = await db.from(table).select(col).eq('discord_id', id).order('id').range(from, from + 999);
    if (r.error) return { error: r.error };
    const rows = r.data || [];
    total += rows.reduce((a, x) => a + (x[col] || 0), 0);
    if (rows.length < 1000) break;
  }
  return { total };
}

/** Mit mutatna az egyenleg a napló + vásárlások alapján. */
export async function derivedBalance(db, id) {
  const [l, p] = await Promise.all([sumAll(db, 'quest_ledger', 'amount', id), sumAll(db, 'quest_purchases', 'price', id)]);
  if (l.error || p.error) return { error: l.error || p.error };
  return { ledgerSum: l.total, spent: p.total, derived: l.total - p.total };
}

/** Az egyenleg beállítása adott értékre (naplózott korrekcióval). */
export async function setBalance(db, id, target, by, source = 'Manager: egyenleg beállítva') {
  const cur = await getBalance(db, id);
  if (cur.error) return { error: cur.error };
  const delta = target - cur.balance;
  if (delta === 0) return { balance: cur.balance, same: true };
  return applyDelta(db, id, delta, source, `${cur.balance} → ${target} · Beállította: ${by}`);
}

/** Az egyenleg a napló szerinti értékre javítása (nem ír új naplósort, mert a napló a hiteles). */
export async function repairBalance(db, id) {
  const d = await derivedBalance(db, id);
  if (d.error) return { error: d.error };
  if (d.derived < 0) return { error: { message: 'negative derived' }, text: 'A napló szerinti egyenleg negatív, ezt kézzel kell rendezni.' };
  const { error } = await db.from('quest_wallets').upsert({ discord_id: id, balance: d.derived, updated_at: new Date().toISOString() }, { onConflict: 'discord_id' });
  return error ? { error } : { balance: d.derived };
}

export const weekKey = (now = new Date(), back = 0) => isoWeek(weekAgo(now, back));

/** Heti cél jelölése / érvénytelenítése erre a hétre. A kiadott zseton nem változik. */
export async function setWeek(db, id, done, { reward = false, by = '', now = new Date() } = {}) {
  const wk = isoWeek(now);
  const { error, added, voided } = await loadWeeks(db, id);
  if (error) return { error };
  if (done) {
    if (voided.has(wk)) { const d = await db.from('quest_ledger').delete().eq('ref', `weekvoid:${id}:${wk}`).eq('amount', 0); if (d.error) return { error: d.error }; }
    if (!added.has(wk)) {
      const q = def('weekly');
      return applyDelta(db, id, reward ? q.reward : 0, `Manager: heti cél jelölve (${wk})`, `Jelölte: ${by}${reward ? '' : ' · jutalom nélkül'}`, `week:${id}:${wk}`);
    }
    return { same: true };
  }
  if (voided.has(wk)) return { same: true };
  return applyDelta(db, id, 0, `Manager: heti cél érvénytelenítve (${wk})`, `Érvénytelenítette: ${by}`, `weekvoid:${id}:${wk}`);
}

/** A streak pontos beállítása N hétre (0 = nullázás). A pénzt érintő sorokat nem törli, csak érvényteleníti. */
export async function setStreak(db, id, n, { by = '', now = new Date() } = {}) {
  const { error, added, voided } = await loadWeeks(db, id);
  if (error) return { error };
  const mark = (k, w) => applyDelta(db, id, 0, `Manager: streak ${k === 'add' ? 'beállítva' : 'érvénytelenítve'} (${w})`, `Beállította: ${by} · ${n} hét`, `${k === 'add' ? 'week' : 'weekvoid'}:${id}:${w}`);
  const unvoid = (w) => db.from('quest_ledger').delete().eq('ref', `weekvoid:${id}:${w}`).eq('amount', 0);
  const inSet = (w) => added.has(w) && !voided.has(w);
  const fail = (r) => (r?.error ? r : null);
  if (n > 0) {
    for (let i = 0; i < n; i++) {
      const w = weekKey(now, i);
      if (inSet(w)) continue;
      if (voided.has(w)) { const u = await unvoid(w); if (u.error) return { error: u.error }; voided.delete(w); }
      if (!added.has(w)) { const r = fail(await mark('add', w)); if (r) return r; added.add(w); }
    }
    const cap = weekKey(now, n);
    if (inSet(cap)) { const r = fail(await mark('void', cap)); if (r) return r; voided.add(cap); }
    // a kézi beállítás ne váltson ki azonnali streak-jutalmat
    if (n >= 4 && n % 4 === 0) { const r = fail(await applyDelta(db, id, 0, 'Manager: streak jutalom jelölve', `Beállította: ${by}`, `streak:${id}:${weekKey(now)}`)); if (r) return r; }
  } else {
    for (const i of [0, 1]) { const w = weekKey(now, i); if (inSet(w)) { const r = fail(await mark('void', w)); if (r) return r; voided.add(w); } }
    // az aktuális hétre mindenképp legyen érvénytelenítő jelölő, hogy a heti jutalom ne fizetődjön ki újra
    const cw = weekKey(now);
    if (!voided.has(cw)) { const r = fail(await mark('void', cw)); if (r) return r; }
  }
  const after = await loadWeeks(db, id);
  return { run: streakRun(after.weeks, now) };
}

export async function questProgress(db, id, now = new Date()) {
  const wk = isoWeek(now);
  const { error, weeks, voided } = await loadWeeks(db, id);
  if (error) return { error };
  const pm = now.getUTCMonth() === 0 ? 12 : now.getUTCMonth();
  const py = now.getUTCMonth() === 0 ? now.getUTCFullYear() - 1 : now.getUTCFullYear();
  const cleanKey = `${py}-${String(pm).padStart(2, '0')}`;
  const c = await db.from('quest_ledger').select('id', { count: 'exact', head: true }).eq('ref', `clean:${id}:${cleanKey}`);
  return { week: wk, weekDone: weeks.has(wk), weekVoided: voided.has(wk), run: streakRun(weeks, now), cleanKey, cleanPaid: !c.error && (c.count || 0) > 0 };
}

export async function inspectPlayer(db, id) {
  const [bal, der, prog, led, buys] = await Promise.all([
    getBalance(db, id), derivedBalance(db, id), questProgress(db, id),
    db.from('quest_ledger').select('id,amount,source,note,created_at').eq('discord_id', id).order('id', { ascending: false }).limit(30),
    db.from('quest_purchases').select('id,item,price,created_at').eq('discord_id', id).order('id', { ascending: false }).limit(30),
  ]);
  const err = bal.error || der.error || prog.error || led.error || buys.error;
  if (err) return { error: err };
  return {
    balance: bal.balance, ledgerSum: der.ledgerSum, spent: der.spent, derived: der.derived,
    progress: prog, ledger: led.data || [], purchases: (buys.data || []).map((p) => ({ ...p, name: itemName(p.item) })),
  };
}

// ---- Vásárlások (Kezelés → Vásárlások): ki mit vett, és átadták-e már a jutalmat ----
const FULFILL_COLS = 'fulfilled_at,fulfilled_by,fulfill_note';
const PURCHASE_COLS = 'id,discord_id,item,price,created_at';
export const FULFILL_SETUP = 'A jutalom-átadás jelöléséhez futtasd le egyszer az sql/quest_purchases_fulfill.sql fájlt a Supabase SQL Editorban.';
const colMissing = (e) => Boolean(e) && ['42703', 'PGRST204'].includes(String(e.code));

/** Az összes vásárlás (legújabb elöl) névvel és átadási állapottal. */
export async function listPurchases(db, { limit = 500 } = {}) {
  let r = await db.from('quest_purchases').select(`${PURCHASE_COLS},${FULFILL_COLS}`).order('id', { ascending: false }).limit(limit);
  let trackable = true;
  if (r.error && colMissing(r.error)) { trackable = false; r = await db.from('quest_purchases').select(PURCHASE_COLS).order('id', { ascending: false }).limit(limit); }
  if (r.error) return { error: r.error };
  const rows = r.data || [];
  const ids = [...new Set(rows.map((x) => x.discord_id))];
  const names = new Map();
  if (ids.length) {
    const a = await db.from('admins').select('username,discord_id').in('discord_id', ids);
    for (const x of a.data || []) names.set(String(x.discord_id), x.username);
    const missing = ids.filter((i) => !names.has(i));
    if (missing.length) { const s = await db.from('staff').select('discord_id,name').in('discord_id', missing); for (const x of s.data || []) names.set(String(x.discord_id), x.name); }
  }
  return {
    trackable,
    purchases: rows.map((x) => ({ id: x.id, discord_id: x.discord_id, name: names.get(String(x.discord_id)) || null, item: x.item, itemName: itemName(x.item), price: x.price, created_at: x.created_at, fulfilled_at: x.fulfilled_at || null, fulfilled_by: x.fulfilled_by || null, note: x.fulfill_note || '' })),
  };
}

export async function pendingPurchaseCount(db) {
  const r = await db.from('quest_purchases').select('id', { count: 'exact', head: true }).is('fulfilled_at', null);
  return r.error ? 0 : r.count || 0;
}

/** Jutalom átadottnak jelölése / visszaállítása függőre. */
export async function setFulfilled(db, purchaseId, done, by, note = '') {
  const patch = done ? { fulfilled_at: new Date().toISOString(), fulfilled_by: by, fulfill_note: note || null } : { fulfilled_at: null, fulfilled_by: null, fulfill_note: null };
  const r = await db.from('quest_purchases').update(patch).eq('id', purchaseId).select('id,discord_id,item,price');
  if (r.error) return { error: r.error, setup: colMissing(r.error) };
  if (!r.data?.length) return { notFound: true };
  return { purchase: r.data[0] };
}

// ---- Bolt: ár / készlet felülírás (site_settings, key = quest_shop) ----
export async function loadShopOverrides(db) {
  const { data, error } = await db.from('site_settings').select('value').eq('key', SHOP_KEY).maybeSingle();
  if (error && !questMissing(error)) console.error('site_settings(quest_shop):', error.message);
  return data?.value?.items || {};
}
export async function loadShop(db) {
  const overrides = await loadShopOverrides(db);
  return { overrides, items: applyShop(overrides) };
}
export async function saveShopOverrides(db, items, by) {
  const { error } = await db.from('site_settings').upsert({ key: SHOP_KEY, value: { items }, updated_at: new Date().toISOString(), updated_by: by });
  return error;
}
export async function soldCounts(db) {
  const sold = await db.from('quest_purchases').select('item');
  const by = {};
  for (const r of sold.data || []) by[r.item] = (by[r.item] || 0) + 1;
  return by;
}
