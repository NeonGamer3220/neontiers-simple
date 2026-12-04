import { LADDER } from './tiers.js';
import { roundName } from './bracket.js';

// Tier javaslat egy befejezett tournament alapján. Csak javaslat: a rögzítés a manageri áttekintés után, külön lépésben történik.
// A szabály egyszerű és átlátható: a megnyert (valódi) meccsek száma adja a javasolt tiert. HT3 vagy afeletti tier csak
// a „Magas eredmény adatai” űrlapon adható ki, ezért a javaslat LT3-nál megáll.
export const TIER_BY_WINS = ['LT5', 'HT5', 'LT4', 'HT4', 'LT3'];
export const PREDICT_CAP = TIER_BY_WINS[TIER_BY_WINS.length - 1];
// Nagy létszámú tournament (legalább ennyi nem diszkvalifikált résztvevő) győztese LT2-t is javasolt kaphat.
// Ez csak tájékoztató javaslat: nem íródik be innen, az LT2 a „Magas eredmény adatai” űrlapon adható ki.
export const BIG_TOURNAMENT_MIN = 32;
export const BIG_WIN_TIER = 'LT2';
export const selectableTiers = () => LADDER.slice(0, LADDER.indexOf(PREDICT_CAP) + 1);

// Walkover, DQ és bye nem számít teljesítménynek (nincs lejátszott meccs mögötte).
const PLAYED = new Set(['normal', 'ff']);
const rank = (t) => LADDER.indexOf(t);

export function predictTiers({ tournament, entries, matches, current = {} }) {
  const total = tournament?.total_rounds || 0;
  const stat = new Map();
  const of = (id) => { if (!stat.has(id)) stat.set(id, { wins: 0, losses: 0 }); return stat.get(id); };
  for (const m of matches || []) {
    if (!m.p1 || !m.p2 || !m.winner || !PLAYED.has(m.result_type || 'normal')) continue;
    const loser = m.winner === m.p1 ? m.p2 : m.p1;
    of(m.winner).wins += 1;
    of(loser).losses += 1;
  }

  const players = (entries || []).filter((e) => !e.disqualified).length;
  const big = players >= BIG_TOURNAMENT_MIN;
  const rows = [];
  for (const e of entries || []) {
    if (e.disqualified) continue;
    const s = stat.get(e.discord_id) || { wins: 0, losses: 0 };
    const champion = Boolean(tournament?.winner_id) && tournament.winner_id === e.discord_id;
    const placement = champion ? 'Győztes' : e.eliminated_round ? `Kiesett: ${roundName(e.eliminated_round, total)}` : '—';
    const cur = current[e.discord_id] || null;
    const base = { discord_id: e.discord_id, mc_name: e.mc_name, wins: s.wins, losses: s.losses, placement, current: cur };

    if (s.wins + s.losses === 0) { rows.push({ ...base, suggested: null, change: 'none', note: 'Nincs lejátszott meccs (bye / walkover), nincs javaslat.', selected: false }); continue; }

    const suggested = TIER_BY_WINS[Math.min(s.wins, TIER_BY_WINS.length - 1)];
    const notes = [];
    let high = null;
    if (s.wins >= TIER_BY_WINS.length) {
      if (big && champion) { high = BIG_WIN_TIER; notes.push(`Nagy tournament (${players} játékos) győztese: ${BIG_WIN_TIER} javasolt. Ez nem íródik be innen, a magas eredmény űrlappal adható ki`); }
      else notes.push(`${PREDICT_CAP} fölé csak a magas eredmény űrlappal léphet`);
    }
    let change = 'new';
    if (cur) {
      if (rank(cur) < 0) { change = 'skip'; notes.push('Nyugdíjazott / nem kezelhető jelenlegi tier'); }
      else if (rank(suggested) > rank(cur)) change = 'up';
      else if (rank(suggested) === rank(cur)) change = 'same';
      else { change = 'lower'; notes.push('A jelenlegi tier magasabb, nem csökkentjük'); }
    }
    rows.push({ ...base, suggested, high, change, note: notes.join('. '), selected: change === 'new' || change === 'up' });
  }
  return rows.sort((a, b) => (b.wins - a.wins) || (a.losses - b.losses) || a.mc_name.localeCompare(b.mc_name));
}
