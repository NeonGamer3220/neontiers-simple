// Egyszerű vonalas ikonok a dokumentum oldalakhoz (a szakasz címek elején lévő emojik helyett).
const P = {
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>,
  sliders: <><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" /></>,
  scale: <><path d="M12 3v18M5 21h14M5 7h14" /><path d="m5 7-3 7a3.5 3.5 0 0 0 6 0L5 7ZM19 7l-3 7a3.5 3.5 0 0 0 6 0l-3-7Z" /></>,
  swords: <><path d="m14.5 17.5 6 3.5 .5-.5-3.5-6" /><path d="M13 19 3 9V3h6l10 10" /><path d="m9.5 17.5-6 3.5-.5-.5 3.5-6" /><path d="M11 19 21 9V3h-6" /></>,
  refresh: <><path d="M3 12a9 9 0 0 1 15-6.7L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-15 6.7L3 16" /><path d="M3 21v-5h5" /></>,
  chart: <><path d="M3 3v18h18" /><path d="M7 16v-4M12 16V8M17 16v-7" /></>,
  medal: <><circle cx="12" cy="15" r="5" /><path d="m8.5 11.5-3-8h5l1.5 4M15.5 11.5l3-8h-5L12 7.5" /></>,
  trophy: <><path d="M8 21h8M12 17v4M7 4h10v6a5 5 0 0 1-10 0V4Z" /><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" /></>,
  star: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z" />,
  crown: <><path d="m3 7 4.5 4L12 4l4.5 7L21 7l-2 12H5L3 7Z" /></>,
  bolt: <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />,
  monitor: <><rect x="2" y="3" width="20" height="14" rx="2" /><path d="M8 21h8M12 17v4" /></>,
  server: <><rect x="3" y="3" width="18" height="7" rx="2" /><rect x="3" y="14" width="18" height="7" rx="2" /><path d="M7 6.5h.01M7 17.5h.01" /></>,
  flag: <><path d="M5 22V4" /><path d="M5 4h13l-2 4 2 4H5" /></>,
  ban: <><circle cx="12" cy="12" r="9" /><path d="m5.6 5.6 12.8 12.8" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
  shield: <path d="M12 3 4 6v6c0 5 3.4 8 8 9 4.6-1 8-4 8-9V6l-8-3Z" />,
  doc: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></>,
  database: <><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5" /><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></>,
  cookie: <><path d="M12 3a9 9 0 1 0 9 9 4 4 0 0 1-4-4 4 4 0 0 1-5-5Z" /><path d="M8.5 11h.01M12 16h.01M15.5 14h.01" /></>,
  link: <><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1" /><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  lock: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  copyright: <><circle cx="12" cy="12" r="9" /><path d="M15 9.5a3.5 3.5 0 1 0 0 5" /></>,
};

// emoji -> ikon
const BY_EMOJI = [
  ['👤', 'users'], ['🧑', 'scale'], ['🛠', 'sliders'], ['⚖', 'scale'], ['⚔', 'swords'], ['🔄', 'refresh'], ['🔁', 'refresh'],
  ['📊', 'chart'], ['🟣', 'medal'], ['🏆', 'trophy'], ['⭐', 'star'], ['🥇', 'crown'], ['⚡', 'bolt'], ['🖥', 'server'],
  ['🏳', 'flag'], ['📺', 'monitor'], ['📌', 'info'], ['🚫', 'ban'], ['©', 'copyright'], ['🗂', 'database'], ['🍪', 'cookie'],
  ['🔗', 'link'], ['⏳', 'clock'], ['🔒', 'lock'],
];

// Szétválasztja a cím elején álló emojit a szövegtől.
export function splitTitle(title) {
  const t = String(title || '');
  const m = /^([^\p{L}\p{N}]+)\s*(.*)$/u.exec(t);
  if (!m || !m[1].trim()) return { emoji: '', text: t };
  return { emoji: m[1].trim(), text: m[2] };
}

export function iconKey(emoji) {
  const hit = BY_EMOJI.find(([e]) => emoji.startsWith(e));
  return hit ? hit[1] : 'info';
}

export default function DocIcon({ emoji, size = 18 }) {
  const k = iconKey(emoji || '');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {P[k] || P.info}
    </svg>
  );
}
