export const TZ = 'Europe/Budapest';

const parts = (d) => {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short' });
  return Object.fromEntries(f.formatToParts(d).map((p) => [p.type, p.value]));
};
const offset = (d) => { const p = parts(d); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(d.getTime() / 1000) * 1000; };

export function dayStart(d = new Date()) {
  const p = parts(d);
  const guess = Date.UTC(+p.year, +p.month - 1, +p.day);
  let t = guess - offset(new Date(guess));
  t = guess - offset(new Date(t));
  return new Date(t);
}
export const addDays = (d, n) => dayStart(new Date(dayStart(d).getTime() + n * 86400000 + 12 * 3600000));
export const dayKey = (d) => { const p = parts(new Date(d)); return `${p.year}-${p.month}-${p.day}`; };
export function weekStart(d = new Date()) {
  const wd = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(parts(d).weekday);
  return addDays(d, -wd);
}
export const fmtDay = (key) => { const [, m, d] = key.split('-'); return `${['jan', 'febr', 'márc', 'ápr', 'máj', 'jún', 'júl', 'aug', 'szept', 'okt', 'nov', 'dec'][+m - 1]}. ${+d}.`; };

export const fullDay = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${y}. ${['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'][m - 1]} ${d}., ${['vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'][wd]}`;
};

export function agoHu(iso, now = Date.now()) {
  if (!iso) return null;
  const m = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (m < 1) return 'most';
  if (m < 60) return `${m} perce`;
  if (m < 48 * 60) return `${Math.floor(m / 60)} órája`;
  return `${Math.floor(m / 1440)} napja`;
}
