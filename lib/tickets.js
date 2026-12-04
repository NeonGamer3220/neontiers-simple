import { adminDb, atLeast, canControl, closedDays } from './admin';

export const TYPE_LABEL = {
  test: 'Várólista teszt', high: 'Magas teszt', help: 'Általános ticket', partner: 'Partnerségi ticket',
  ban_appeal: 'Kitiltás fellebbzés', tgf: 'TGF', staff_report: 'Staff jelentés', tier_account: 'Tier és fiók',
};

// Legalacsonyabb rang, amelyik látja az adott fajtát (ugyanaz, mint a Discord botban):
// Általános: moderátor+ · Kitiltás fellebbzés, Tier és fiók: regulátor+ · TGF, Staff jelentés: admin+
// Partnerkedés: a weboldalon nincs Partner Manager rang, ezért admin+ (Discordon a Partner Manager veszi át)
export const TYPE_MIN_ROLE = {
  test: 'tester', high: 'regulator', help: 'moderator', partner: 'admin',
  ban_appeal: 'regulator', tier_account: 'regulator', tgf: 'admin', staff_report: 'admin',
};
export const canSeeType = (session, type) => atLeast(session, TYPE_MIN_ROLE[type] || 'manager');
export const visibleTypes = (session) => Object.keys(TYPE_MIN_ROLE).filter((t) => canSeeType(session, t));

export const loadTicketRows = () => fetchRows(30);
export async function listTickets(session) { return shapeTickets(session, await loadTicketRows()); }

async function fetchRows(maxDays) {
  const db = adminDb();
  const since = new Date(Date.now() - maxDays * 86400000).toISOString();
  const base = 'channel_id,type,gamemode,mc_name,player_name,subject,status,claimed_by,co_claimed_by,closed_by,opened_at,closed_at';
  const run = (cols) => Promise.all([
    db.from('tickets').select(cols).eq('status', 'open').order('opened_at', { ascending: false }).limit(500),
    db.from('tickets').select(cols).eq('status', 'closed').gte('closed_at', since).order('opened_at', { ascending: false }).limit(1000),
    db.from('staff').select('discord_id,name'),
  ]);
  const extra = 'claimed_at,last_staff_at,last_staff_by,last_staff_text,last_player_at'; // bot/sql/migrations/031_ticket_staff_msg.sql
  let [open, closed, staff] = await run(`${base},reopened_to,answers,${extra}`);
  if (open.error || closed.error) [open, closed, staff] = await run(`${base},reopened_to,answers`);
  if (open.error || closed.error) [open, closed, staff] = await run(`${base},reopened_to`);
  if (open.error || closed.error) [open, closed, staff] = await run(base);
  if (open.error || closed.error) throw open.error || closed.error;
  return { open: open.data, closed: closed.data, staff: staff.data || [] };
}

export function shapeTickets(session, rows) {
  const since = new Date(Date.now() - closedDays(session) * 86400000).toISOString();
  const names = Object.fromEntries(rows.staff.map((s) => [s.discord_id, s.name]));
  const map = (t) => ({
    id: t.channel_id, type: t.type, gamemode: t.gamemode, name: t.mc_name || t.player_name || '?', discord: t.player_name || '',
    subject: t.subject || '', status: t.status, openedAt: t.opened_at, closedAt: t.closed_at,
    mine: Boolean(session.discordId && (t.claimed_by === session.discordId || t.co_claimed_by === session.discordId)),
    claimedBy: t.claimed_by ? [t.claimed_by, t.co_claimed_by].filter(Boolean).map((x) => names[x] || 'ismeretlen').join(', ') : null,
    closedBy: t.closed_by ? names[t.closed_by] || 'ismeretlen' : null,
    reopenedTo: t.reopened_to || null,
    claimedAt: t.claimed_at || null,
    lastStaff: t.last_staff_at && t.last_staff_text ? { at: t.last_staff_at, by: t.last_staff_by || 'staff', text: String(t.last_staff_text).slice(0, 240) } : null,
    lastPlayerAt: t.last_player_at || null,
    answers: Array.isArray(t.answers) ? t.answers.filter((x) => x && x.q).map((x) => ({ q: String(x.q), a: String(x.a ?? '') })) : [],
  });
  const ok = (t) => canSeeType(session, t.type);
  return {
    open: rows.open.filter(ok).map(map),
    closed: rows.closed.filter((t) => ok(t) && t.closed_at && t.closed_at >= since).map(map),
    days: closedDays(session),
    types: visibleTypes(session),
    canManage: atLeast(session, 'regulator'),
    canDelete: canControl(session),
  };
}
