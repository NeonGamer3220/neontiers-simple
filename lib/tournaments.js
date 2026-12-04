import { GAMEMODES } from './tiers';
import { guildId, isSnowflake } from './discord';

export const PREFIX = process.env.TT_TABLE_PREFIX || 'tt_';
export const tt = (db, name) => db.from(PREFIX + name);

export const BRACKET_TYPES = {
  single_random: 'Egyenes kieséses (véletlen sorsolás)',
  single_ordered: 'Egyenes kieséses (jelentkezési sorrend)',
};
export const STATUS_LABELS = {
  created: 'Létrehozva (jelentkezés zárva)',
  open: 'Jelentkezés nyitva',
  closed: 'Jelentkezés lezárva',
  running: 'Folyamatban',
  finished: 'Befejezett',
  cancelled: 'Megszakítva',
};
export const MODES = GAMEMODES.map((g) => g.label);
export const MAX_PLAYERS = 128;
export const MAX_PENDING = 15;

export const ttConfigured = () => isSnowflake(guildId());
export const TABLE_MISSING = ['PGRST205', '42P01'];

export const TOURNAMENT_COLS = 'id,name,mode,max_players,bracket_type,status,current_round,total_rounds,created_at,winner_id::text,signup_channel_id::text,signup_message_id::text';
export const ENTRY_COLS = 'discord_id::text,mc_name,mc_uuid,seed,eliminated_round,disqualified,joined_at';
export const MATCH_COLS = 'id,round,idx,p1::text,p2::text,winner::text,score1,score2,result_type,status';
export const COMMAND_COLS = 'id,type,status,result,requested_by,tournament_id,created_at,processed_at';

const int = (v) => (/^\d{1,9}$/.test(String(v ?? '').trim()) ? Number(v) : null);
const text = (v, lo, hi) => { const s = String(v ?? '').trim(); return s.length >= lo && s.length <= hi ? s : null; };

export function buildPayload(action, b) {
  switch (action) {
    case 'create': {
      const name = text(b.name, 1, 80);
      if (!name) return { error: 'A név 1–80 karakter lehet.' };
      const mode = MODES.find((m) => m === b.mode);
      if (!mode) return { error: 'Ismeretlen játékmód.' };
      const max = int(b.max_players);
      if (!max || max < 2 || max > MAX_PLAYERS) return { error: `A létszám 2 és ${MAX_PLAYERS} között lehet.` };
      if (!BRACKET_TYPES[b.bracket_type]) return { error: 'Ismeretlen bracket típus.' };
      if (!isSnowflake(b.channel_id)) return { error: 'Válaszd ki a jelentkezési üzenet csatornáját.' };
      return { payload: { name, mode, max_players: max, bracket_type: b.bracket_type, channel_id: String(b.channel_id), open_now: b.open_now !== false } };
    }
    case 'edit': {
      const tid = int(b.tournament_id);
      if (!tid) return { error: 'Hibás tournament.' };
      const payload = { tournament_id: tid };
      if (b.name !== undefined) { const n = text(b.name, 1, 80); if (!n) return { error: 'A név 1–80 karakter lehet.' }; payload.name = n; }
      if (b.mode !== undefined) { if (!MODES.includes(b.mode)) return { error: 'Ismeretlen játékmód.' }; payload.mode = b.mode; }
      if (b.bracket_type !== undefined) { if (!BRACKET_TYPES[b.bracket_type]) return { error: 'Ismeretlen bracket típus.' }; payload.bracket_type = b.bracket_type; }
      if (b.max_players !== undefined) { const m = int(b.max_players); if (!m || m < 2 || m > MAX_PLAYERS) return { error: `A létszám 2 és ${MAX_PLAYERS} között lehet.` }; payload.max_players = m; }
      return { payload };
    }
    case 'open': case 'close': case 'start': case 'cancel': case 'delete': {
      const tid = int(b.tournament_id);
      return tid ? { payload: { tournament_id: tid } } : { error: 'Hibás tournament.' };
    }
    case 'kick': {
      const tid = int(b.tournament_id);
      if (!tid || !isSnowflake(b.discord_id)) return { error: 'Hibás kérés.' };
      return { payload: { tournament_id: tid, discord_id: String(b.discord_id) } };
    }
    case 'retickets': {
      const tid = int(b.tournament_id);
      if (!tid) return { error: 'Hibás tournament.' };
      const payload = { tournament_id: tid };
      if (b.match_id !== undefined && b.match_id !== null) { const mid = int(b.match_id); if (!mid) return { error: 'Hibás meccs.' }; payload.match_id = mid; }
      if (b.force === true) payload.force = true;
      return { payload };
    }
    case 'chdelete': {
      const tid = int(b.tournament_id);
      if (!tid) return { error: 'Hibás tournament.' };
      if (!['all', 'closed', 'match'].includes(b.scope)) return { error: 'Ismeretlen törlési mód.' };
      const payload = { tournament_id: tid, scope: b.scope };
      if (b.scope === 'match') { const mid = int(b.match_id); if (!mid) return { error: 'Válassz meccset.' }; payload.match_id = mid; }
      return { payload };
    }
    case 'reopen': {
      const mid = int(b.match_id);
      return mid ? { payload: { match_id: mid } } : { error: 'Hibás meccs.' };
    }
    case 'walkover': {
      const mid = int(b.match_id);
      if (!mid || !isSnowflake(b.winner)) return { error: 'Hibás kérés.' };
      return { payload: { match_id: mid, winner: String(b.winner) } };
    }
    case 'result': {
      const mid = int(b.match_id);
      const sw = int(b.score_winner), sl = int(b.score_loser);
      if (!mid || !isSnowflake(b.winner) || sw === null || sl === null) return { error: 'Hibás kérés.' };
      if (sw > 99 || sl >= sw) return { error: 'A győztesnek nagyobb pontszám kell (0–99).' };
      return { payload: { match_id: mid, winner: String(b.winner), score_winner: sw, score_loser: sl } };
    }
    default: return { error: 'Ismeretlen művelet.' };
  }
}

export const ACTION_LABELS = {
  create: 'Létrehozás', edit: 'Szerkesztés', open: 'Jelentkezés megnyitása', close: 'Jelentkezés lezárása', start: 'Indítás',
  cancel: 'Megszakítás', delete: 'Törlés', kick: 'Játékos eltávolítása', reopen: 'Meccs újranyitása', retickets: 'Csatornák újragenerálása', chdelete: 'Csatornák törlése', result: 'Eredmény rögzítése', walkover: 'Walkover',
};
