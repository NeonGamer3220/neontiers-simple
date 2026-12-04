import { NextResponse } from 'next/server';
import { adminDb, atLeast, getStaffSession } from '../../../../lib/admin';
import { logPanel } from '../../../../lib/settings';
import { applyShop, itemById, itemName, questMissing } from '../../../../lib/quests';
import {
  FULFILL_SETUP, ID_RE, SETUP, applyDelta, dbError, inspectPlayer, listPurchases, loadShopOverrides, repairBalance, saveShopOverrides,
  setBalance, setFulfilled, setStreak, setWeek, soldCounts,
} from '../../../../lib/questAdmin';

export const dynamic = 'force-dynamic';
const err = (error, status = 400) => NextResponse.json({ error }, { status });
const fail = (e) => { const d = dbError(e); return err(d.msg, d.status); };
const MAX = 100000;

export async function POST(req) {
  const s = await getStaffSession();
  if (!s) return err('Nincs jogosultság.', 401);
  const b = await req.json().catch(() => null);
  if (!b) return err('Hibás kérés.');
  // Vásárolni mindenki tud, a kezelőfelület (jóváírás, beállítás, bolt szerkesztés) csak a manageré.
  if (b.action !== 'buy' && !atLeast(s, 'manager')) return err('Ezt a műveletet csak a manager végezheti.', 403);
  const db = adminDb();
  const by = s.displayName || s.username;

  if (b.action === 'buy') {
    const overrides = await loadShopOverrides(db);
    const item = applyShop(overrides).find((i) => i.id === b.item);
    if (!item || !itemById(item.id)) return err('Ismeretlen termék.');
    if (!s.discordId) return err('Ehhez a fiókhoz nincs Discord ID rendelve.');
    const w = await db.from('quest_wallets').select('balance').eq('discord_id', s.discordId).maybeSingle();
    if (w.error) return err(questMissing(w.error) ? SETUP : 'Adatbázis hiba.', 500);
    const bal = w.data?.balance || 0;
    if (bal < item.price) return err(`Nincs elég zseton (${item.price - bal} hiányzik).`);
    const sold = (await soldCounts(db))[item.id] || 0;
    if (sold >= item.stock) return err('Elfogyott.');
    // optimista zárral levonás: csak akkor sikerül, ha az egyenleg közben nem változott
    const up = await db.from('quest_wallets').update({ balance: bal - item.price, updated_at: new Date().toISOString() }).eq('discord_id', s.discordId).eq('balance', bal).select('balance');
    if (up.error || !up.data?.length) return err('Nem sikerült, próbáld újra.', 409);
    const ins = await db.from('quest_purchases').insert({ discord_id: s.discordId, item: item.id, price: item.price });
    if (ins.error) {
      // a vásárlás nem rögzült: az egyenleget visszaadjuk, hogy ne vesszen el zseton
      await db.from('quest_wallets').update({ balance: bal, updated_at: new Date().toISOString() }).eq('discord_id', s.discordId).eq('balance', bal - item.price);
      return err('Nem sikerült rögzíteni a vásárlást, a zseton nem lett levonva.', 500);
    }
    await logPanel(db, by, 'quest', `Vásárlás: ${item.name} (${item.price} zseton)`);
    return NextResponse.json({ ok: true, balance: bal - item.price });
  }

  // ---- innentől a manager-kezelőfelület ----
  if (b.action === 'purchases') {
    const r = await listPurchases(db);
    return r.error ? fail(r.error) : NextResponse.json({ ok: true, ...r });
  }
  if (b.action === 'fulfill') {
    const pid = Number(b.purchase_id);
    if (!Number.isInteger(pid) || pid < 1) return err('Hibás vásárlás azonosító.');
    const done = b.done !== false;
    const note = String(b.note || '').replace(/\r|\n/g, ' ').trim().slice(0, 200);
    const r = await setFulfilled(db, pid, done, by, note);
    if (r.setup) return err(FULFILL_SETUP, 500);
    if (r.error) return fail(r.error);
    if (r.notFound) return err('A vásárlás nem található.', 404);
    await logPanel(db, by, 'quest', `Vásárlás #${pid} (${itemName(r.purchase.item)}, ${r.purchase.discord_id}): ${done ? 'jutalom átadva' : 'visszaállítva függőre'}`);
    return NextResponse.json({ ok: true });
  }

  const isShop = b.action === 'shop_item' || b.action === 'shop_reset';
  const id = String(b.discord_id || '').trim();
  if (!isShop && !ID_RE.test(id)) return err('Hibás Discord ID.');

  if (b.action === 'inspect') {
    const r = await inspectPlayer(db, id);
    return r.error ? fail(r.error) : NextResponse.json({ ok: true, ...r });
  }

  if (b.action === 'adjust' || b.action === 'grant') {
    const n = Number(b.amount);
    if (!Number.isInteger(n) || n === 0 || Math.abs(n) > MAX) return err(`A mennyiség 1 és ${MAX} közötti egész szám (levonáshoz negatív).`);
    const source = String(b.source || '').replace(/\r|\n/g, ' ').trim().slice(0, 80) || (n > 0 ? 'Manager jóváírás' : 'Manager levonás');
    const r = await applyDelta(db, id, n, source, `${n > 0 ? 'Jóváírta' : 'Levonta'}: ${by}`);
    if (r.error) return fail(r.error);
    await logPanel(db, by, 'quest', `Zseton ${n > 0 ? 'jóváírva' : 'levonva'}: ${n > 0 ? '+' : ''}${n} (${id})`);
    return NextResponse.json({ ok: true, balance: r.balance });
  }

  if (b.action === 'set_balance' || b.action === 'reset_balance') {
    const target = b.action === 'reset_balance' ? 0 : Number(b.balance);
    if (!Number.isInteger(target) || target < 0 || target > MAX * 10) return err('Az egyenleg 0 vagy pozitív egész szám.');
    const r = await setBalance(db, id, target, by, b.action === 'reset_balance' ? 'Manager: zseton reset' : 'Manager: egyenleg beállítva');
    if (r.error) return fail(r.error);
    await logPanel(db, by, 'quest', `Zseton ${b.action === 'reset_balance' ? 'reset' : 'beállítva: ' + target} (${id})`);
    return NextResponse.json({ ok: true, balance: r.balance });
  }

  if (b.action === 'repair') {
    const r = await repairBalance(db, id);
    if (r.error) return r.text ? err(r.text) : fail(r.error);
    await logPanel(db, by, 'quest', `Egyenleg javítva a napló szerint: ${r.balance} (${id})`);
    return NextResponse.json({ ok: true, balance: r.balance });
  }

  if (b.action === 'set_week') {
    const r = await setWeek(db, id, Boolean(b.done), { reward: Boolean(b.reward), by });
    if (r.error) return fail(r.error);
    await logPanel(db, by, 'quest', `Heti cél ${b.done ? 'jelölve' : 'érvénytelenítve'} (${id})`);
    return NextResponse.json({ ok: true });
  }

  if (b.action === 'set_streak' || b.action === 'reset_progress') {
    const n = b.action === 'reset_progress' ? 0 : Number(b.weeks);
    if (!Number.isInteger(n) || n < 0 || n > 52) return err('A streak 0 és 52 hét között lehet.');
    const r = await setStreak(db, id, n, { by });
    if (r.error) return fail(r.error);
    await logPanel(db, by, 'quest', `${b.action === 'reset_progress' ? 'Küldetés-progress nullázva' : 'Streak beállítva: ' + n + ' hét'} (${id})`);
    return NextResponse.json({ ok: true, run: r.run });
  }

  if (b.action === 'shop_item' || b.action === 'shop_reset') {
    const item = itemById(b.item);
    if (!item) return err('Ismeretlen termék.');
    const overrides = await loadShopOverrides(db);
    const next = { ...overrides };
    if (b.action === 'shop_reset') delete next[item.id];
    else {
      const cur = { ...(next[item.id] || {}) };
      if (b.price !== undefined && b.price !== null && b.price !== '') {
        const p = Number(b.price);
        if (!Number.isInteger(p) || p < 1 || p > MAX) return err(`Az ár 1 és ${MAX} közötti egész szám.`);
        cur.price = p;
      }
      if (b.remaining !== undefined && b.remaining !== null && b.remaining !== '') {
        const r = Number(b.remaining);
        if (!Number.isInteger(r) || r < 0 || r > 1000000) return err('A készlet 0 vagy pozitív egész szám.');
        // a bolt a "teljes készlet − eladott" értéket mutatja, ezért a megadott maradékhoz hozzáadjuk az eddig eladottat
        cur.stock = r + ((await soldCounts(db))[item.id] || 0);
      }
      next[item.id] = cur;
    }
    const e = await saveShopOverrides(db, next, by);
    if (e) return fail(e);
    await logPanel(db, by, 'quest', `Bolt módosítva: ${itemName(item.id)}`);
    return NextResponse.json({ ok: true });
  }
  return err('Ismeretlen művelet.');
}
