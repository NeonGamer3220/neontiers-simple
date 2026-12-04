// Mely kérdésekre jár AI pont, és mennyit ér. A súly a kérdés SZÖVEGE alapján számolódik (nem a sorszám alapján), ezért
// a bot kérdéssorrendjének átrendezése a már beküldött, régi sorrendű jelentkezéseket sem rontja el.
import { FACT_RE } from './questionKinds.js';

// Elérhetőség / aktivitás: ezekre jár pont (kevés idő = kevés pont, magas aktivitás = 10), de CSAK a rendelkezésre állásra.
export const AVAIL_RE = /(mennyi időt|milyen gyakran|hetente|hány órát|mikor vagy általában)/i;
const AVAIL_WEIGHT = 2;

// Minden pozícióra: a záró "van még valami / egyéb dolog" kérdés zárt (egy "nem" is teljes értékű), ezért nem pontozzuk.
const COMMON = [[/van valami egyéb dolog/i, 0], [/van még valami/i, 0]];

// Pozíciónként: [kérdés regex, súly]. A nem szereplő (de nem tény jellegű) kérdés súlya 1. A helyzetfeladatok 2-t érnek.
const RULES = {
  teszter: [[/mi alapján adnál/i, 2], [/nem ért egyet/i, 2], [/teszter feladata/i, 2], [/külföldi/i, 2], [/semlegessége/i, 2], [/nem működne együtt/i, 2]],
  moderator: [[/helyesen gépelni/i, 0], [/veszekedik/i, 2], [/barátod/i, 2], [/híres ember/i, 2], [/igazságtalanul/i, 2]],
  regulator: [[/mióta vagy/i, 0], [/tisztában vagy/i, 1], [/Regulator tévedne/i, 2], [/két játékos/i, 2], [/nem lennél biztos/i, 2], [/felülbírál/i, 2], [/rossz tier/i, 2]],
};

// A harmadik paraméter a kérdés szövege; a második (sorszám) csak a régi hívások miatt maradt.
export const weightOf = (position, _i, q) => {
  const text = String(q || '');
  if (AVAIL_RE.test(text)) return AVAIL_WEIGHT;
  if (FACT_RE.test(text)) return 0;
  for (const [re, w] of [...COMMON, ...(RULES[position] || [])]) if (re.test(text)) return w;
  return 1;
};

export const isAvailability = (q) => AVAIL_RE.test(String(q || ''));

// Az AI által adott kérdésenkénti pontokból összpont: {got, max}. A % ennek az aránya (got / max).
export function pointsOf(position, answers, items) {
  let got = 0, max = 0;
  for (const it of Array.isArray(items) ? items : []) {
    const w = weightOf(position, it.n - 1, answers?.[it.n - 1]?.q);
    if (w > 0 && Number.isFinite(Number(it.score))) { got += Number(it.score) * w; max += 10 * w; }
  }
  return max ? { got, max } : null;
}
