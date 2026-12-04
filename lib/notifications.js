import { adminDb, atLeast, canControl } from './admin';
import { BULK, SECURITY_ALERTS, SECURITY_AUDIT, alertText, bulkItems } from './notifyRules';
import { TYPE_LABEL, canSeeType } from './tickets';

const MISSING = ['PGRST205', '42P01'];
const DAYS = 2;
const TICKET_KINDS = ['high', 'help', 'partner', 'ban_appeal', 'tier_account', 'tgf', 'staff_report'];

export async function loadNotifications(session) {
  const db = adminDb();
  const since = new Date(Date.now() - DAYS * 86400000).toISOString();
  const items = [];

  const types = TICKET_KINDS.filter((t) => canSeeType(session, t));
  const jobs = [];
  if (types.length) {
    jobs.push(db.from('tickets').select('channel_id,type,gamemode,mc_name,player_name,subject,opened_at,claimed_by').eq('status', 'open').in('type', types).gte('opened_at', since).order('opened_at', { ascending: false }).limit(30)
      .then(({ data }) => { for (const t of data || []) items.push({ id: `t${t.channel_id}`, kind: t.type === 'high' ? 'high' : 'ticket', at: t.opened_at, title: t.type === 'high' ? 'Új magas teszt ticket' : `Új ticket: ${TYPE_LABEL[t.type]}`, text: [t.mc_name || t.player_name, t.gamemode, t.subject].filter(Boolean).join(' · '), href: '/admin/ticketek' }); }));
  }
  if (atLeast(session, 'admin')) {
    jobs.push(db.from('applications').select('id,discord_name,position,submitted_at').eq('status', 'submitted').gte('submitted_at', since).order('submitted_at', { ascending: false }).limit(30)
      .then(({ data }) => { for (const a of data || []) items.push({ id: `a${a.id}`, kind: 'application', at: a.submitted_at, title: 'Új jelentkezés', text: [a.discord_name, a.position].filter(Boolean).join(' · '), href: '/admin/jelentkezesek' }); }));
    jobs.push(db.from('partner_applications').select('id,discord_name,mc_name,created_at').eq('status', 'submitted').gte('created_at', since).order('created_at', { ascending: false }).limit(30)
      .then(({ data }) => { for (const a of data || []) items.push({ id: `p${a.id}`, kind: 'application', at: a.created_at, title: 'Új Partner Manager jelentkezés', text: [a.discord_name, a.mc_name].filter(Boolean).join(' · '), href: '/admin/jelentkezesek' }); }));
  }
  if (canControl(session)) {
    jobs.push(db.from('ban_requests').select('id,mc_name,discord_id,submitted_by,created_at').eq('status', 'pending').order('created_at', { ascending: false }).limit(20)
      .then(({ data }) => { for (const r of data || []) items.push({ id: `q${r.id}`, kind: 'ban', at: r.created_at, title: 'Új ban kérelem', text: [r.mc_name || r.discord_id, `beküldte: ${r.submitted_by}`].join(' · '), href: '/admin/bannok' }); }));
    jobs.push(db.from('ban_change_requests').select('id,kind,mc_name,discord_id,submitted_by,created_at').eq('status', 'pending').order('created_at', { ascending: false }).limit(20)
      .then(({ data }) => { for (const r of data || []) items.push({ id: `c${r.id}`, kind: 'ban', at: r.created_at, title: { unban: 'Ban feloldási kérelem', edit: 'Ban módosítási kérelem', resend: 'Ban újraküldési kérelem' }[r.kind] || 'Ban módosítási kérelem', text: [r.mc_name || r.discord_id, `beküldte: ${r.submitted_by}`].join(' · '), href: '/admin/bannok' }); }));
    const me = String(session.displayName || '');
    const group = (rows, key, time) => { const o = {}; for (const r of rows) { const k = key(r); if (k) (o[k] ||= []).push(r[time]); } return o; };
    jobs.push(db.from('system_incidents').select('id,title,detail,started_at').eq('severity', 'crit').is('resolved_at', null).gte('started_at', since).limit(10)
      .then(({ data }) => { for (const i of data || []) items.push({ id: `i${i.id}`, kind: 'system', at: i.started_at, title: `Üzemzavar: ${i.title}`, text: i.detail || '', href: '/admin/rendszer' }); }));
    jobs.push(db.from('audit_log').select('id,created_at,actor,action,data,cat').in('action', [...Object.keys(SECURITY_AUDIT), 'dev_request']).gte('created_at', since).order('created_at', { ascending: false }).limit(60)
      .then(({ data }) => {
        for (const x of data || []) {
          const d = x.data || {};
          if (x.action === 'dev_request') {
            if (x.actor === me) continue;
            items.push({ id: `s${x.id}`, kind: 'security', at: x.created_at, title: 'Staff tag belépése új eszközről / helyről', text: [x.actor, d.label, d.ip].filter(Boolean).join(' · '), href: '/admin/eszkozok' });
            continue;
          }
          if (x.actor === me) continue;
          const [title, text] = SECURITY_AUDIT[x.action];
          items.push({ id: `s${x.id}`, kind: 'security', at: x.created_at, title, text: [`Ki: ${x.actor}`, text(d)].filter(Boolean).join(' · '), href: '/admin/fiokok' });
        }
      }));
    jobs.push(db.from('security_alerts').select('id,at,kind,key').in('kind', Object.keys(SECURITY_ALERTS)).gte('at', since).order('at', { ascending: false }).limit(20)
      .then(({ data }) => { for (const a of data || []) items.push({ id: `x${a.id}`, kind: 'security', at: a.at, title: SECURITY_ALERTS[a.kind], text: alertText(a.kind, a.key), href: '/admin/gyanus' }); }));
    jobs.push((async () => {
      const [rh, aud, trash] = await Promise.all([
        db.from('result_history').select('tester_id,created_at').eq('source', 'kiiras').gte('created_at', since).limit(3000),
        db.from('audit_log').select('actor,action,created_at').in('action', ['ban_edit', 'def_delete', 'acc_delete']).gte('created_at', since).limit(1000),
        db.from('log_trash').select('deleted_by,deleted_at').gte('deleted_at', since).limit(1000),
      ]);
      const rows = rh.error ? [] : rh.data || [];
      const ids = [...new Set(rows.map((r) => r.tester_id).filter(Boolean))];
      const names = new Map();
      if (ids.length) for (const st of (await db.from('staff').select('discord_id,name').in('discord_id', ids)).data || []) names.set(st.discord_id, st.name);
      const audit = aud.error ? [] : aud.data || [];
      const tierBy = group(rows, (r) => (r.tester_id ? names.get(r.tester_id) || `Discord ${r.tester_id}` : null), 'created_at');
      const banBy = group(audit.filter((x) => x.action === 'ban_edit'), (x) => x.actor, 'created_at');
      const delBy = {};
      for (const x of audit.filter((y) => y.action !== 'ban_edit')) (delBy[x.actor] ||= []).push(x.created_at);
      for (const x of trash.error ? [] : trash.data || []) if (x.deleted_by) (delBy[x.deleted_by] ||= []).push(x.deleted_at);
      items.push(...bulkItems('tier', tierBy, { n: BULK.tiers, label: 'tier módosítás' }), ...bulkItems('ban', banBy, { n: BULK.bans, label: 'kitiltás módosítás' }), ...bulkItems('del', delBy, { n: BULK.deletes, label: 'törlés' }));
    })());
  }
  await Promise.all(jobs.map((j) => j.catch(() => {})));

  items.sort((a, b) => (a.at < b.at ? 1 : -1));
  const seen = await db.from('admin_notif_seen').select('seen_at').eq('username', session.username).maybeSingle();
  return { items: items.slice(0, 40), seenAt: seen.data?.seen_at || null, serverSeen: !seen.error || !MISSING.includes(String(seen.error.code)) };
}

export async function markSeen(session) {
  const { error } = await adminDb().from('admin_notif_seen').upsert({ username: session.username, seen_at: new Date().toISOString() }, { onConflict: 'username' });
  return !error;
}
