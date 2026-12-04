// Automatikus küldetés-jutalmak. Minden jutalom egyedi `ref` kulccsal kerül a naplóba (quest_ledger.ref unique),
// így ugyanaz a jutalom kétszer nem adható ki, akárhányszor nyitják meg az oldalt.
// A napló-sor és az egyenleg a quest_apply SQL függvényben EGY tranzakcióban változik (sql/quests.sql),
// ezért az egyenleg és a napló nem csúszhat szét.
import { QUEST_DEFS, questMissing } from './quests';

const def = (id) => QUEST_DEFS.find((q) => q.id === id);
const pad = (n) => String(n).padStart(2, '0');

export function isoWeek(d) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dow = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dow);
  const y = t.getUTCFullYear();
  const w = Math.ceil(((t - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${pad(w)}`;
}
export const weekAgo = (d, n = 1) => new Date(d.getTime() - n * 7 * 86400000);

// Egymást követő hetek száma. Ha az aktuális hét még nincs meg, a múlt héttől számol.
export function streakRun(weeks, now = new Date()) {
  let d = now;
  if (!weeks.has(isoWeek(d))) d = weekAgo(d);
  let run = 0;
  while (weeks.has(isoWeek(d)) && run < 200) { run++; d = weekAgo(d); }
  return run;
}

// A hetek a naplóból: `week:<id>:<hét>` sorok (a manager által beállított jelölők is ilyenek, 0 összeggel),
// levonva a `weekvoid:<id>:<hét>` (manager által érvénytelenített) heteket. A pénzt érintő sort a manager sosem törli,
// csak érvényteleníti, így a napló végig összhangban marad az egyenleggel.
export async function loadWeeks(db, discordId) {
  const rows = await db.from('quest_ledger').select('ref').eq('discord_id', discordId).like('ref', 'week%').limit(1000);
  if (rows.error) return { error: rows.error, weeks: new Set(), added: new Set(), voided: new Set() };
  const added = new Set(), voided = new Set();
  for (const r of rows.data || []) {
    const [kind, , ...rest] = String(r.ref).split(':');
    if (kind === 'week') added.add(rest.join(':'));
    else if (kind === 'weekvoid') voided.add(rest.join(':'));
  }
  return { weeks: new Set([...added].filter((w) => !voided.has(w))), added, voided };
}

/** Jóváírás a naplóval együtt, atomikusan. true = kiadva, false = már ki volt adva / hiba. */
async function award(db, id, quest, source, ref) {
  const r = await db.rpc('quest_apply', { p_id: id, p_delta: quest.reward, p_source: source, p_note: 'Automatikus jutalom', p_ref: ref });
  if (r.error) {
    if (!questMissing(r.error)) console.error('quest award:', r.error.message);
    return false;
  }
  return r.data !== null; // null: ez a ref már ki volt adva
}

export async function settleQuests(db, { discordId, username, weekDone, now = new Date() }) {
  const out = { run: 0 };
  if (!discordId) return out;
  const wk = isoWeek(now);

  // A manager érvénytelenítette erre a hétre a heti célt: ne fizesse ki újra automatikusan.
  const voided = await db.from('quest_ledger').select('id', { count: 'exact', head: true }).eq('ref', `weekvoid:${discordId}:${wk}`);
  if (weekDone && !voided.error && !voided.count) await award(db, discordId, def('weekly'), 'Küldetés: Heti cél teljesítése (' + wk + ')', `week:${discordId}:${wk}`);

  // Streak: egymást követő hetek a naplóból
  const { error, weeks } = await loadWeeks(db, discordId);
  if (!error) {
    const run = streakRun(weeks, now);
    out.run = run;
    if (weeks.has(wk) && run >= 4 && run % 4 === 0) await award(db, discordId, def('streak'), `Küldetés: Streak (${run} hét)`, `streak:${discordId}:${wk}`);
  }

  // Tiszta hónap: az előző hónapért, a hónap első napjától (késve is, ha csak később nyitják meg)
  const py = now.getUTCMonth() === 0 ? now.getUTCFullYear() - 1 : now.getUTCFullYear();
  const pm = now.getUTCMonth() === 0 ? 12 : now.getUTCMonth();
  const key = `${py}-${pad(pm)}`;
  const ref = `clean:${discordId}:${key}`;
  const done = await db.from('quest_ledger').select('id', { count: 'exact', head: true }).eq('ref', ref);
  if (!done.error && !done.count) {
    const from = new Date(Date.UTC(py, pm - 1, 1)).toISOString();
    const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
    const q = (t, k, v) => db.from(t).select('id', { count: 'exact', head: true }).eq(k, v).eq('kind', 'warn').gte('created_at', from).lt('created_at', to);
    const [a, t] = await Promise.all([username ? q('admin_warnings', 'username', String(username).toLowerCase()) : { count: 0 }, q('tester_warnings', 'discord_id', discordId)]);
    // a törölt figyelmeztetés már nincs a táblában, ezért nem számít: a hónap tiszta marad
    if (!a.error && !t.error && !(a.count || 0) && !(t.count || 0)) await award(db, discordId, def('clean'), `Küldetés: Tiszta hónap (${key})`, ref);
  }
  return out;
}
