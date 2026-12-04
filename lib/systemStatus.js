// A Rendszer oldal kiértékelése: nyers adatokból (életjelek, események, feladatok, belépések, tanúsítvány) riasztások és szolgáltatás-állapotok.
// Tiszta függvények, szerver- és adatbázis-függés nélkül, ezért tesztelhetők (tests/system.test.mjs).

export const T = {
  beatStaleMs: 3 * 60 * 1000,        // a bot ennyi ideje nem jelentkezett -> leállt
  webCheckStaleMs: 5 * 60 * 1000,    // a bot ennyi ideje nem ellenőrizte a weboldalt -> az adat nem friss
  dbSlowMs: 1500,
  usage: { warn: 85, crit: 95 },     // CPU / memória %
    serverErrors: { windowMin: 10, warn: 10, crit: 30 },
  botErrors: { windowMin: 10, warn: 5, crit: 15 },
  attack: { windowMin: 10, fails: 20, failsCrit: 60, ips: 6, perIp: 8 },
    cert: { warnDays: 14, critDays: 7 },
};

const LEVEL = { info: 0, warn: 1, crit: 2 };
export const levelRank = (l) => LEVEL[l] ?? 0;

const age = (iso, now) => (iso ? now - Date.parse(iso) : Infinity);
const within = (iso, now, min) => age(iso, now) <= min * 60000;
const pct = (v) => (Number.isFinite(v) ? Math.round(v) : null);

export function usageLevel(p, th = T.usage) {
  if (!Number.isFinite(p)) return 'ok';
  return p >= th.crit ? 'crit' : p >= th.warn ? 'warn' : 'ok';
}

