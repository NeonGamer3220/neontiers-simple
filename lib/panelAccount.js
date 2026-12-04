import crypto from 'node:crypto';
import { DISPLAY_RE } from './admin';
import { allRoles, normRoles, roleName, splitRoles } from './roles';
import { recordStaffChange } from './staffChanges';

const ALPHABET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const genPassword = (n = 20) => Array.from({ length: n }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');

export const POSITION_ROLE = { teszter: 'tester', moderator: 'moderator', regulator: 'regulator' };

export async function createPanelAccount(db, app, actor) {
  const role = POSITION_ROLE[app.position];
  if (!role) return { account: null, created: false, note: 'A Partner Manager pozícióhoz nincs panel szerepkör, ezért panel fiók nem jött létre.' };

  const q = app.discord_id
    ? await db.from('players').select('mc_name,discord_id').eq('discord_id', app.discord_id).maybeSingle()
    : await db.from('players').select('mc_name,discord_id').ilike('mc_name', app.mc_name || '').maybeSingle();
  const player = q.data;
  if (!player?.discord_id || !player?.mc_name) {
    return { account: null, created: false, note: 'Nincs összekötött Minecraft fiók, ezért a panel fiók nem jött létre. A jelentkezőnek össze kell kötnie a fiókját a Discordon, utána add hozzá kézzel a Staff fiókok oldalon.' };
  }
  const discordId = String(player.discord_id);

  let ex = await db.from('admins').select('username,role,extra_roles').eq('discord_id', discordId).maybeSingle();
  if (ex.error) ex = await db.from('admins').select('username,role').eq('discord_id', discordId).maybeSingle();
  if (ex.data) {
    const before = allRoles(ex.data.role, ex.data.extra_roles);
    if (before.includes(role)) return { account: ex.data.username, created: false, note: `Már van panel fiókja (${ex.data.username}), ezért nem jött létre új.` };
    const after = normRoles([...before, role]);
    const { role: top, extra } = splitRoles(after);
    const { error } = await db.from('admins').update({ role: top, extra_roles: extra }).eq('username', ex.data.username);
    if (error) { console.error(error); return { account: ex.data.username, created: false, note: 'Már van panel fiókja, de a szerepkörét nem sikerült bővíteni. Állítsd át kézzel a Staff fiókok oldalon.' }; }
    await recordStaffChange(db, { kind: 'role_change', target: { display: ex.data.username, discordId }, before, after, actor });
    return { account: ex.data.username, created: false, note: `Már volt panel fiókja (${ex.data.username}), a szerepköre bővült: ${roleName(role)}.` };
  }

  const name = String(player.mc_name);
  if (!DISPLAY_RE.test(name)) return { account: null, created: false, note: 'A Minecraft neve nem használható panel felhasználónévként. Hozd létre kézzel a Staff fiókok oldalon.' };
  const clash = await db.from('admins').select('username').eq('username', name.toLowerCase()).maybeSingle();
  if (clash.data) return { account: null, created: false, note: `Már van egy másik panel fiók ezen a néven (${name.toLowerCase()}). Szólj egy managernek vagy adminnak.` };

  const password = genPassword();
  const { error } = await db.rpc('admin_create_account', { p_display: name, p_password: password, p_role: role, p_discord_id: discordId });
  if (error) {
    console.error('admin_create_account:', error.message);
    return { account: null, created: false, note: String(error.message).includes('admin_create_account') ? 'A fiókkezelő SQL még nincs lefuttatva (sql/full_setup.sql).' : 'A panel fiókot nem sikerült létrehozni.' };
  }
  const username = name.toLowerCase();
  const pend = await db.from('panel_pending_credentials').upsert({ discord_id: discordId, username, password, created_at: new Date().toISOString() });
  await recordStaffChange(db, { kind: 'role_change', target: { display: name, discordId }, before: [], after: [role], actor });
  if (pend.error) {
    console.error('panel_pending_credentials:', pend.error.message);
    return { account: username, created: true, note: 'A fiók létrejött, de az első jelszó nem mentődött (futtasd le az sql/application_oral.sql fájlt): a /panel parancs új jelszót fog adni.' };
  }
  return { account: username, created: true, note: 'A fiók létrejött. Az új staff a Discordon a /panel paranccsal kapja meg a nevét és a jelszavát.' };
}
