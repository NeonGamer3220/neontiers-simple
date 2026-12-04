import { tierColor } from '../lib/tiers';

export default function TierIcon({ tier, size = 'md', className = '' }) {
  if (!tier) return null;
  if (tier === 'BANNED') {
    return (
      <span className={`banTag ${size} ${className}`.replace(/\s+/g, ' ').trim()} aria-label="Kitiltva" role="img">
        <svg viewBox="0 0 16 16" width="1em" height="1em" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="8" cy="8" r="6" /><path d="M3.8 12.2 12.2 3.8" />
        </svg>
        <span aria-hidden="true">Kitiltva</span>
      </span>
    );
  }
  const c = tierColor(tier);
  return (
    <span className={`tierIcon ${size} ${className}`.replace(/\s+/g, ' ').trim()} style={{ '--c': c }} aria-label={tier} role="img">
      <span aria-hidden="true">{tier}</span>
    </span>
  );
}
