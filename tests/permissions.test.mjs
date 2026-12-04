import test from 'node:test';
import assert from 'node:assert/strict';
import { canGrantRole, canManageRole, checkRoleChange, diffRoles, isManager, isSelf } from '../lib/permissions.js';

const admin = { username: 'adam', role: 'admin', roles: ['admin'] };
const manager = { username: 'mia', role: 'manager', roles: ['manager'] };
const adminPlusManager = { username: 'bela', role: 'admin', roles: ['admin', 'manager'] };

test('az admin csak teszter / moderátor / regulátor rangot adhat', () => {
  for (const r of ['tester', 'moderator', 'regulator']) assert.equal(canGrantRole(admin, r), true);
  assert.equal(canGrantRole(admin, 'admin'), false);
  assert.equal(canGrantRole(admin, 'manager'), false);
});

test('a manager admint és managert is adhat', () => {
  assert.equal(canGrantRole(manager, 'admin'), true);
  assert.equal(canGrantRole(manager, 'manager'), true);
});

test('a manager rang plusz rangként is managert jelent', () => {
  assert.equal(isManager(adminPlusManager), true);
  assert.equal(canGrantRole(adminPlusManager, 'admin'), true);
});

test('admin és manager fiókot csak manager kezelhet', () => {
  assert.equal(canManageRole(admin, 'regulator'), true);
  assert.equal(canManageRole(admin, 'admin'), false);
  assert.equal(canManageRole(admin, 'manager'), false);
  assert.equal(canManageRole(manager, 'admin'), true);
  assert.equal(canManageRole(manager, 'manager'), true);
});

test('rangváltoztatás: az admin nem emelhet admint, a manager igen', () => {
  assert.equal(checkRoleChange(admin, ['regulator'], ['regulator', 'admin']).ok, false);
  assert.equal(checkRoleChange(manager, ['regulator'], ['regulator', 'admin']).ok, true);
});

test('rangváltoztatás: a meglévő magas rang megtartása nem új adás', () => {
  assert.equal(checkRoleChange(manager, ['admin'], ['admin', 'regulator']).ok, true);
  assert.equal(checkRoleChange(admin, ['regulator'], ['regulator', 'moderator']).ok, true);
});

test('admin rangot az admin nem vehet el másról', () => {
  assert.equal(checkRoleChange(admin, ['admin', 'regulator'], ['regulator']).ok, false);
  assert.equal(checkRoleChange(manager, ['admin', 'regulator'], ['regulator']).ok, true);
});

test('saját fiók felismerése (kis/nagybetű nem számít)', () => {
  assert.equal(isSelf(admin, 'ADAM'), true);
  assert.equal(isSelf(admin, 'valaki'), false);
  assert.equal(isSelf(null, 'adam'), false);
});

test('Discord szinkron: mit kell adni / elvenni', () => {
  assert.deepEqual(diffRoles(['regulator'], ['regulator', 'moderator']), { add: ['moderator'], remove: [] });
  assert.deepEqual(diffRoles(['admin', 'regulator'], ['regulator']), { add: [], remove: ['admin'] });
  assert.deepEqual(diffRoles([], ['tester', 'manager']), { add: [], remove: [] });
  assert.deepEqual(diffRoles(['moderator'], []), { add: [], remove: ['moderator'] });
});
