import React from 'react';
import { tierColor } from '../lib/tiers';

// Discord markdown (a ticket naplóhoz): címsorok (#, ##, ###), kis szöveg (-#), félkövér, dőlt, aláhúzott, áthúzott,
// kód, linkek, említések (<#csatorna>, <@felhasználó>, <@&rang>), egyedi emojik, időbélyegek, listák és idézetek.
// Biztonságos: semmilyen HTML-t nem fogad el, a linkek csak https-ek lehetnek.

const TZ = 'Europe/Budapest';
const stamp = (sec, style) => {
  const d = new Date(Number(sec) * 1000);
  if (Number.isNaN(d.getTime())) return '';
  const f = (o) => new Intl.DateTimeFormat('hu-HU', { timeZone: TZ, hourCycle: 'h23', ...o }).format(d);
  if (style === 't') return f({ hour: '2-digit', minute: '2-digit' });
  if (style === 'T') return f({ hour: '2-digit', minute: '2-digit', second: '2-digit' });
  if (style === 'd') return f({ year: 'numeric', month: '2-digit', day: '2-digit' });
  if (style === 'D') return f({ year: 'numeric', month: 'long', day: 'numeric' });
  if (style === 'F') return f({ year: 'numeric', month: 'long', day: 'numeric', weekday: 'long', hour: '2-digit', minute: '2-digit' });
  if (style === 'R') {
    const m = Math.round((d.getTime() - Date.now()) / 60000);
    const a = Math.abs(m);
    const t = a < 60 ? `${a} perc` : a < 2880 ? `${Math.round(a / 60)} óra` : `${Math.round(a / 1440)} nap`;
    return m <= 0 ? `${t} ezelőtt` : `${t} múlva`;
  }
  return f({ year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const TOKEN = new RegExp([
  '(```[\\s\\S]+?```)',                                   // 1 kódblokk
  '(`[^`\\n]+`)',                                         // 2 kód
  '(<t:(\\d{1,12})(?::([tTdDfFR]))?>)',                   // 3 időbélyeg (4 = másodperc, 5 = stílus)
  '(<#(\\d{5,25})>)',                                     // 6 csatorna
  '(<@&(\\d{5,25})>)',                                    // 8 rang
  '(<@!?(\\d{5,25})>)',                                   // 10 felhasználó
  '(<a?:(\\w{2,32}):\\d{5,25}>)',                         // 12 egyedi emoji (13 = név)
  '(\\[([^\\]\\n]{1,200})\\]\\((https:\\/\\/[^\\s)]+)\\))', // 14 link (15 = szöveg, 16 = cím)
  '(https:\\/\\/[^\\s<>)]+)',                             // 17 sima link
  '(\\*\\*\\*(?=\\S)[\\s\\S]*?\\S\\*\\*\\*)',             // 18 félkövér dőlt
  '(\\*\\*(?=\\S)[\\s\\S]*?\\S\\*\\*)',                   // 19 félkövér
  '(__(?=\\S)[\\s\\S]*?\\S__)',                           // 20 aláhúzott
  '(~~(?=\\S)[\\s\\S]*?\\S~~)',                           // 21 áthúzott
  '(\\*(?=[^\\s*])[^*\\n]*?\\S\\*)',                      // 22 dőlt
  '((?<!\\w)_(?=[^\\s_])[^_\\n]*?\\S_(?!\\w))',           // 23 dőlt (aláhúzással)
  '(\\b(?:R?[LH]T[1-5])\\b)',                             // 24 tier
].join('|'));

function inline(text, key) {
  const out = [];
  let rest = String(text);
  let n = 0;
  const k = () => `${key}-${n++}`;
  while (rest.length) {
    const m = rest.match(TOKEN);
    if (!m) { out.push(<React.Fragment key={k()}>{rest}</React.Fragment>); break; }
    if (m.index) out.push(<React.Fragment key={k()}>{rest.slice(0, m.index)}</React.Fragment>);
    const s = m[0];
    if (m[1]) out.push(<pre className="dcCodeBlock" key={k()}>{s.slice(3, -3).replace(/^\w*\n/, '').trim()}</pre>);
    else if (m[2]) out.push(<code className="dcCode" key={k()}>{s.slice(1, -1)}</code>);
    else if (m[3]) out.push(<span className="dcMention" key={k()} title={stamp(m[4], 'F')}>{stamp(m[4], m[5] || 'f')}</span>);
    else if (m[6]) out.push(<span className="dcMention" key={k()}>#csatorna</span>);
    else if (m[8]) out.push(<span className="dcMention" key={k()}>@rang</span>);
    else if (m[10]) out.push(<span className="dcMention" key={k()}>@felhasználó</span>);
    else if (m[12]) out.push(<span className="dcEmoji" key={k()}>:{m[13]}:</span>);
    else if (m[14]) out.push(<a className="dcLink" key={k()} href={m[16]} target="_blank" rel="noreferrer noopener">{inline(m[15], k())}</a>);
    else if (m[17]) out.push(<a className="dcLink" key={k()} href={s} target="_blank" rel="noreferrer noopener">{s}</a>);
    else if (m[18]) out.push(<strong key={k()}><em>{inline(s.slice(3, -3), k())}</em></strong>);
    else if (m[19]) out.push(<strong key={k()}>{inline(s.slice(2, -2), k())}</strong>);
    else if (m[20]) out.push(<u key={k()}>{inline(s.slice(2, -2), k())}</u>);
    else if (m[21]) out.push(<s key={k()}>{inline(s.slice(2, -2), k())}</s>);
    else if (m[22] || m[23]) out.push(<em key={k()}>{inline(s.slice(1, -1), k())}</em>);
    else { const c = tierColor(s); out.push(<span className="dcTier" key={k()} style={{ background: `${c}33`, color: c }}>{s}</span>); }
    rest = rest.slice(m.index + s.length);
  }
  return out;
}

// Soronként: címsor, kis szöveg, lista, idézet, sima bekezdés; a kódblokkot egyben hagyja.
export function renderDiscord(text, keyBase = 'dc') {
  const src = String(text || '').replace(/\r/g, '');
  const parts = src.split(/(```[\s\S]*?```)/g);
  const out = [];
  let list = null;
  const flush = () => {
    if (!list) return;
    const items = list; list = null;
    out.push(<ul className="dcList" key={`${keyBase}-ul${out.length}`}>{items.map((x, i) => <li key={i}>{inline(x, `${keyBase}-li${out.length}-${i}`)}</li>)}</ul>);
  };
  parts.forEach((part, pi) => {
    if (part.startsWith('```') && part.endsWith('```') && part.length >= 6) { flush(); out.push(...inline(part, `${keyBase}-c${pi}`)); return; }
    part.split('\n').forEach((raw, li) => {
      const line = raw.trimEnd();
      const key = `${keyBase}-${pi}-${li}`;
      if (!line.trim()) { flush(); return; }
      let m;
      if ((m = line.match(/^(#{1,3})\s+(.+)$/))) { flush(); out.push(React.createElement(`h${m[1].length + 2}`, { className: `dcH dcH${m[1].length}`, key }, inline(m[2], key))); return; }
      if ((m = line.match(/^-#\s+(.+)$/))) { flush(); out.push(<p className="dcSub" key={key}>{inline(m[1], key)}</p>); return; }
      if ((m = line.match(/^\s*(?:[-*•])\s+(.+)$/))) { (list ||= []).push(m[1]); return; }
      if ((m = line.match(/^>\s?(.*)$/))) { flush(); out.push(<blockquote className="dcQuote" key={key}>{inline(m[1], key)}</blockquote>); return; }
      flush();
      out.push(<p className="dcP" key={key}>{inline(line, key)}</p>);
    });
  });
  flush();
  return out;
}

// A bot kártyáinak szövege: az új naplóknál sortöréssel mentődik, a régieknél " | " választja el a sorokat.
export const embedText = (e) => {
  const s = String(e || '');
  return s.includes('\n') ? s : s.split(' | ').join('\n');
};

export default function DiscordText({ text, className = '' }) {
  return <div className={`dcText ${className}`.trim()}>{renderDiscord(text)}</div>;
}
