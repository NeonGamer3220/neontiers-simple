export const PM_TITLE = 'Partner Manager jelentkezés';
export const PM_INTRO = 'Szeretnél a NeonTiers partnerségeivel foglalkozni? Töltsd ki az alábbi űrlapot, és a jelentkezésedet a staff átnézi (elfogadás esetén szóbeli meghallgatás következik). Őszintén válaszolj, nincs rossz válasz.';

export const AVAILABILITY = [
  'Hétköznap délelőtt', 'Hétköznap délután', 'Hétköznap este',
  'Hétvégén délelőtt', 'Hétvégén délután', 'Hétvégén este',
];

export const QUESTIONS = [
  { id: 'age', label: 'Hány éves vagy?', type: 'text', min: 1, max: 3, short: true, placeholder: 'pl. 17' },
  { id: 'mic', label: 'Van jó mikrofonod?', type: 'radio', options: ['Igen, jó minőségű', 'Igen, de közepes minőségű', 'Nincs'] },
  { id: 'hours', label: 'Hetente körülbelül hány órát tudnál rááldozni?', type: 'select', options: ['1–3 óra', '3–7 óra', '7–14 óra', '14 óránál többet'] },
  { id: 'experience', label: 'Milyen tapasztalatod van partnerségek, közösségkezelés vagy hasonló területen?', type: 'textarea', min: 20, max: 1000, placeholder: 'Pl. vezettél / moderáltál szervert, kezeltél partnereket, szerveztél eseményt…' },
  { id: 'why', label: 'Miért szeretnél Partner Manager lenni?', type: 'textarea', min: 20, max: 1000 },
  { id: 'scenario', label: 'Egy szerver partnerséget ajánl, de a közösségük hangneme vitatható. Mit tennél?', type: 'textarea', min: 20, max: 1000 },
  { id: 'extra', label: 'Van még valami, amit tudnunk kellene rólad?', type: 'textarea', max: 1000, optional: true },
];

export const AGREEMENTS = [
  { id: 'rules', text: 'Elfogadom a szabályzatot.', link: { href: '/dokumentumok/tesztelesi-szabalyzat', label: 'Szabályzat megnyitása' } },
  { id: 'review', text: 'Tudomásul veszem, hogy a staff a válaszaim alapján értékel engem.' },
  { id: 'truth', text: 'Kijelentem, hogy a válaszaim a valóságnak megfelelnek.' },
];

export const MC_NAME = /^[A-Za-z0-9_]{3,16}$/;

export function validatePartnerForm(b) {
  if (!b || typeof b !== 'object') return { error: 'Hibás kérés.' };
  const s = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const discord = s(b.discord, 40);
  const mc = s(b.mc, 16);
  if (discord.length < 2) return { error: 'Add meg a Discord nevedet.' };
  if (!MC_NAME.test(mc)) return { error: 'A Minecraft név 3–16 karakter lehet (betű, szám, alsóvonás).' };
  const availability = Array.isArray(b.availability) ? [...new Set(b.availability.filter((a) => AVAILABILITY.includes(a)))] : [];
  if (!availability.length) return { error: 'Jelölj be legalább egy elérhetőségi sávot.' };
  const note = s(b.availNote, 300);
  const answers = [];
  for (const q of QUESTIONS) {
    const raw = s(b.answers?.[q.id], q.max || 1000);
    if (!raw) {
      if (q.optional) continue;
      return { error: `Kérlek válaszolj erre: ${q.label}` };
    }
    if ((q.type === 'radio' || q.type === 'select') && !q.options.includes(raw)) return { error: `Hibás válasz: ${q.label}` };
    if (q.min && raw.length < q.min) return { error: `Kicsit bővebben válaszolj (legalább ${q.min} karakter): ${q.label}` };
    if (q.id === 'age' && !/^\d{1,3}$/.test(raw)) return { error: 'A kor számmal adandó meg.' };
    answers.push({ q: q.label, a: raw });
  }
  for (const a of AGREEMENTS) if (b.agree?.[a.id] !== true) return { error: 'A beküldéshez mindhárom nyilatkozatot el kell fogadnod.' };
  const times = availability.join(', ') + (note ? ` — ${note}` : '');
  return { value: { discord, mc, availability, answers: [{ q: 'Mikor vagy általában elérhető?', a: times }, ...answers, ...AGREEMENTS.map((a) => ({ q: a.text, a: 'Elfogadva' }))] } };
}
