'use client';
import { useState } from 'react';

// A profil linkjének másolása a vágólapra (a teljes oldalon és a pop-upban is).
export default function CopyLink({ name, className = '', label = 'Link másolása' }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    const url = `${window.location.origin}/jatekosok/${encodeURIComponent(name)}`;
    try { await navigator.clipboard.writeText(url); setDone(true); setTimeout(() => setDone(false), 1600); } catch { /* a vágólap nem elérhető */ }
  };
  return (
    <button type="button" className={('plyCopy ' + className).trim()} onClick={copy} aria-live="polite">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {done ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 00-5.7 0l-3 3A4 4 0 0011 18.7l1-1" /></>}
      </svg>
      {done ? 'Másolva' : label}
    </button>
  );
}
