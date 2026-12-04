import { fmtPoints, nextTitle } from '../lib/tiers';

export default function TitleProgress({ points, compact = false }) {
  const { cur, next, need, pct } = nextTitle(points);
  return (
    <div className={'tprog' + (compact ? ' compact' : '')} style={{ '--tc': cur.color, '--nc': (next || cur).color }}>
      <div className="tprogTop">
        <span className="tprogCur"><img src={cur.icon} alt="" width="22" height="22" />{cur.name}</span>
        {next ? <span className="tprogNext">{next.name}<img src={next.icon} alt="" width="22" height="22" /></span> : <span className="tprogNext">Legmagasabb cím 👑</span>}
      </div>
      <div className="tprogBar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{ width: `${pct}%` }} /></div>
      <div className="tprogNote">
        {next ? <><b>{fmtPoints(need)} pont</b> kell a(z) <b style={{ color: next.color }}>{next.name}</b> címig <span>({fmtPoints(next.min)} pont)</span></> : 'Elérted a legmagasabb címet.'}
      </div>
    </div>
  );
}
