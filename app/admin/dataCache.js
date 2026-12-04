// Kliensoldali „stale-while-revalidate” gyorsítótár az admin oldalaknak.
// Az oldal azonnal kirajzolja az utoljára látott adatot, közben a háttérben frissít; a menüre rámutatáskor előre betölt.
const store = new Map();
const FRESH = 15 * 1000;

export const peek = (key) => store.get(key)?.v ?? null;
export const stash = (key, v) => { if (store.size > 60) store.clear(); store.set(key, { v, at: Date.now() }); };
// Kilépéskor törölni kell, hogy a következő felhasználó ne lásson másnak az adataiból.
export const clearData = () => store.clear();

export function warm(key) {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < FRESH) return;
  fetch(key, { cache: 'no-store' })
    .then(async (r) => (r.ok ? { ok: true, status: r.status, ...(await r.json().catch(() => null) || {}) } : null))
    .then((j) => { if (j) stash(key, j); })
    .catch(() => {});
}

// Az oldalakhoz tartozó adat végpontok (csak amelyik az oldal megnyitásakor kliensről töltődik be).
export const DATA_URL = {
  '/admin/bannok': '/api/admin/bans',
  '/admin/cooldownok': '/api/admin/cooldowns',
  '/admin/tesztelok': '/api/admin/testers',
  '/admin/varolistak': '/api/admin/waitlists',
  '/admin/rendszer': '/api/admin/system',
  '/admin/strikek': '/api/admin/strikes?mode=&status=active&q=',
};
