import { adminDb, atLeast, getStaffSession } from '../../../lib/admin';
import { questMissing } from '../../../lib/quests';
import { getDashboard } from '../../../lib/stats';
import { settleQuests } from '../../../lib/questRewards';
import { derivedBalance, getBalance, loadShop, pendingPurchaseCount, repairBalance, soldCounts } from '../../../lib/questAdmin';
import QuestShop from './QuestShop';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Küldetések | NeonTiers admin' };

export default async function QuestsPage() {
  const session = await getStaffSession();
  if (!session) return null;
  const db = adminDb();
  const id = session.discordId || '';
  let me = null;
  try { me = (await getDashboard(session, 'week')).points?.me || null; } catch (e) { console.error('quests dashboard:', e?.message || e); }
  let run = 0;
  try { run = (await settleQuests(db, { discordId: id, username: session.username, weekDone: Boolean(me?.done) })).run; } catch (e) { console.error('quests settle:', e?.message || e); }
  // Önjavítás: ha az egyenleg eltér a napló + vásárlások szerinti értéktől (pl. régi, nem atomikus jóváírásból), a napló a hiteles.
  if (id) {
    try {
      const [der, cur] = await Promise.all([derivedBalance(db, id), getBalance(db, id)]);
      if (!der.error && !cur.error && der.derived >= 0 && cur.balance !== der.derived) {
        console.warn(`quest egyenleg javítva: ${id} ${cur.balance} -> ${der.derived}`);
        await repairBalance(db, id);
      }
    } catch (e) { console.error('quests heal:', e?.message || e); }
  }
  const [wal, buys, warnT, warnA, ledger] = id || session.username ? await Promise.all([
    db.from('quest_wallets').select('balance').eq('discord_id', id).maybeSingle(),
    db.from('quest_purchases').select('id,item,price,created_at').eq('discord_id', id).order('id', { ascending: false }).limit(50),
    id ? db.from('tester_warnings').select('created_at,reason,suggestion,issued_by,expires_at').eq('discord_id', id).eq('kind', 'warn').order('created_at', { ascending: false }).limit(50) : { data: [] },
    session.username ? db.from('admin_warnings').select('created_at,reason,suggestion,issued_by,expires_at').eq('username', String(session.username).toLowerCase()).eq('kind', 'warn').order('created_at', { ascending: false }).limit(50) : { data: [] },
    id ? db.from('quest_ledger').select('id,amount,source,note,created_at').eq('discord_id', id).order('id', { ascending: false }).limit(100) : { data: [] },
  ]) : [{}, {}, {}, {}, {}];
  // a két tábla (fiók / tesztelő) összefésülése, lejárt figyelmeztetések nélkül
  const now = Date.now();
  const seen = new Set();
  const warns = [...(warnA.data || []), ...(warnT.data || [])]
    .filter((w) => !w.expires_at || new Date(w.expires_at).getTime() > now)
    .filter((w) => { const k = w.created_at + '|' + w.reason; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const missing = questMissing(wal.error) || questMissing(buys.error);
  const [soldBy, shop, staffRes, pending] = await Promise.all([soldCounts(db), loadShop(db), db.from('admins').select('username,discord_id').not('discord_id', 'is', null).order('username'), atLeast(session, 'manager') ? pendingPurchaseCount(db) : 0]);
  const staff = (staffRes.data || []).filter((a) => /^\d{15,22}$/.test(String(a.discord_id))).map((a) => ({ username: a.username, id: String(a.discord_id) }));
  return <QuestShop balance={wal.data?.balance || 0} purchases={buys.data || []} warns={warns} ledger={ledger.data || []} run={run} cleanNow={!warns.some((w) => new Date(w.created_at).getUTCMonth() === new Date().getUTCMonth() && new Date(w.created_at).getUTCFullYear() === new Date().getUTCFullYear())} soldBy={soldBy} items={shop.items} staff={atLeast(session, 'manager') ? staff : []} me={me} missing={missing} hasDiscord={Boolean(id)} selfId={id} role={session.role} isManager={atLeast(session, 'manager')} pending={pending} />;
}
