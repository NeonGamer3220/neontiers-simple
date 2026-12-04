import { getStaffSession, roleLabel } from '../../../lib/admin';
import { loadTicketRows, shapeTickets } from '../../../lib/tickets';
import TicketList from './TicketList';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Ticketek | NeonTiers admin' };

export default async function TicketsPage() {
  const rowsP = loadTicketRows();
  rowsP.catch(() => {});
  const session = await getStaffSession();
  if (!session) return null;
  let initial = null;
  try { initial = shapeTickets(session, await rowsP); } catch (e) { console.error(e); }
  if (!initial) return <p className="adm-err">Nem sikerült betölteni a ticketeket. Lefuttattad a bot 006_dashboard.sql migrációját?</p>;
  return <TicketList initial={initial} guildId={process.env.DISCORD_GUILD_ID || ''} roleName={roleLabel(session.role)} />;
}
