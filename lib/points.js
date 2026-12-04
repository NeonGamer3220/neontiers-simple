import { addDays, dayKey, weekStart } from './time';

export let POINTS_START = '2026-10-19';
export let PROMOTE_NEEDED = 5;
export let WARN_PENALTY = -10;
export let DEDUPE_HOURS = 24;

export const RANKS = {
  tester: {
    label: 'Teszter',
    goal: 30,
    rules: { test: 3, kiiras: 2, kiirasHigh: 5, ticket: 0, partner: 0 },
  },
  regulator: {
    label: 'Regulátor',
    goal: 40,
    rules: { test: 3, kiiras: 2, kiirasHigh: 5, ticket: 3, partner: 5 },
  },
};

export const TICKET = {
  minMessages: 3,
  minMinutes: 5,
};
export const ticketHandledWell = (row) =>
  Number(row.handler_msgs) >= TICKET.minMessages
  && new Date(row.closed_at) - new Date(row.claimed_at) >= TICKET.minMinutes * 60000;

const DEFAULTS = JSON.parse(JSON.stringify({ startsAt: POINTS_START, promoteNeeded: PROMOTE_NEEDED, warnPenalty: Math.abs(WARN_PENALTY), dedupeHours: DEDUPE_HOURS, ticket: TICKET, ranks: Object.fromEntries(Object.entries(RANKS).map(([k, v]) => [k, { goal: v.goal, ...v.rules }])) }));
export const pointDefaults = () => JSON.parse(JSON.stringify(DEFAULTS));
export const currentPointSettings = () => ({
  startsAt: POINTS_START, promoteNeeded: PROMOTE_NEEDED, warnPenalty: Math.abs(WARN_PENALTY), dedupeHours: DEDUPE_HOURS,
  ticket: { minMessages: TICKET.minMessages, minMinutes: TICKET.minMinutes },
  ranks: Object.fromEntries(Object.entries(RANKS).map(([k, v]) => [k, { goal: v.goal, ...v.rules }])),
});

const num = (v, min, max, int = false) => {
  const n = Number(String(v).replace(',', '.'));
  if (!Number.isFinite(n) || n < min || n > max || (int && !Number.isInteger(n))) return null;
  return Math.round(n * 100) / 100;
};
export function validatePointSettings(i) {
  if (!i || typeof i !== 'object') return { error: 'Hibás kérés.' };
  const out = { ranks: {}, ticket: {} };
  const need = (key, v) => { if (v === null) throw new Error(key); return v; };
  try {
    out.startsAt = /^\d{4}-\d{2}-\d{2}$/.test(String(i.startsAt)) && !Number.isNaN(Date.parse(i.startsAt + 'T12:00:00Z')) ? String(i.startsAt) : need('A pontgyűjtés kezdete (ÉÉÉÉ-HH-NN)', null);
    out.promoteNeeded = need('A TGF-hez szükséges promote pont (1–50, egész)', num(i.promoteNeeded, 1, 50, true));
    out.warnPenalty = need('A figyelmeztetés levonása (0–100)', num(i.warnPenalty, 0, 100));
    out.dedupeHours = need('A duplikáció-védelem (0–168 óra, egész)', num(i.dedupeHours, 0, 168, true));
    out.ticket.minMessages = need('Ticket: minimum üzenet (0–50, egész)', num(i.ticket?.minMessages, 0, 50, true));
    out.ticket.minMinutes = need('Ticket: minimum idő (0–600 perc, egész)', num(i.ticket?.minMinutes, 0, 600, true));
    for (const rank of Object.keys(RANKS)) {
      const r = i.ranks?.[rank] || {};
      out.ranks[rank] = {
        goal: need(`${RANKS[rank].label}: heti cél (1–1000)`, num(r.goal, 1, 1000)),
        test: need(`${RANKS[rank].label}: teszt pont (0–100)`, num(r.test, 0, 100)),
        kiiras: need(`${RANKS[rank].label}: kiírás pont (0–100)`, num(r.kiiras, 0, 100)),
        kiirasHigh: need(`${RANKS[rank].label}: magas kiírás pont (0–100)`, num(r.kiirasHigh, 0, 100)),
        ticket: need(`${RANKS[rank].label}: ticket pont (0–100)`, num(r.ticket, 0, 100)),
        partner: r.partner === undefined ? DEFAULTS.ranks[rank].partner : need(`${RANKS[rank].label}: partnerségi ticket pont (0–100)`, num(r.partner, 0, 100)),
      };
    }
  } catch (e) { return { error: `Hibás érték: ${e.message}.` }; }
  return { value: out };
}

