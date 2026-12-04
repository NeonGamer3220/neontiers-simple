export const ASSIGNABLE = ['tester', 'moderator', 'regulator'];
export const HIGH = ['admin', 'coowner', 'manager'];

const rolesOf = (session) => (Array.isArray(session?.roles) && session.roles.length ? session.roles : [session?.role]).filter(Boolean);
export const isManager = (session) => rolesOf(session).includes('manager');

export const isCoowner = (session) => rolesOf(session).includes('coowner');

export const canManageRole = (session, role) => ASSIGNABLE.includes(role) || (isManager(session) && HIGH.includes(role));

// Figyelmeztetés: a co-owner (az admin jogai mellett) az admint és a managert is figyelmeztetheti.
export const canWarnRole = (session, role) => canManageRole(session, role) || (isCoowner(session) && ['admin', 'manager'].includes(role));

export const canGrantRole = (session, role) => ASSIGNABLE.includes(role) || isManager(session);

export const isSelf = (session, username) => Boolean(session?.username) && session.username === String(username || '').toLowerCase();

export function checkRoleChange(session, before, after) {
  const added = after.filter((r) => !before.includes(r));
  if (added.some((r) => !canGrantRole(session, r))) return { ok: false, error: 'Admin és manager rangot csak manager adhat.' };
  const removed = before.filter((r) => !after.includes(r));
  if (removed.some((r) => !canManageRole(session, r))) return { ok: false, error: 'Admin és manager rangot csak manager vehet el.' };
  return { ok: true };
}

export const SYNCED_ROLES = ['regulator', 'moderator', 'admin'];
export function diffRoles(before = [], after = []) {
  const keep = (list) => list.filter((r) => SYNCED_ROLES.includes(r));
  const b = keep(before), a = keep(after);
  return { add: a.filter((r) => !b.includes(r)), remove: b.filter((r) => !a.includes(r)) };
}
