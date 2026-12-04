import { titleOf } from '../lib/tiers';

export default function TitleTag({ points, className = '', icon = true }) {
  const t = titleOf(points);
  return (
    <span className={('ttl ' + className).trim()} style={{ '--tc': t.color }}>
      {icon && <img className="ttlIcon" src={t.icon} alt="" width="20" height="20" loading="lazy" decoding="async" />}
      {t.name}
    </span>
  );
}
