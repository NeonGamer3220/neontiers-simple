// Küldetések / bolt. Valuta: Zseton (jel: ◈). Előzetes verzió, csak managernek.
export const CURRENCY = { name: 'zseton', sign: '◈' };
export const QUEST_ITEMS = [
  // Olcsó
  { id: 'profile-title', name: 'Egyedi cím a profilodon', desc: 'Saját cím a profilodon, pl. „Hónap staffja”.', price: 20, stock: 99, icon: 'badge' },
  // Közepes
  { id: 'neonclient-plus-30d', name: 'NeonClient Plus (30d)', desc: 'A NeonClient egy pvp minecraft kliens, ami növeli az FPS-ed.', price: 30, stock: 99, icon: 'zap' },
  // Drága
  { id: 'warn-remove', name: 'Figyelmeztetés idő előtti törlése', desc: 'Egy aktív figyelmeztetésed törlése (manager jóváhagyásával).', price: 150, stock: 99, icon: 'shield' },
];
// Automatikus küldetések (jutalom zsetonban). A kiosztás idempotens: lib/questRewards.js
export const QUEST_DEFS = [
  { id: 'weekly', name: 'Heti cél teljesítése', desc: 'Teljesítsd a heti pont-célodat. Hetente egyszer jár.', reward: 8 },
  { id: 'clean', name: 'Tiszta hónap', desc: 'Egy egész hónap figyelmeztetés nélkül. A hónap első napján jár az előző hónapért; ha egy figyelmeztetést törölnek, a hónap tiszta marad.', reward: 10 },
  { id: 'streak', name: 'Streak', desc: '4 egymást követő héten teljesített heti cél. Minden újabb 4 hét után újra jár.', reward: 20 },
];
export const itemById = (id) => QUEST_ITEMS.find((i) => i.id === id);
// A boltból kivett termékek: a régi vásárlások az előzményekben így is a nevükön látszanak.
export const LEGACY_ITEMS = { 'role-color-7d': 'Egyedi szerepkör-szín (7 nap)', 'gift-sub': 'Ajándék előfizetés' };
export const itemName = (id) => itemById(id)?.name || LEGACY_ITEMS[id] || id;
// Manager által módosítható ár / készlet (site_settings 'quest_shop'): { [itemId]: { price?, stock? } }
export const applyShop = (overrides = {}) => QUEST_ITEMS.map((i) => {
  const o = overrides?.[i.id] || {};
  return { ...i, price: Number.isInteger(o.price) && o.price >= 1 ? o.price : i.price, stock: Number.isInteger(o.stock) && o.stock >= 0 ? o.stock : i.stock };
});
// 42883 / PGRST202: a quest_apply SQL függvény hiányzik (sql/quests.sql)
export const QUEST_MISSING = ['PGRST205', '42P01', '42883', 'PGRST202'];
export const questMissing = (e) => Boolean(e) && QUEST_MISSING.includes(String(e.code));
