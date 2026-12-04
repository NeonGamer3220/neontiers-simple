import { adminDb } from './admin';

export const clientIp = (req) => (req.headers.get('x-forwarded-for')?.split(',')[0] || req.headers.get('x-real-ip') || '').trim() || 'ismeretlen';

const MIN = 60 * 1000;
const ago = (ms) => new Date(Date.now() - ms).toISOString();

export const LOCK = { perPair: 5, perIp: 10, windowMs: 15 * MIN };
export async function lockedOut(ip, username) {
  try {
    const db = adminDb();
    const since = ago(LOCK.windowMs);
    const [byIp, byPair] = await Promise.all([
      db.from('security_login_events').select('id', { count: 'exact', head: true }).eq('ip', ip).eq('ok', false).gte('at', since),
      db.from('security_login_events').select('id', { count: 'exact', head: true }).eq('ip', ip).eq('username', username).eq('ok', false).gte('at', since),
    ]);
    if (byIp.error || byPair.error) return false;
    return (byIp.count || 0) >= LOCK.perIp || (byPair.count || 0) >= LOCK.perPair;
  } catch { return false; }
}

export async function recordLogin(req, { username, ok, method = 'password' }) {
  try {
    const db = adminDb();
    const ip = clientIp(req);
    const user = String(username || '').trim().toLowerCase().slice(0, 40) || '?';
    const ua = (req.headers.get('user-agent') || '').slice(0, 200);
    const { data: acc } = await db.from('admins').select('username,display_name').eq('username', user).maybeSingle();
    const { error } = await db.from('security_login_events').insert({ username: user, ip, ok, method, known: Boolean(acc), ua });
    if (error) return;
    if (Math.random() < 0.02) await db.from('security_login_events').delete().lt('at', ago(30 * 24 * 60 * MIN));
    await analyze(db, { ip, user, ok, method, acc, ua });
  } catch (e) { console.error('security:', e?.message || e); }
}

async function analyze(db, { ip, user, ok, method, acc, ua }) {
  const events = (since) => db.from('security_login_events').select('username,ip,ok,known,at').gte('at', since);

  if (!ok && acc) {
    await alert(db, 'failed_login', `${user}|${ip}`, 15 * MIN, {
      title: '🚪 Sikertelen belépési kísérlet', color: 0xfee75c,
      fields: [['Fiók', acc.display_name || acc.username], ['IP-cím', ip], ['Mód', method], ['Böngésző', ua || '–']],
    });
  }

  if (!ok) {
    const { data: f } = await events(ago(10 * MIN)).eq('ok', false);
    const fails = f || [];
    const byIp = fails.filter((e) => e.ip === ip);
    if (byIp.length >= 5) {
      await alert(db, 'brute_ip', ip, 30 * MIN, {
        title: '🔨 Jelszó-találgatás gyanú', color: 0xed4245,
        fields: [['IP-cím', ip], ['Sikertelen próba (10 perc)', String(byIp.length)], ['Kipróbált nevek', [...new Set(byIp.map((e) => e.username))].slice(0, 8).join(', ')]],
      });
    }
  }

  if (ok) {
    const { data: s } = await events(ago(24 * 60 * MIN)).eq('ok', true).eq('ip', ip);
    const names = [...new Set((s || []).map((e) => e.username))];
    if (names.length >= 2) {
      await alert(db, 'alt_accounts', `${ip}|${names.sort().join(',')}`, 6 * 60 * MIN, {
        title: '👥 Több fiók ugyanarról az IP-ről', color: 0xed4245,
        description: 'Lehetséges alt fiók / több fiókon tesztelés (a szabályzat megszegése).',
        fields: [['IP-cím', ip], ['Fiókok (24 óra)', names.join(', ')], ['Böngésző', ua || '–']],
      });
    }
    const { data: u } = await events(ago(24 * 60 * MIN)).eq('ok', true).eq('username', user);
    const ips = [...new Set((u || []).map((e) => e.ip))];
    if (ips.length >= 3) {
      await alert(db, 'shared_account', `${user}|${ips.length}`, 6 * 60 * MIN, {
        title: '🔀 Egy fiók több IP-ről', color: 0xf0883e,
        description: 'Lehetséges megosztott fiók vagy eltulajdonított jelszó (VPN / mobilnet is okozhatja).',
        fields: [['Fiók', acc?.display_name || user], ['Különböző IP-k (24 óra)', String(ips.length)], ['Legutóbbi IP', ip]],
      });
    }
  }
}

// A riasztás az adatbázisba kerül, és az admin panel Staff → Gyanús aktivitás oldalán látszik (csak manager).
// Discord csatornába már nem megy.
async function alert(db, kind, key, cooldown, embed) {
  const { count, error } = await db.from('security_alerts').select('id', { count: 'exact', head: true }).eq('kind', kind).eq('key', key).gte('at', ago(cooldown));
  if (error || (count || 0) > 0) return;
  const detail = Object.fromEntries((embed.fields || []).map(([name, value]) => [name, String(value ?? '–').slice(0, 300)]));
  let ins = await db.from('security_alerts').insert({ kind, key, detail });
  if (ins.error) ins = await db.from('security_alerts').insert({ kind, key }); // a detail oszlop még hiányzik (sql/suspicious.sql)
  if (ins.error) console.error('security_alerts:', ins.error.message);
}
