import GmIcon from './GmIcon';
import { fmtPoints, gmShort, tierColor } from '../lib/tiers';

// Radar: a 13 játékmód, a távolság a tier létrán elfoglalt hely (LT5 = közel a középhez, HT1 = a szélén). Szerveroldalon rajzolt SVG, JS nélkül.
const C = 120, R = 74, ICON_R = 102;
const ang = (i, n) => (-Math.PI / 2) + (i * 2 * Math.PI) / n;
const pt = (i, n, r) => [C + r * Math.cos(ang(i, n)), C + r * Math.sin(ang(i, n))];
const poly = (n, r) => Array.from({ length: n }, (_, i) => pt(i, n, r).map((v) => v.toFixed(1)).join(',')).join(' ');

export default function ProfileRadar({ modes }) {
  const n = modes.length;
  const shape = modes.map((m, i) => pt(i, n, (R * m.level) / 10).map((v) => v.toFixed(1)).join(',')).join(' ');
  return (
    <div className="plyRadar" role="img" aria-label={'Játékmódok: ' + modes.filter((m) => m.tier).map((m) => `${m.label} ${m.tier}`).join(', ')}>
      <svg viewBox="0 0 240 240" aria-hidden="true" style={{ pointerEvents: 'auto' }}>
        {[0.25, 0.5, 0.75, 1].map((k) => <polygon key={k} points={poly(n, R * k)} className="plyRing" />)}
        {modes.map((m, i) => { const [x, y] = pt(i, n, R); return <line key={m.slug} x1={C} y1={C} x2={x.toFixed(1)} y2={y.toFixed(1)} className="plyAxis" />; })}
        <polygon points={shape} className="plyShape" />
        {modes.map((m, i) => {
          if (!m.tier) return null;
          const [x, y] = pt(i, n, (R * m.level) / 10);
          return <circle key={m.slug} cx={x.toFixed(1)} cy={y.toFixed(1)} r="3.6" fill={tierColor(m.tier)} className="plyDot"><title>{`${gmShort(m.slug, m.label)}: ${m.tier}, ${fmtPoints(m.points)} pont${m.peak ? ` · peak: ${m.peak}` : ''}`}</title></circle>;
        })}
      </svg>
      {modes.map((m, i) => {
        const [x, y] = pt(i, n, ICON_R);
        return <span key={m.slug} className={'plyRIc' + (m.tier ? '' : ' off')} style={{ left: `${(x / 240) * 100}%`, top: `${(y / 240) * 100}%` }} title={m.tier ? `${gmShort(m.slug, m.label)}: ${m.tier}, ${fmtPoints(m.points)} pont${m.peak ? ` · peak: ${m.peak}` : ''}` : `${gmShort(m.slug, m.label)}: nincs tier`}><GmIcon slug={m.slug} size={20} /></span>;
      })}
    </div>
  );
}
