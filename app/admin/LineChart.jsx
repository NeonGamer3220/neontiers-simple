'use client';
import { useRef, useState } from 'react';

export default function LineChart({ labels, dates, lines, extra = [] }) {
  const W = 1000, H = 300, L = 40, R = 12, T = 12, B = 30;
  const max = Math.max(4, ...lines.flatMap((l) => l.values));
  const top = Math.ceil(max / 4) * 4;
  const x = (i) => (labels.length < 2 ? (L + W - R) / 2 : L + (i * (W - L - R)) / (labels.length - 1));
  const y = (v) => T + (H - T - B) * (1 - v / top);
  const every = Math.max(1, Math.ceil(labels.length / 8));
  const box = useRef(null);
  const [hover, setHover] = useState(null);

  const pick = (e) => {
    const r = box.current?.getBoundingClientRect();
    if (!r || !r.width) return;
    const vx = ((e.clientX - r.left) / r.width) * W;
    let best = 0, d = Infinity;
    for (let i = 0; i < labels.length; i++) { const dd = Math.abs(x(i) - vx); if (dd < d) { d = dd; best = i; } }
    setHover(best);
  };

  const rows = hover === null ? [] : [...lines, ...extra];
  const leftPct = hover === null ? 0 : (x(hover) / W) * 100;
  return (
    <div className="adm-chartBox" ref={box} onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="adm-chart" role="img" aria-label="Diagram">
        {[0, 1, 2, 3, 4].map((i) => {
          const v = (top / 4) * i;
          return <g key={i}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} style={{ stroke: 'rgb(var(--fg) / 8%)' }} /><text x={L - 10} y={y(v) + 4} textAnchor="end" className="adm-axis">{v}</text></g>;
        })}
        {labels.map((l, i) => (i % every === 0 || i === labels.length - 1) && (
          <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'} className="adm-axis">{l}</text>
        ))}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} style={{ stroke: 'rgb(var(--fg) / 25%)' }} strokeDasharray="4 4" />}
        {lines.map((l) => (
          <g key={l.name}>
            <polyline fill="none" stroke={l.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points={l.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
            {labels.length < 12 && l.values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r="3.5" fill={l.color} />)}
            {hover !== null && <circle cx={x(hover)} cy={y(l.values[hover])} r="6" fill={l.color} style={{ stroke: 'var(--card)' }} strokeWidth="2.5" />}
          </g>
        ))}
      </svg>
      {hover !== null && (
        <div className={'adm-tip' + (leftPct > 60 ? ' left' : '')} style={{ left: `${leftPct}%` }} role="status">
          <b>{dates?.[hover] || labels[hover]}</b>
          {rows.map((l) => <span key={l.name}><i style={{ background: l.color }} />{l.name}<em>{l.values[hover]}</em></span>)}
        </div>
      )}
    </div>
  );
}
