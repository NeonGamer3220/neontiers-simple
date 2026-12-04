'use client';
import { useEffect, useRef, useState } from 'react';

export default function Logo({ size = 48 }) {
  const ref = useRef(null);
  const [bad, setBad] = useState(false);
  useEffect(() => { const i = ref.current; if (i && i.complete && i.naturalWidth === 0) setBad(true); }, []);
  if (bad) return <span className="adm-logoFb" style={{ width: size, height: size, fontSize: Math.round(size * 0.5) }} aria-label="NeonTiers">L</span>;
  return <img ref={ref} src="/logo.png" alt="NeonTiers" width={size} height={size} className="adm-logoImg" style={{ width: size, height: size }} onError={() => setBad(true)} />;
}
