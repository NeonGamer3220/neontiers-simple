'use client';
import { useEffect, useState } from 'react';
import AccountManager from './AccountManager';
import WorkPanel from './WorkPanel';

export default function StaffManager({ accounts = null, canWork = false }) {
  const [tab, setTab] = useState('fiokok');
  useEffect(() => { if (canWork && window.location.hash === '#munka') setTab('munka'); }, [canWork]);
  const pick = (t) => { setTab(t); try { history.replaceState(null, '', t === 'munka' ? '#munka' : window.location.pathname); } catch {} };

  return (
    <>
      <div className="adm-top">
        <div>
          <h1 className="adm-title">Staffok</h1>
          <p className="adm-lead">{tab === 'munka' ? 'A staffok munkája: teszterek, tesztek és aktivitás.' : 'A staff fiókok kezelése: létrehozás, rangok, biztonság és figyelmeztetések.'}</p>
        </div>
        {canWork && (
          <div className="adm-seg" role="tablist">
            <button role="tab" aria-selected={tab === 'fiokok'} className={tab === 'fiokok' ? 'on' : ''} onClick={() => pick('fiokok')}>Fiókok</button>
            <button role="tab" aria-selected={tab === 'munka'} className={tab === 'munka' ? 'on' : ''} onClick={() => pick('munka')}>Munka</button>
          </div>
        )}
      </div>
      {tab === 'fiokok' && (
        <>
          <p className="adm-note">Admin és manager rangot, valamint admin és manager fiókot csak manager kezelhet; admin csak teszter, moderátor és regulátor rangot adhat. A saját rangodat nem módosíthatod. A belépéskor a kis- és nagybetű nem számít, a panelen a rendes írásmód látszik.</p>
          <AccountManager initial={accounts} />
        </>
      )}
      {tab === 'munka' && canWork && <WorkPanel />}
    </>
  );
}
