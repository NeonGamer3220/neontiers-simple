import { Fragment } from 'react';
import { parseDoc, parseInline } from '../../../lib/docs';

const Inline = ({ text }) => parseInline(text).map((t, i) => (t.t === 'b' ? <b key={i}>{t.v}</b> : t.t === 'code' ? <code key={i}>{t.v}</code> : <Fragment key={i}>{t.v}</Fragment>));

// Cellajelölők a táblázatban: + igen, - nem, ~ részben
const Mark = ({ v }) => {
  if (v === '+') return <span className="dk2-yes" role="img" aria-label="Igen">✓</span>;
  if (v === '-') return <span className="dk2-no" role="img" aria-label="Nem">–</span>;
  if (v === '~') return <span className="dk2-part" role="img" aria-label="Részben">~</span>;
  return <Inline text={v} />;
};

export default function DocBody({ text }) {
  return (
    <div className="adm-doc">
      {parseDoc(text).map((b, i) => {
        if (b.t === 'h2') return <h2 key={i}><Inline text={b.v} /></h2>;
        if (b.t === 'h3') return <h3 key={i}><Inline text={b.v} /></h3>;
        if (b.t === 'ul') return <ul key={i}>{b.items.map((x, j) => <li key={j}><Inline text={x} /></li>)}</ul>;
        if (b.t === 'ol') return <ol key={i}>{b.items.map((x, j) => <li key={j}><Inline text={x} /></li>)}</ol>;
        if (b.t === 'note') return <aside key={i} className="adm-docNote">{b.lines.map((x, j) => <p key={j}><Inline text={x} /></p>)}</aside>;
        if (b.t === 'legend') {
          return (
            <div key={i} className="dk2-legend">
              <span><Mark v="+" /> kapja</span>
              <span><Mark v="-" /> nem kapja</span>
            </div>
          );
        }
        if (b.t === 'table') {
          const cols = b.head ? b.head.length : Math.max(...b.rows.map((r) => r.length));
          return (
            <div key={i} className="dk2-tblWrap" tabIndex={0}>
              <table className="dk2-tbl">
                {b.head && <thead><tr>{b.head.map((c, j) => <th key={j} scope="col"><Inline text={c} /></th>)}</tr></thead>}
                <tbody>
                  {b.rows.map((r, j) => (r.length === 1
                    ? <tr key={j} className="dk2-sec"><td colSpan={cols}><Inline text={r[0]} /></td></tr>
                    : <tr key={j}>{r.map((c, k) => (k === 0 ? <td key={k}><Inline text={c} /></td> : <td key={k}><Mark v={c} /></td>))}</tr>))}
                </tbody>
              </table>
            </div>
          );
        }
        return <p key={i}>{b.lines.map((x, j) => <Fragment key={j}>{j > 0 && <br />}<Inline text={x} /></Fragment>)}</p>;
      })}
    </div>
  );
}
