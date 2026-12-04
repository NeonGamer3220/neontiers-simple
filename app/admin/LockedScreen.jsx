'use client';
import { useRouter } from 'next/navigation';
import Logo from './Logo';
import { clearData } from './dataCache';
import MaintenanceNotice from './MaintenanceNotice';

export default function LockedScreen({ notice }) {
  const router = useRouter();
  const logout = async () => { await fetch('/api/admin/logout', { method: 'POST' }); clearData(); router.refresh(); };
  return (
    <div className="adm-loginPage">
      <div className="adm-loginCard">
        <div className="adm-loginLogo"><Logo size={84} /></div>
        <MaintenanceNotice {...notice} />
        <button className="adm-btn big" type="button" onClick={() => router.refresh()}>Újrapróbálom</button>
        <button className="adm-btn soft" type="button" onClick={logout}>Kilépés</button>
      </div>
    </div>
  );
}
