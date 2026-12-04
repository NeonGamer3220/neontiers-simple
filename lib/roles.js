export const ROLE_ORDER = ['tester', 'moderator', 'regulator', 'admin', 'coowner', 'manager'];
const LABELS = { tester: 'Teszter', moderator: 'Moderátor', regulator: 'Regulátor', manager: 'Manager', coowner: 'Co-owner', admin: 'Admin' };
export const roleName = (r) => LABELS[r] || r;

export const normRoles = (list) => ROLE_ORDER.filter((r) => (Array.isArray(list) ? list : []).includes(r));
export function splitRoles(list) {
  const r = normRoles(list);
  if (!r.length) return { role: null, extra: [] };
  const role = r[r.length - 1];
  return { role, extra: r.slice(0, -1) };
}
export const allRoles = (role, extra) => normRoles([role, ...(Array.isArray(extra) ? extra : [])]);
export const rolesLabel = (list) => normRoles(list).map(roleName).join(', ') || '–';
export const topRoleLabel = (list) => { const { role } = splitRoles(list); return role ? roleName(role) : '–'; };
