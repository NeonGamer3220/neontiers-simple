import fs from 'node:fs';
import os from 'node:os';

const read = (p) => { try { return fs.readFileSync(p, 'utf8').trim(); } catch { return null; } };
const num = (s) => { const n = Number(s); return Number.isFinite(n) ? n : null; };

export function memoryStats() {
  let total = os.totalmem(), used = total - os.freemem();
  const max = read('/sys/fs/cgroup/memory.max');
  const cur = read('/sys/fs/cgroup/memory.current');
  if (cur && max && max !== 'max' && num(max) && num(max) < total) { total = num(max); used = num(cur); }
  else {
    const lim = num(read('/sys/fs/cgroup/memory/memory.limit_in_bytes'));
    const use = num(read('/sys/fs/cgroup/memory/memory.usage_in_bytes'));
    if (lim && use && lim < total) { total = lim; used = use; }
  }
  return { used, total, percent: total ? (used / total) * 100 : null };
}

// Valódi CPU terhelés: a konténer (cgroup) CPU-használatának változása az utolsó mintavétel óta, a konténer CPU korlátjához mérve
// (pl. 0,5 vCPU korlátnál 0,5 mag teljes kihasználása = 100%). Ez egyezik a gazdagép panelén látható értékkel.
// A korábbi, 1 perces terhelési átlag (loadavg) a teljes gazdagépet mérte, és megosztott környezetben tévesen 100% körül járt.
const CPU_MIN_GAP_MS = 5000;
let cpuLast = null; // { t, usec, source, value }

function cgroupUsageUsec() {
  const st = read('/sys/fs/cgroup/cpu.stat');
  const m = st && /usage_usec\s+(\d+)/.exec(st);
  if (m) return Number(m[1]);
  const v1 = num(read('/sys/fs/cgroup/cpuacct/cpuacct.usage')); // nanomásodperc
  return v1 != null ? v1 / 1000 : null;
}
function cpuLimitCores() {
  const max = read('/sys/fs/cgroup/cpu.max');
  if (max) { const [q, p] = max.split(/\s+/); if (q !== 'max' && num(q) > 0 && num(p) > 0) return num(q) / num(p); }
  const q = num(read('/sys/fs/cgroup/cpu/cpu.cfs_quota_us')), p = num(read('/sys/fs/cgroup/cpu/cpu.cfs_period_us'));
  if (q > 0 && p > 0) return q / p;
  return os.cpus()?.length || 1;
}

export function cpuPercent() {
  const now = Date.now();
  if (cpuLast && now - cpuLast.t < CPU_MIN_GAP_MS) return cpuLast.value;
  const cg = cgroupUsageUsec();
  const pu = process.cpuUsage();
  const source = cg != null ? 'cgroup' : 'process';
  const usec = cg ?? pu.user + pu.system;
  const cores = source === 'cgroup' ? cpuLimitCores() : os.cpus()?.length || 1;
  let dUsec, dMs;
  if (cpuLast && cpuLast.source === source) { dUsec = usec - cpuLast.usec; dMs = now - cpuLast.t; }
  else { dUsec = pu.user + pu.system; dMs = process.uptime() * 1000; } // az első mérés: a folyamat eddigi átlaga
  const value = dMs > 0 && dUsec >= 0 ? Math.max(0, Math.min(100, (dUsec / (dMs * 1000 * cores)) * 100)) : cpuLast?.value ?? null;
  cpuLast = { t: now, usec, source, value };
  return value;
}

export async function hostStats() {
  const mem = memoryStats();
  const pm = process.memoryUsage();
  return {
    cpu: cpuPercent(),
    mem,
    proc_rss: pm.rss,
    uptime_s: Math.round(process.uptime()),
    node: process.version,
    cores: os.cpus()?.length || 1,
    at: new Date().toISOString(),
  };
}
