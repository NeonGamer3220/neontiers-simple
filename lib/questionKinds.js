// A jelentkezési kérdések fajtái. Egy helyen van, hogy az AI pontozás és az admin felület ugyanazt tekintse "tény / zárt" kérdésnek.
// Tiszta, függőség nélküli modul: a kliens (ApplicationsManager) és a szerver (aiReview) is importálja.

// Tény / adat jellegű kérdések: nem pontozza az AI (súly 0), és a rövid válasz teljes értékű (név, kor, igen / nem, ...).
export const FACT_RE = /(milyen játékmód|amely játékmód|mindegyikből|ismered a szabályzat|be is tudod|hány éves|felhasználóneved|mennyi időt|milyen gyakran|hetente|hány órát|mikrofon|mikor vagy általában|elfogadom|tudomásul veszem|kijelentem)/i;

// További kérdések, amelyekre a természetes válasz is rövid (igen / nem, egy név, egy időtartam, választás két lehetőség közül).
// Ezek AI pontozását ez NEM érinti (pl. a Regulátor "moderálás vagy tier-ellenőrzés" kérdést az AI továbbra is pontozza), csak a "rövid válasz" jelzést.
const SHORT_OK_RE = /(mióta vagy|tisztában vagy|be\s?tudod|le vagy tesztelve|tudsz helyesen|tudsz ss|van-e valami|van valami egyéb|van még valami|van jó |van moderátori|elfogadod|moderálás vagy|tier-?ek ellenőrzése|mikor vagy|szóbeli|ellenőrzés\))/i;

export const isFactQuestion = (q) => FACT_RE.test(String(q || ''));

// A válasz természetes módon lehet rövid? (tény, zárt vagy választós kérdés)
export const shortIsFine = (q) => isFactQuestion(q) || SHORT_OK_RE.test(String(q || ''));

// Ennél rövidebb válasz egy KIFEJTŐS kérdésre feltűnően kevés (az egyszavas "nem tudom", "kitiltom" jellegűek).
export const OPEN_MIN_CHARS = 30;

// Mit érdemes jelezni a staffnak egy válaszról? null = semmit; 'empty' = üres válasz; 'short' = kifejtős kérdésre feltűnően rövid.
// Zárt / tény kérdésre a rövid válasz (pl. "knyx", "14", "Igen") sosem gyanús, ezért arra nem jelzünk rövidséget.
export function answerFlag(q, a) {
  const len = String(a ?? '').trim().length;
  if (!len) return 'empty';
  if (shortIsFine(q)) return null;
  return len < OPEN_MIN_CHARS ? 'short' : null;
}

export const FLAG_LABEL = { empty: 'Üres válasz', short: 'Rövid válasz' };

// Összesítő a fejlécbe: hány kifejtős válasz rövid / hány üres.
export function countFlags(answers) {
  const out = { short: 0, empty: 0 };
  for (const x of Array.isArray(answers) ? answers : []) {
    const f = answerFlag(x?.q, x?.a);
    if (f) out[f]++;
  }
  return out;
}
