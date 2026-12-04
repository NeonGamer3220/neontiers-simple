'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

// Moderációs előzmény keresése Minecraft név vagy Discord ID alapján (admin+).
export default function ProfileSearch({ initial = '', compact = false }) {
  const router = useRouter();
  const [q, setQ] = useState(initial);
  const go = () => { const v = q.trim(); if (v.length >= 2) router.push(`/admin/bannok/jatekos/${encodeURIComponent(v)}`); };
  return (
    <div className={'bp-search' + (compact ? ' compact' : '')}>
      {!compact && <div className="bp-searchT"><b>Moderációs előzmény</b><span>Kitiltások, strike-ok, fellebbezések és események egy helyen. Csak admin és afeletti rang látja.</span></div>}
      <div className="bp-searchF">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4" /></svg>
        <input className="adm-input" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()}
          placeholder="Minecraft név vagy Discord ID" aria-label="Moderációs előzmény keresése" maxLength={40} />
        <button type="button" className="adm-btn" onClick={go} disabled={q.trim().length < 2}>Megnyitás</button>
      </div>
    </div>
  );
}
