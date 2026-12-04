import './admin.css';
import { cookies } from 'next/headers';
import { LIMITED_ROLES, adminConfigured, atLeast, canControl, getSessionRaw } from '../../lib/admin';
import { topRoleLabel } from '../../lib/roles';
import { getPanelState, lockText, scheduleText } from '../../lib/settings';
import { adminDb } from '../../lib/admin';
import { NAV_COOKIE, navOf } from '../../lib/theme';
import AdminNav from './AdminNav';
import LockedScreen from './LockedScreen';
import MaintenanceNotice from './MaintenanceNotice';
import LoginForm from './LoginForm';
import PasskeySetup from './PasskeySetup';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Admin | NeonTiers', robots: { index: false, follow: false } };

export default async function AdminLayout({ children }) {
  const jar = await cookies();
  if (!adminConfigured()) {
    return <div className="adm" data-theme="dark"><div className="adm-wrap"><p className="adm-err">Az admin nincs beállítva: add meg az ADMIN_SESSION_SECRET és SUPABASE_SERVICE_KEY változókat (és futtasd le az sql/full_setup.sql fájlt).</p></div></div>;
  }
  const session = await getSessionRaw();
  if (!session) {
    const panel = await getPanelState(adminDb());
    return <div className="adm" data-theme="dark"><LoginForm notice={panel.anyLocked ? lockText(panel) : panel.scheduled ? scheduleText(panel) : null} /></div>;
  }
  if (session.locked) return <div className="adm" data-theme="dark"><LockedScreen notice={session.locked.discord || lockText(session.locked.state, session.locked.role)} /></div>;
  if (session.needsPasskey) return <div className="adm" data-theme="dark"><PasskeySetup name={session.displayName} /></div>;
  const panel = await getPanelState(adminDb());
  const manager = canControl(session);
  return (
    <div className="adm adm-shell" data-theme="dark" data-nav={navOf(jar.get(NAV_COOKIE)?.value)}>
      <AdminNav user={session.displayName} head={session.mcUuid || session.mcName || ''} role={topRoleLabel(session.roles || [session.role]).toUpperCase()} canManage={atLeast(session, 'admin')} canControl={canControl(session)} canLogs={atLeast(session, 'coowner')} canQuests={atLeast(session, 'manager')} canBans={atLeast(session, 'regulator')} limited={LIMITED_ROLES.includes(session.role)} moderator={session.role === 'moderator'} />
      <div className="adm-wrap">
        {manager && panel.anyLocked && <MaintenanceNotice {...lockText(panel)} manager />}
        {panel.scheduled && <MaintenanceNotice {...scheduleText(panel)} manager={manager} />}
        {children}
      </div>
    </div>
  );
}
