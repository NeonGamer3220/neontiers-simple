'use client';
import { useEffect, useRef, useState } from 'react';
import { bustFallbackUrl, bustUrl } from '../lib/head';

export default function Bust({ id, size = 128, className, width, height, loading, fetchPriority }) {
  const [stage, setStage] = useState(0);
  const ref = useRef(null);
  useEffect(() => setStage(0), [id, size]);
  useEffect(() => {
    const el = ref.current;
    if (el && el.complete && el.naturalWidth === 0) setStage((s) => Math.min(s + 1, 2));
  }, [id, size, stage]);
  if (stage > 1) return <span className={className} style={{ width, height, display: 'inline-block' }} aria-hidden="true" />;
  return (
    <img
      ref={ref}
      className={className}
      src={stage === 0 ? bustUrl(id, size) : bustFallbackUrl(id, size)}
      alt=""
      width={width}
      height={height}
      loading={loading}
      fetchPriority={fetchPriority}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setStage((s) => Math.min(s + 1, 2))}
    />
  );
}
