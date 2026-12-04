export const LOG_CATS = [
  ['kiirasok', 'Kiírások'], ['tesztek', 'Tesztek'], ['kitiltasok', 'Kitiltások'], ['cooldownok', 'Cooldownok'], ['ticketek', 'Ticketek'],
  ['figyelmeztetesek', 'Figyelmeztetések'], ['jelentkezesek', 'Jelentkezések'], ['inaktivitas', 'Inaktivitás'], ['tesztelok', 'Tesztelők'], ['fiokok', 'Staff fiókok'], ['defensek', 'Defensek'], ['bridgek', 'Bridgek'], ['eszkozok', 'Eszközök'], ['rendszer', 'Rendszer'], ['panel', 'Panel'],
];
export const LOG_DAYS = [7, 30, 90];
export const LOG_GROUPS = [
  ['eredmenyek', 'Eredmények', ['kiirasok', 'tesztek', 'cooldownok']],
  ['moderacio', 'Moderáció', ['kitiltasok', 'figyelmeztetesek', 'defensek', 'bridgek']],
  ['staff', 'Staff műveletek', ['tesztelok', 'jelentkezesek', 'inaktivitas', 'fiokok', 'ticketek']],
  ['rendszer', 'Panel és rendszer', ['panel', 'eszkozok', 'rendszer']],
];

// Ezeket a kategóriákat csak a manager látja (Staff fiókok, Eszközök, Rendszer, Panel és a Törölt kuka); az admin a többit.
export const MANAGER_ONLY_CATS = ['fiokok', 'eszkozok', 'rendszer', 'panel'];
