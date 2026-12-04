import { adminDb, canControl, getSession } from '../../../lib/admin';
import { roleGateStatus } from '../../../lib/discordRoles';
import { penaltyAbs } from '../../../lib/points';
import { MAX_MAINTENANCE_HOURS, MAX_SCHEDULE_DAYS, getPanelState, isPointCustom, loadPointSettings } from '../../../lib/settings';
import ControlPanel from './ControlPanel';
import PointsSettings from './PointsSettings';
import PromoteManager from './PromoteManager';
import SessionsCard from './SessionsCard';
import StrikeSettings from './StrikeSettings';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Kezelőfelület | NeonTiers admin' };

export default async function ControlPage() {
  const session = await getSession();
  if (!session) return null;
  if (!canControl(session)) return <p className="adm-err">A kezelőfelületet csak a manager használhatja.</p>;
  const db = adminDb();
  const [state, points, accRes, staffRes, adjRes] = await Promise.all([
    getPanelState(db),
    loadPointSettings(db),
    db.from('admins').select('username,display_name,role,discord_id').order('username'),
    db.from('staff').select('discord_id,name,is_regulator,is_tester').order('name'),
    db.from('promote_log').select('id,discord_id,delta,reason,created_by,created_at').order('id', { ascending: false }).limit(30),
  ]);
  const accounts = accRes.error ? [] : accRes.data;
  const staff = new Map();
  for (const s of staffRes.data || []) staff.set(s.discord_id, { id: s.discord_id, name: s.name, tag: s.is_regulator ? 'Regulátor' : s.is_tester ? 'Teszter' : '' });
  for (const a of accounts) if (a.discord_id && !staff.has(a.discord_id)) staff.set(a.discord_id, { id: a.discord_id, name: a.display_name || a.username, tag: 'Admin fiók' });
  const staffList = [...staff.values()].sort((a, b) => a.name.localeCompare(b.name, 'hu'));
  const recent = (adjRes.error ? [] : adjRes.data).map((r) => ({ ...r, name: staff.get(r.discord_id)?.name || `Ismeretlen (${r.discord_id})` }));
  const settings = { ...points, warnPenalty: penaltyAbs() };
  const gate = await roleGateStatus();

  return (
    <>
      <div className="adm-top"><div>
        <h1 className="adm-title">Kezelőfelület</h1>
        <p className="adm-lead">Belépések, karbantartás, kijelentkeztetés, kézi promote pontok, valamint (legalul) a pontrendszer és a Strike beállításai.</p>
      </div></div>
      <ControlPanel initial={state} maxHours={MAX_MAINTENANCE_HOURS} maxDays={MAX_SCHEDULE_DAYS} />
      <section className="adm-card">
        <h2 className="adm-h">Discord rang a belépéshez</h2>
        <p className="adm-muted">Rang nélkül nem lehet belépni, ugyanúgy zárva a panel, mint karbantartásnál. A manager fiókot nem ellenőrizzük. A rang ID-kat a környezeti változókban kell megadni (több ID vesszővel); ahol nincs megadva, ott nincs ellenőrzés.</p>
        {gate.off && <p className="adm-err" style={{ marginTop: 12 }}>Az ellenőrzés ki van kapcsolva (DISCORD_LOGIN_CHECK=off).</p>}
        {!gate.off && !gate.ready && <p className="adm-err" style={{ marginTop: 12 }}>Hiányzik a DISCORD_BOT_TOKEN vagy a DISCORD_GUILD_ID, ezért az ellenőrzés nem fut.</p>}
        <div className="adm-scroll" style={{ marginTop: 12 }}>
          <table className="adm-table">
            <thead><tr><th>Szerepkör</th><th>Elvárt rang</th><th>Változó</th><th>Állapot</th></tr></thead>
            <tbody>
              {gate.rows.map((r) => (
                <tr key={r.env}>
                  <td>{r.label}</td><td>{r.rank}</td><td><code>{r.env}</code></td>
                  <td style={{ color: r.active ? 'var(--t-green)' : 'var(--t-yellow)' }}>{r.active ? 'Ellenőrzött' : r.ids ? 'Nem fut' : 'Nincs beállítva, nem ellenőrzött'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <SessionsCard accounts={accounts} me={session.username} />
      <PromoteManager staff={staffList} recent={recent} />
      <PointsSettings initial={settings} custom={isPointCustom()} />
      <StrikeSettings />
    </>
  );
}