// "5 perce", "2 órája", "3 napja"
export function ago(iso, now = Date.now()) {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (!Number.isFinite(s)) return '–';
  if (s < 60) return 'most';
  if (s < 3600) return `${Math.floor(s / 60)} perce`;
  if (s < 86400) return `${Math.floor(s / 3600)} órája`;
  return `${Math.floor(s / 86400)} napja`;
}
// "3 perc", "2 óra 5 perc", "1 nap 4 óra"
export function dur(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 1) return '1 percnél kevesebb';
  if (m < 60) return `${m} perc`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} óra${m % 60 ? ` ${m % 60} perc` : ''}`;
  return `${Math.floor(h / 24)} nap${h % 24 ? ` ${h % 24} óra` : ''}`;
}

// a gyanús belépési próbálkozások: sok sikertelen próba röviden, sok különböző IP-ről, vagy egyetlen IP-ről nagyon sok
export function attackSignal(logins, now, th = T.attack) {
  const fails = (logins || []).filter((l) => l.ok === false && within(l.at, now, th.windowMin));
  const byIp = new Map();
  for (const f of fails) byIp.set(f.ip, (byIp.get(f.ip) || 0) + 1);
  const topIp = Math.max(0, ...byIp.values());
  const level = fails.length >= th.failsCrit || topIp >= th.perIp * 2 ? 'crit'
    : fails.length >= th.fails || byIp.size >= th.ips || topIp >= th.perIp ? 'warn' : 'ok';
  return { level, fails: fails.length, ips: byIp.size, topIp };
}

export function certSignal(cert, th = T.cert) {
  if (!cert) return { level: 'ok', unknown: true };
  if (cert.error) return { level: 'warn', error: cert.error, unknown: true };
  const d = cert.daysLeft;
  return { level: d < 0 ? 'crit' : d <= th.critDays ? 'crit' : d <= th.warnDays ? 'warn' : 'ok', daysLeft: d };
}

// Fő kiértékelés. Visszaad: { alerts: [{ kind, level, title, text }], services: [{ key, label, state, text }] }
export function evaluate({ now = Date.now(), bot = null, web = null, db = {}, events = [], jobs = [], logins = [], cert = null } = {}) {
  const alerts = [];
  const add = (kind, level, title, text) => alerts.push({ kind, level, title, text });
  const J = new Map((jobs || []).map((j) => [j.job, j]));

  // --- szolgáltatások ---
  const services = [];
  const botAge = age(bot?.beat_at, now);
  const botUp = botAge <= T.beatStaleMs;
  services.push({ key: 'web', label: 'Weboldal', state: 'ok', text: 'Fut (ez az oldal éppen kiszolgált)' });
  const wc = bot?.data?.web_check;
  if (botUp && wc && now - Date.parse(wc.at) <= T.webCheckStaleMs && wc.ok === false) {
    services[0] = { key: 'web', label: 'Weboldal', state: 'down', text: `A bot nem éri el kívülről (${wc.error || wc.status || 'hiba'})` };
    add('web_down', 'crit', 'A weboldal kívülről nem elérhető', `A bot ellenőrzése sikertelen: ${wc.error || `HTTP ${wc.status}`}.`);
  } else if (wc?.ms >= 4000 && botUp) {
    services[0].state = 'warn'; services[0].text = `Lassú válasz kívülről (${wc.ms} ms)`;
  }

  if (db.ok === false) {
    services.push({ key: 'db', label: 'Adatbázis', state: 'down', text: db.error || 'Nem elérhető' });
    add('db_down', 'crit', 'Az adatbázis nem elérhető', db.error || 'A lekérdezés sikertelen.');
  } else if (db.ms >= T.dbSlowMs) {
    services.push({ key: 'db', label: 'Adatbázis', state: 'warn', text: `Lassú: ${db.ms} ms` });
    add('db_slow', 'warn', 'Az adatbázis lassú', `Egy egyszerű lekérdezés ${db.ms} ms alatt futott le.`);
  } else services.push({ key: 'db', label: 'Adatbázis', state: 'ok', text: db.ms != null ? `${db.ms} ms` : 'Elérhető' });

  if (!bot) {
    services.push({ key: 'bot', label: 'Discord bot', state: 'unknown', text: 'Még nem érkezett életjel (lásd a Diagnosztikát lejjebb)' });
  } else if (!botUp) {
    services.push({ key: 'bot', label: 'Discord bot', state: 'down', text: `Utoljára ${ago(bot.beat_at, now)} jelentkezett` });
    add('bot_down', 'crit', 'A Discord bot nem válaszol', `Az utolsó életjel ${ago(bot.beat_at, now)} érkezett, a bot valószínűleg leállt vagy újraindul.`);
  } else {
    const lat = bot.data?.latency_ms;
    services.push({ key: 'bot', label: 'Discord bot', state: lat >= 1500 ? 'warn' : 'ok', text: `Fut${Number.isFinite(lat) ? ` · Discord késleltetés ${lat} ms` : ''}` });
    services.push({ key: 'discord', label: 'Discord kapcsolat', state: Number.isFinite(lat) && lat >= 1500 ? 'warn' : 'ok', text: Number.isFinite(lat) ? `${lat} ms` : 'Csatlakozva' });
  }
  if (!botUp) services.push({ key: 'discord', label: 'Discord kapcsolat', state: 'unknown', text: 'A bot nélkül nem mérhető' });

  // --- erőforrások (CPU / memória) ---
  // Csak a memória riaszt. A CPU érték a gép 1 perces terhelési átlaga, ami megosztott gazdagépen / konténerben félrevezető
  // (a gazdagép terhelését mutatja, és könnyen 100%-ra ugrik), ezért csak tájékoztatásként látszik, riasztást és üzemzavart nem nyit.
  // A tárhely nem mérődik és nem riaszt.
  const res = [];
  for (const [svc, hb, name] of [['bot', botUp ? bot : null, 'Discord bot'], ['web', web, 'Weboldal']]) {
    if (!hb?.data) continue;
    const d = hb.data;
    for (const [k, label, p] of [['cpu', 'CPU terhelés', svc === 'bot' ? d.cpu_proc : d.cpu], ['mem', 'Memória', d.mem?.percent]]) {
      // A bot régi `cpu` értéke a gép terhelési átlaga volt (félrevezető), ezért csak a folyamat saját `cpu_proc` mérését fogadjuk el.
      if (k === 'cpu' && !Number.isFinite(Number(p))) continue;
      const l = k === 'cpu' ? 'ok' : usageLevel(p);
      res.push({ svc, key: k, label, p: pct(p), level: l });
      if (l !== 'ok') add('resources', l, `${name}: magas ${label.toLowerCase()} (${pct(p)}%)`, `A ${name.toLowerCase()} ${label.toLowerCase()} értéke ${pct(p)}%.`);
    }
  }

  // --- sok szerverhiba / sok bot hiba ---
  const count = (kind, min) => (events || []).filter((e) => e.kind === kind && within(e.at, now, min)).length;
  const se = count('server_error', T.serverErrors.windowMin);
  if (se >= T.serverErrors.warn) add('server_errors', se >= T.serverErrors.crit ? 'crit' : 'warn', 'Sok szerverhiba', `${se} szerverhiba az elmúlt ${T.serverErrors.windowMin} percben.`);
  const be = count('bot_error', T.botErrors.windowMin);
  if (be >= T.botErrors.warn) add('bot_errors', be >= T.botErrors.crit ? 'crit' : 'warn', 'Sok bot hiba', `${be} bot hiba az elmúlt ${T.botErrors.windowMin} percben.`);

  // --- lehetséges támadás ---
  const atk = attackSignal(logins, now);
  if (atk.level !== 'ok') add('attack', atk.level, 'Lehetséges támadás a belépésnél', `${atk.fails} sikertelen belépési kísérlet ${T.attack.windowMin} percen belül, ${atk.ips} különböző IP-ről (egy IP-ről legfeljebb ${atk.topIp}). A részleteket a Staff → Gyanús aktivitás oldalon látod.`);

  // --- tanúsítvány ---
  const cs = certSignal(cert);
  if (cs.error) add('cert', 'warn', 'A tanúsítvány nem ellenőrizhető', cs.error);
  else if (cs.level !== 'ok') add('cert', cs.level, cs.daysLeft < 0 ? 'Lejárt a tanúsítvány' : 'Lejáró tanúsítvány', cs.daysLeft < 0 ? `A tanúsítvány ${-cs.daysLeft} napja lejárt.` : `A tanúsítvány ${cs.daysLeft} nap múlva lejár.`);

  // --- szinkron ---
  for (const [name, label] of [['discord_sync', 'Discord rang szinkron'], ['bot_sync', 'Parancs szinkron (bot)'], ['staff_sync', 'Staff névsor szinkron']]) {
    const j = J.get(name);
    if (!j) continue;
    if (j.status === 'fail') add('sync', 'warn', `${label} sikertelen`, `${j.message || 'Hiba történt.'} (${ago(j.last_run_at, now)})`);
    else if (j.every_min && age(j.last_run_at, now) > j.every_min * 3 * 60000) add('sync', 'warn', `${label} nem futott le`, `Utoljára ${ago(j.last_run_at, now)} futott, ${dur(j.every_min * 60000)} lenne a várt időköz.`);
  }

  // --- figyelők: mindig látszanak, akkor is, ha nincs riasztás ---
  const lv = (kind) => alerts.filter((a) => a.kind === kind).reduce((m, a) => (levelRank(a.level) > levelRank(m) ? a.level : m), 'ok');
  const syncJobs = ['discord_sync', 'bot_sync', 'staff_sync'].map((n) => J.get(n)).filter(Boolean);
  const lastSync = syncJobs.sort((a, b) => Date.parse(b.last_run_at) - Date.parse(a.last_run_at))[0];
  const watch = [
    { key: 'server_errors', label: 'Szerverhibák', level: lv('server_errors'), text: `${se} az elmúlt ${T.serverErrors.windowMin} percben (riasztás ${T.serverErrors.warn}-tól)` },
    { key: 'attack', label: 'Lehetséges támadás', level: lv('attack'), text: `${atk.fails} sikertelen belépés ${T.attack.windowMin} percen belül, ${atk.ips} IP` },
    { key: 'bot_errors', label: 'Bot hibák', level: lv('bot_errors'), text: `${be} az elmúlt ${T.botErrors.windowMin} percben (riasztás ${T.botErrors.warn}-től)` },
    { key: 'cert', label: 'Tanúsítvány', level: lv('cert'), text: cs.error ? cs.error : cs.unknown ? 'Nem ismert' : cs.daysLeft < 0 ? `${-cs.daysLeft} napja lejárt` : `${cs.daysLeft} nap múlva jár le` },
    { key: 'sync', label: 'Szinkron', level: lv('sync'), text: alerts.some((a) => a.kind === 'sync') ? alerts.filter((a) => a.kind === 'sync').map((a) => `${a.title} · ${a.detail || a.text || ''}`.replace(/ · $/, '')).join(' | ') : lastSync ? `${lastSync.label || lastSync.job}: ${lastSync.status === 'fail' ? 'sikertelen' : 'sikeres'}, ${ago(lastSync.last_run_at, now)}${lastSync.message ? ` · ${lastSync.message}` : ''}` : 'Még nem futott le' },
  ];

  alerts.sort((a, b) => levelRank(b.level) - levelRank(a.level));
  return { alerts, services, resources: res, watch, attack: atk, botUp };
}

// A nyitott üzemzavarok egyeztetése a mostani riasztásokkal: mit kell megnyitni, és mit lezárni.
// Egy "kind" egyszerre csak egy nyitott üzemzavar lehet (az adatbázisban egyedi index). Csak a súlyos (crit) riasztás nyit üzemzavart,
// a figyelmeztetések (warn) a kártyán látszanak, de nem számítanak kiesésnek. Nyitott üzemzavart csak akkor zárunk, ha a riasztás megszűnt.
export function planIncidents(alerts, open) {
  const byKind = new Map();
  for (const a of alerts) if (!byKind.has(a.kind) || levelRank(a.level) > levelRank(byKind.get(a.kind).level)) byKind.set(a.kind, a);
  const openKinds = new Set((open || []).map((i) => i.kind));
  const toOpen = [...byKind.values()].filter((a) => a.level === 'crit' && !openKinds.has(a.kind));
  const toClose = (open || []).filter((i) => !byKind.has(i.kind)).map((i) => i.id);
  return { toOpen, toClose };
}

// Rendelkezésre állás az elmúlt napokra: a kiesés (bot_down / web_down / db_down) idejének aránya.
export function availability(incidents, kinds, now, days = 30) {
  const from = now - days * 86400000;
  let down = 0;
  for (const i of incidents || []) {
    if (!kinds.includes(i.kind)) continue;
    const s = Math.max(from, Date.parse(i.started_at));
    const e = Math.min(now, i.resolved_at ? Date.parse(i.resolved_at) : now);
    if (e > s) down += e - s;
  }
  return Math.max(0, Math.min(100, 100 - (down / (now - from)) * 100));
}
