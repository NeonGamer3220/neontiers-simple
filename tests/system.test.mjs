import test from 'node:test';
import assert from 'node:assert/strict';
import { T, attackSignal, availability, certSignal, dur, evaluate, planIncidents, usageLevel } from '../lib/systemStatus.js';

const NOW = Date.parse('2026-11-03T12:00:00Z');
const min = (m) => new Date(NOW - m * 60000).toISOString();
const botBeat = (m = 0, data = {}) => ({ service: 'bot', beat_at: min(m), data: { cpu: 10, mem: { percent: 30 }, disk: { percent: 40 }, latency_ms: 80, ...data } });
const webBeat = { service: 'web', beat_at: min(0), data: { cpu: 5, mem: { percent: 40 }, disk: { percent: 50 } } };
const base = { now: NOW, bot: botBeat(), web: webBeat, db: { ok: true, ms: 40 }, jobs: [], cert: { daysLeft: 60 } };
const kinds = (r) => r.alerts.map((a) => a.kind);

test('minden rendben: nincs riasztás, a figyelők mindig láthatók', () => {
  const r = evaluate(base);
  assert.deepEqual(r.alerts, []);
  assert.equal(r.watch.length, 5);
  assert.ok(!r.watch.some((w) => w.key === 'backup'));
  assert.ok(r.services.every((s) => s.state === 'ok'));
});

test('a bot életjele elmarad: leállt, súlyos riasztás', () => {
  const r = evaluate({ ...base, bot: botBeat(10) });
  assert.ok(kinds(r).includes('bot_down'));
  assert.equal(r.alerts[0].level, 'crit');
  assert.equal(r.services.find((s) => s.key === 'bot').state, 'down');
  assert.equal(r.resources.filter((x) => x.svc === 'bot').length, 0); // a régi mérést nem mutatjuk frissként
});

test('a bot még sosem jelentkezett: ismeretlen, nem riasztás', () => {
  const r = evaluate({ ...base, bot: null });
  assert.ok(!kinds(r).includes('bot_down'));
  assert.equal(r.services.find((s) => s.key === 'bot').state, 'unknown');
});

test('a weboldal külső ellenőrzése sikertelen: web_down, de elavult mérésre nem riaszt', () => {
  const bad = (m) => botBeat(0, { web_check: { ok: false, status: 503, at: min(m) } });
  assert.ok(kinds(evaluate({ ...base, bot: bad(1) })).includes('web_down'));
  assert.ok(!kinds(evaluate({ ...base, bot: bad(30) })).includes('web_down'));
});

test('erőforrások küszöbei', () => {
  assert.equal(usageLevel(84), 'ok'); assert.equal(usageLevel(85), 'warn'); assert.equal(usageLevel(95), 'crit'); assert.equal(usageLevel(null), 'ok');
  const r = evaluate({ ...base, bot: botBeat(0, { mem: { percent: 97 } }), web: { ...webBeat, data: { ...webBeat.data, mem: { percent: 88 } } } });
  assert.equal(r.alerts.filter((a) => a.kind === 'resources').length, 2);
  assert.equal(r.alerts[0].level, 'crit'); // súlyos elöl
});

test('a CPU terhelés nem riaszt és nem nyit üzemzavart (csak tájékoztató)', () => {
  const r = evaluate({ ...base, bot: botBeat(0, { cpu: 100 }), web: { ...webBeat, data: { ...webBeat.data, cpu: 100 } } });
  assert.deepEqual(r.alerts, []);
  assert.equal(r.resources.find((x) => x.svc === 'bot' && x.key === 'cpu').p, 100); // az érték attól még látszik
  assert.deepEqual(planIncidents(r.alerts, []), { toOpen: [], toClose: [] });
});

test('tárhely nem mérődik és nem riaszt', () => {
  const r = evaluate({ ...base, bot: botBeat(0, { disk: { percent: 99 } }), web: { ...webBeat, data: { ...webBeat.data, disk: { percent: 99 } } }, db: { ok: true, ms: 40, sizeBytes: 999e9 } });
  assert.deepEqual(r.alerts, []);
  assert.ok(!r.resources.some((x) => x.key === 'disk' || x.svc === 'db'));
});

test('adatbázis hiba és lassú adatbázis', () => {
  assert.ok(kinds(evaluate({ ...base, db: { ok: false } })).includes('db_down'));
  const slow = evaluate({ ...base, db: { ok: true, ms: 2500 } });
  assert.deepEqual(kinds(slow), ['db_slow']);
});

test('sok szerverhiba / sok bot hiba: csak az ablakon belüli számít', () => {
  const ev = (kind, n, m) => Array.from({ length: n }, () => ({ kind, at: min(m) }));
  assert.ok(!kinds(evaluate({ ...base, events: ev('server_error', 9, 2) })).includes('server_errors'));
  assert.equal(evaluate({ ...base, events: ev('server_error', 10, 2) }).alerts[0].level, 'warn');
  assert.equal(evaluate({ ...base, events: ev('server_error', 30, 2) }).alerts[0].level, 'crit');
  assert.ok(!kinds(evaluate({ ...base, events: ev('server_error', 50, 30) })).includes('server_errors')); // régi
  assert.equal(evaluate({ ...base, events: ev('bot_error', 5, 1) }).alerts[0].kind, 'bot_errors');
});

