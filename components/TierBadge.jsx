import GmIcon from './GmIcon';
import TierIcon from './TierIcon';
import { POINTS, fmtPoints, tierColor } from '../lib/tiers';

export default function TierBadge({ gm, tier }) {
  if (!tier) {
    return (
      <span className="tb empty" aria-label={`${gm.label}: nincs tier`}>
        <span className="ico"><GmIcon slug={gm.slug} label={gm.label} size={24} /></span>
        <span className="tl" aria-hidden="true"><span className="tierIcon sm empty"><span>–</span></span></span>
        <span className="tip">{gm.label} · nincs tier</span>
      </span>
    );
  }
  const c = tierColor(tier);
  const style = { '--c': c, '--bc': c, '--bg2': c + '26' };
  return (
    <span className="tb" style={style} aria-label={`${gm.label} ${tier}`}>
      <span className="ico"><GmIcon slug={gm.slug} label={gm.label} size={24} /></span>
      <span className="tl"><TierIcon tier={tier} size="sm" /></span>
      <span className="tip">{gm.label} · {tier} · {fmtPoints(POINTS[tier])} pont</span>
    </span>
  );
}
