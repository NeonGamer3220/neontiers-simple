import tls from 'node:tls';
import { adminDb } from './admin';
import { remember } from './cache';
import { supabaseUrl } from './env';
import { hostStats } from './hostStats';
import { T, availability, evaluate, planIncidents } from './systemStatus';

const MISSING = ['PGRST205', '42P01'];
const isMissing = (e) => e && MISSING.includes(String(e.code));
const ago = (ms) => new Date(Date.now() - ms).toISOString();

export function siteHost(fallback) {
  const raw = process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || '';
  try { if (raw) return new URL(raw.includes('://') ? raw : `https://${raw}`).hostname; } catch {}
  return String(fallback || '').split(':')[0] || null;
}
const localHost = (h) => !h || h === 'localhost' || h === '127.0.0.1' || h.endsWith('.local');

export function checkCert(host) {
  return new Promise((resolve) => {
    if (localHost(host)) return resolve({ error: 'Helyi fejlesztői környezet, a tanúsítvány nem ellenőrizhető.', host });
    let done = false;
    const finish = (v) => { if (!done) { done = true; try { sock.destroy(); } catch {} resolve(v); } };
    const sock = tls.connect({ host, port: 443, servername: host, timeout: 6000 }, () => {
      const c = sock.getPeerCertificate();
      if (!c?.valid_to) return finish({ error: 'A tanúsítvány adatai nem olvashatók.', host });
      const to = Date.parse(c.valid_to);
      finish({ host, validTo: new Date(to).toISOString(), daysLeft: Math.floor((to - Date.now()) / 86400000), issuer: c.issuer?.O || c.issuer?.CN || null });
    });
    sock.on('timeout', () => finish({ error: 'A tanúsítvány lekérdezése időtúllépés miatt sikertelen.', host }));
    sock.on('error', (e) => finish({ error: `A tanúsítvány nem ellenőrizhető (${e.code || e.message}).`, host }));
  });
}

async function dbHealth(db) {
  const t0 = Date.now();
  try {
    const { error } = await db.from('admins').select('username', { head: true, count: 'exact' }).limit(1);
    if (error) return { ok: false, error: 'Az adatbázis hibát adott.' };
    const ms = Date.now() - t0;
    return { ok: true, ms };
  } catch { return { ok: false, error: 'Az adatbázis nem érhető el.' }; }
}

const rows = (r, missing) => { if (r.error) { if (isMissing(r.error)) missing.push(true); else console.error('system:', r.error.message); return []; } return r.data || []; };

const dbHost = () => { try { return new URL(supabaseUrl() || '').hostname || null; } catch { return null; } };

export async function collect({ host } = {}) {
  const db = adminDb();
  const now = Date.now();
  const missing = [];
  const [health, hb, ev, jobs, logins, inc, host_] = await Promise.all([
    dbHealth(db),
    db.from('system_heartbeats').select('service,beat_at,data'),
    db.from('system_events').select('kind,service,at,message').gte('at', ago(60 * 60000)).order('at', { ascending: false }).limit(500),
    db.from('system_jobs').select('*'),
    db.from('security_login_events').select('ip,username,ok,at').eq('ok', false).gte('at', ago(T.attack.windowMin * 60000)).limit(500),
    db.from('system_incidents').select('*').gte('started_at', ago(30 * 86400000)).order('started_at', { ascending: false }).limit(200),
    hostStats(),
  ]);
  const hbs = new Map(rows(hb, missing).map((r) => [r.service, r]));
  const web = { service: 'web', beat_at: new Date(now).toISOString(), data: { ...host_, cpu: host_.cpu, latency_ms: health.ms } };
  if (!hb.error) db.from('system_heartbeats').upsert({ service: 'web', beat_at: web.beat_at, data: web.data }, { onConflict: 'service' }).then(() => {}, () => {});

  const cert = await remember('system:cert', 60 * 60 * 1000, () => checkCert(siteHost(host))).catch(() => null);
  const incidents = rows(inc, missing);
  const result = evaluate({
    now, bot: hbs.get('bot') || null, web, db: health, events: rows(ev, missing), jobs: rows(jobs, missing),
    logins: rows(logins, []).map((l) => ({ ...l, ok: false })), cert,
  });

  let open = incidents.filter((i) => !i.resolved_at);
  if (!inc.error) {
    const plan = planIncidents(result.alerts, open);
    if (plan.toOpen.length) {
      const ins = await db.from('system_incidents').insert(plan.toOpen.map((a) => ({ kind: a.kind, severity: a.level, title: a.title, detail: a.text }))).select('*');
      if (!ins.error) incidents.unshift(...ins.data);
    }
    if (plan.toClose.length) {
      const nowIso = new Date(now).toISOString();
      await db.from('system_incidents').update({ resolved_at: nowIso }).in('id', plan.toClose).is('resolved_at', null);
      for (const i of incidents) if (plan.toClose.includes(i.id)) i.resolved_at = nowIso;
    }
    open = incidents.filter((i) => !i.resolved_at);
  }

  if (Math.random() < 0.02) db.from('system_events').delete().lt('at', ago(7 * 86400000)).then(() => {}, () => {});

  return {
    now: new Date(now).toISOString(),
    missing: missing.length > 0,
    dbHost: dbHost(),
    ...result,
    bot: hbs.get('bot') ? { beat_at: hbs.get('bot').beat_at, data: hbs.get('bot').data } : null,
    web: { beat_at: web.beat_at, data: web.data },
    db: health, cert,
    jobs: rows(jobs, []).filter((j) => j.job !== 'backup'),
    incidents: incidents.slice(0, 60),
    openIncidents: open.length,
    uptime: {
      bot: availability(incidents, ['bot_down'], now), web: availability(incidents, ['web_down', 'db_down'], now),
    },
  };
}

let lastSync = 0;
export async function syncIncidentsThrottled() {
  if (Date.now() - lastSync < 60 * 1000) return;
  lastSync = Date.now();
  await collect();
}