test('lehetséges támadás: sok sikertelen belépés / sok IP / egy IP-ről nagyon sok', () => {
  const f = (ip, n, m = 1) => Array.from({ length: n }, () => ({ ip, ok: false, at: min(m), username: 'x' }));
  assert.equal(attackSignal(f('1.1.1.1', 3), NOW).level, 'ok');
  assert.equal(attackSignal(f('1.1.1.1', T.attack.perIp), NOW).level, 'warn');
  assert.equal(attackSignal(f('1.1.1.1', T.attack.perIp * 2), NOW).level, 'crit');
  const many = Array.from({ length: T.attack.ips }, (_, i) => f(`9.9.9.${i}`, 1)).flat();
  assert.equal(attackSignal(many, NOW).level, 'warn');
  assert.equal(attackSignal(f('1.1.1.1', 80, 30), NOW).level, 'ok'); // 30 perccel ezelőtti
  assert.equal(attackSignal([{ ip: 'a', ok: true, at: min(1) }], NOW).fails, 0);
});

test('mentés nincs a figyelők között: hiányzó vagy régi backup feladat sem riaszt', () => {
  assert.ok(!kinds(evaluate({ ...base, jobs: [] })).includes('backup'));
  assert.ok(!kinds(evaluate({ ...base, jobs: [{ job: 'backup', status: 'fail', last_run_at: min(3000), every_min: 1440 }] })).includes('backup'));
});

test('tanúsítvány: 14 nap figyelmeztetés, 7 nap súlyos, lejárt súlyos', () => {
  assert.equal(certSignal({ daysLeft: 15 }).level, 'ok');
  assert.equal(certSignal({ daysLeft: 14 }).level, 'warn');
  assert.equal(certSignal({ daysLeft: 7 }).level, 'crit');
  assert.equal(certSignal({ daysLeft: -1 }).level, 'crit');
  assert.equal(certSignal({ error: 'x' }).level, 'warn');
  assert.equal(evaluate({ ...base, cert: { daysLeft: 3 } }).alerts[0].level, 'crit');
  assert.deepEqual(evaluate({ ...base, cert: { error: 'helyi' } }).alerts.map((a) => a.level), ['warn']);
});

test('szinkron: sikertelen futás és elmaradó futás riaszt, az eseményvezérelt hiba nélkül nem', () => {
  const j = (o) => ({ job: 'discord_sync', status: 'ok', last_run_at: min(5), ...o });
  assert.ok(!kinds(evaluate({ ...base, jobs: [j({})] })).includes('sync'));
  assert.ok(kinds(evaluate({ ...base, jobs: [j({ status: 'fail', message: 'Discord hiba 403' })] })).includes('sync'));
  assert.ok(kinds(evaluate({ ...base, jobs: [j({ job: 'staff_sync', every_min: 10, last_run_at: min(45) })] })).includes('sync'));
  assert.ok(!kinds(evaluate({ ...base, jobs: [j({ job: 'staff_sync', every_min: 10, last_run_at: min(25) })] })).includes('sync'));
});

test('üzemzavar terv: csak a súlyos nyit, a megszűnt lezárul, nincs duplikáció', () => {
  const alerts = [{ kind: 'bot_down', level: 'crit' }, { kind: 'resources', level: 'warn' }, { kind: 'cert', level: 'crit' }, { kind: 'cert', level: 'warn' }];
  const open = [{ id: 7, kind: 'cert' }, { id: 8, kind: 'backup' }];
  const p = planIncidents(alerts, open);
  assert.deepEqual(p.toOpen.map((a) => a.kind), ['bot_down']); // cert már nyitva, resources csak warn
  assert.deepEqual(p.toClose, [8]);                              // a mentés riasztás megszűnt
  assert.deepEqual(planIncidents([], []), { toOpen: [], toClose: [] });
  assert.deepEqual(planIncidents([{ kind: 'cert', level: 'warn' }], open).toClose, [8]); // súlyból figyelmeztetés: marad nyitva
});

test('rendelkezésre állás a kiesésekből', () => {
  const inc = [{ kind: 'bot_down', started_at: min(60 * 24), resolved_at: min(60 * 23) }, { kind: 'web_down', started_at: min(10), resolved_at: null }, { kind: 'cert', started_at: min(500), resolved_at: null }];
  const a = availability(inc, ['bot_down'], NOW, 10);
  assert.ok(Math.abs(a - (100 - (1 / 240) * 100)) < 0.01);
  assert.ok(availability(inc, ['web_down'], NOW, 1) < 100);
  assert.equal(availability([], ['bot_down'], NOW), 100);
});

test('időtartam szövege', () => {
  assert.equal(dur(10_000), '1 percnél kevesebb');
  assert.equal(dur(5 * 60000), '5 perc');
  assert.equal(dur(125 * 60000), '2 óra 5 perc');
  assert.equal(dur(26 * 3600000), '1 nap 2 óra');
});
