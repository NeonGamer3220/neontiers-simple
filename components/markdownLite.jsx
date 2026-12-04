import React from 'react';
import { tierColor, GAMEMODES } from '../lib/tiers';
import GmIcon from './GmIcon';

const GM_BY_LABEL = Object.fromEntries(GAMEMODES.map((g) => [g.label, g.slug]));
const GM_RE = [...GAMEMODES].map((g) => g.label).sort((a, b) => b.length - a.length).join('|');
const PATTERN = new RegExp('(\\*\\*(.+?)\\*\\*|`(.+?)`|\\b(?:LT|HT)[1-6]\\b|\\b(?:' + GM_RE + ')\\b)');

function inline(text, key) {
  const out = [];
  let rest = text;
  let n = 0;
  while (rest.length) {
    const m = rest.match(PATTERN);
    if (!m) { out.push(<React.Fragment key={`${key}-${n++}`}>{rest}</React.Fragment>); break; }
    if (m.index) out.push(<React.Fragment key={`${key}-${n++}`}>{rest.slice(0, m.index)}</React.Fragment>);
    if (m[2] !== undefined) out.push(<strong key={`${key}-${n++}`}>{m[2]}</strong>);
    else if (m[3] !== undefined) out.push(<code key={`${key}-${n++}`} className="mdCode">{m[3]}</code>);
    else if (GM_BY_LABEL[m[0]]) out.push(<span key={`${key}-${n++}`} className="mdGm"><GmIcon slug={GM_BY_LABEL[m[0]]} size={18} />{m[0]}</span>);
    else { const c = tierColor(m[0]); out.push(<span key={`${key}-${n++}`} className="mdTier" style={{ background: `${c}38`, color: c }}>{m[0]}</span>); }
    rest = rest.slice(m.index + m[0].length);
  }
  return out;
}

const isRow = (l) => l.startsWith('|') && l.endsWith('|') && l.length > 1;
const isDivider = (l) => isRow(l) && l.slice(1, -1).split('|').every((c) => /^\s*:?-{2,}:?\s*$/.test(c));
const cells = (l) => l.slice(1, -1).split('|').map((c) => c.trim());

export function renderMarkdown(text) {
  const lines = text.split('\n');
  const raw = [];
  let list = [];
  const flush = () => {
    if (!list.length) return;
    const items = list; list = [];
    raw.push({ type: 'list', el: <ul className="mdList" key={`ul-${raw.length}`}>{items.map((it, i) => <li key={i}>{inline(it, `li${raw.length}-${i}`)}</li>)}</ul> });
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) { flush(); continue; }
    if (isRow(line) && lines[i + 1] && isDivider(lines[i + 1].trim())) {
      flush();
      const head = cells(line);
      const rows = [];
      let j = i + 2;
      while (j < lines.length && isRow(lines[j].trim())) rows.push(cells(lines[j++].trim()));
      raw.push({ type: 'table', el: (
        <div className="mdTableWrap" key={`t${i}`}>
          <table className="mdTable">
            <thead><tr>{head.map((h, k) => <th key={k}>{inline(h, `th${i}-${k}`)}</th>)}</tr></thead>
            <tbody>{rows.map((r, ri) => <tr key={ri}>{r.map((c, ci) => <td key={ci}>{inline(c, `td${i}-${ri}-${ci}`)}</td>)}</tr>)}</tbody>
          </table>
        </div>) });
      i = j - 1;
      continue;
    }
    if (line.startsWith('### ')) { flush(); raw.push({ type: 'h3', el: <h3 className="mdH3" key={i}>{inline(line.slice(4), `h3${i}`)}</h3> }); continue; }
    if (line.startsWith('• ') || line.startsWith('- ')) { list.push(line.slice(2)); continue; }
    if (/^\*(.+)\*$/.test(line) && !line.startsWith('**')) { flush(); raw.push({ type: 'i', el: <p className="mdItalic" key={i}>{line.slice(1, -1)}</p> }); continue; }
    flush();
    raw.push({ type: 'p', el: <p className="mdP" key={i}>{inline(line, `p${i}`)}</p> });
  }
  flush();

  const blocks = [];
  let i = 0;
  while (i < raw.length) {
    if (raw[i].type !== 'h3') { blocks.push(raw[i].el); i++; continue; }
    const groups = [];
    while (i < raw.length && raw[i].type === 'h3') {
      const g = [raw[i++].el];
      while (i < raw.length && raw[i].type !== 'h3') g.push(raw[i++].el);
      groups.push(g);
    }
    if (groups.length >= 2) blocks.push(<div className="mdGrid" key={`g${blocks.length}`}>{groups.map((g, gi) => <div className="mdCard" key={gi}>{g}</div>)}</div>);
    else groups.forEach((g) => blocks.push(...g));
  }
  return blocks;
}
