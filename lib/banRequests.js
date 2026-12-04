// Ban kérelmek (regulátor → manager jóváhagyás) közös segédei.
const norm = (v) => String(v ?? '').trim();

// A két moderátor nevét a staff fiókok (admins tábla) közül kell megadni, két különböző személy.
export async function resolveMods(db, a, b) {
  const x = norm(a), y = norm(b);
  if (!x || !y) return { error: 'Add meg a két moderátort, akik a bannál közreműködtek.' };
  if (x.toLowerCase() === y.toLowerCase()) return { error: 'A két moderátor nem lehet ugyanaz a személy.' };
  const { data, error } = await db.from('admins').select('username,display_name,role');
  if (error) { console.error(error); return { error: 'A staff lista nem érhető el.' }; }
  const find = (n) => (data || []).find((r) => String(r.display_name || '').toLowerCase() === n.toLowerCase() || String(r.username || '').toLowerCase() === n.toLowerCase());
  const m1 = find(x), m2 = find(y);
  if (!m1) return { error: `Ismeretlen staff tag: ${x.slice(0, 40)}.` };
  if (!m2) return { error: `Ismeretlen staff tag: ${y.slice(0, 40)}.` };
  if (m1.username === m2.username) return { error: 'A két moderátor nem lehet ugyanaz a személy.' };
  return { mod1: m1.display_name || m1.username, mod2: m2.display_name || m2.username };
}

export const REQ_MISSING = ['PGRST205', '42P01'];