export function applyPointSettings(c) {
  if (!c) return;
  POINTS_START = c.startsAt; PROMOTE_NEEDED = c.promoteNeeded; WARN_PENALTY = -Math.abs(c.warnPenalty); DEDUPE_HOURS = c.dedupeHours;
  TICKET.minMessages = c.ticket.minMessages; TICKET.minMinutes = c.ticket.minMinutes;
  for (const [k, v] of Object.entries(c.ranks)) {
    if (!RANKS[k]) continue;
    const { goal, ...rules } = v;
    RANKS[k].goal = goal; RANKS[k].rules = { ...RANKS[k].rules, ...rules };
  }
}
export const penaltyAbs = () => Math.abs(WARN_PENALTY);

const RULE_NAMES = [
  ['test', 'Teszt (eredménnyel lezárva)'],
  ['kiiras', 'Kiírás (LT5–LT3)'],
  ['kiirasHigh', 'Kiírás (HT3 és fölötte)'],
  ['ticket', 'Jól kezelt ticket (magas tier vagy segítségkérő)'],
  ['partner', 'Jól kezelt partnerségi ticket'],
];

export function ruleInfo(rank) {
  const r = RANKS[rank];
  return {
    rank, label: r.label, goal: r.goal, needed: PROMOTE_NEEDED, dedupeHours: DEDUPE_HOURS,
    ticketNote: r.rules.ticket || r.rules.partner
      ? `A ticket akkor ér pontot, ha te vetted át, nem adtad le, te is zártad le, legalább ${TICKET.minMessages} üzenetet írtál bele, és az átvétel és a lezárás között legalább ${TICKET.minMinutes} perc telt el. Inaktivitás miatt vagy más által lezárt ticket nem számít. Az átvétel és a lezárás önmagában nem ér pontot.${r.rules.partner ? ' A partnerségi ticketre ugyanezek a feltételek vonatkoznak.' : ''}`
      : null,
    lines: [...RULE_NAMES.filter(([k]) => r.rules[k]).map(([k, name]) => [name, r.rules[k]]), ['Figyelmeztetés (szóbeli nem számít)', WARN_PENALTY]],
  };
}

export function buildWeeks(now = new Date()) {
  const cur = weekStart(now);
  const first = weekStart(new Date(POINTS_START + 'T12:00:00Z'));
  if (first > cur) return { weeks: [cur], counts: false };
  const weeks = [];
  for (let w = first; w <= cur; w = addDays(w, 7)) weeks.push(w);
  return { weeks, counts: true };
}

export function scoreWeek(rank, events, warnCount = 0) {
  const R = RANKS[rank].rules;
  const sorted = [...events].sort((a, b) => a.at - b.at);
  const seen = new Map();
  let base = 0;
  for (const e of sorted) {
    if ((e.kind === 'test' || e.kind === 'kiiras') && e.did && e.gm) {
      const key = `${e.did}|${e.gm}|${e.kind}`;
      const prev = seen.get(key);
      if (prev && e.at - prev < DEDUPE_HOURS * 3600000) continue;
      seen.set(key, e.at);
    }
    if (e.kind === 'test') base += R.test;
    else if (e.kind === 'kiiras') base += e.high ? R.kiirasHigh : R.kiiras;
    else if (e.kind === 'ticketOk') base += e.partner ? R.partner : R.ticket;
  }
  const penalty = warnCount * WARN_PENALTY || 0;
  return { pts: Math.max(0, base + penalty), base, penalty };
}

export function standing({ rank, events, warns = [], adjust = 0, weeks, counts }) {
  const cfg = RANKS[rank];
  const slot = (t) => { for (let i = weeks.length - 1; i >= 0; i--) if (t >= weeks[i]) return i; return -1; };
  const evW = weeks.map(() => []);
  const wnW = weeks.map(() => 0);
  for (const e of events) { const i = slot(e.at); if (i >= 0) evW[i].push(e); }
  for (const w of warns) { const i = slot(new Date(w.created_at)); if (i >= 0) wnW[i]++; }

  const last = weeks.length - 1;
  const cur = scoreWeek(rank, evW[last], wnW[last]);
  let earned = 0;
  if (counts) for (let i = 0; i < weeks.length; i++) if (scoreWeek(rank, evW[i], wnW[i]).pts >= cfg.goal) earned++;
  const promote = Math.max(0, earned + adjust);
  const wk = evW[last];
  return {
    rank, pts: cur.pts, penalty: cur.penalty, goal: cfg.goal, done: cur.pts >= cfg.goal,
    earned, adjust, promote, tgf: promote >= PROMOTE_NEEDED,
    test: wk.filter((e) => e.kind === 'test').length,
    kiiras: wk.filter((e) => e.kind === 'kiiras').length,
    magas: wk.filter((e) => e.kind === 'kiiras' && e.high).length,
    tickets: wk.filter((e) => e.kind === 'ticketOk').length,
  };
}
