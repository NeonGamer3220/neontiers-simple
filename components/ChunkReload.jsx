'use client';
import { useEffect } from 'react';

// Új deploy után egy régi lapon (vagy a böngésző gyorsítótárából betöltött oldalon) a régi JS darabok 404-et adnak
// (ChunkLoadError). Ilyenkor egyszer újratöltjük az oldalt, hogy az új verziót kapja a látogató.
export default function ChunkReload() {
  useEffect(() => {
    const isChunkError = (e) => {
      const m = String(e?.message || e?.reason?.message || e?.reason || '');
      return e?.reason?.name === 'ChunkLoadError' || e?.error?.name === 'ChunkLoadError' || /Loading chunk [\w-]+ failed|ChunkLoadError|Failed to fetch dynamically imported module/i.test(m);
    };
    const reload = (e) => {
      if (!isChunkError(e)) return;
      try {
        const last = Number(sessionStorage.getItem('lt:chunkReload') || 0);
        if (Date.now() - last < 15000) return; // végtelen újratöltés ellen
        sessionStorage.setItem('lt:chunkReload', String(Date.now()));
      } catch {}
      window.location.reload();
    };
    window.addEventListener('error', reload);
    window.addEventListener('unhandledrejection', reload);
    return () => { window.removeEventListener('error', reload); window.removeEventListener('unhandledrejection', reload); };
  }, []);
  return null;
}
