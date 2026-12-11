import { describe, expect, it } from 'vitest';
import { canWrite, drawerItems, initialRoute, isAdmin, resolveAccess, roleLabel, type Role } from '../permissions';

describe('initial route by role', () => {
  it('sends unauthenticated or membership-less users to the inicial screen', () => {
    expect(initialRoute(null)).toBe('/');
    expect(initialRoute(undefined)).toBe('/');
  });

  it('sends write and admin users to the launch screen', () => {
    expect(initialRoute('write')).toBe('/(app)/launch');
    expect(initialRoute('admin')).toBe('/(app)/launch');
  });

  it('sends read users to the history screen', () => {
    expect(initialRoute('read')).toBe('/(app)/history');
  });
});

describe('route access guard', () => {
  it('redirects read users away from the launch route', () => {
    expect(resolveAccess('read', '/(app)/launch')).toBe('/(app)/history');
    expect(resolveAccess('read', '/launch')).toBe('/(app)/history');
  });

  it('allows write and admin users into every app route', () => {
    for (const role of ['write', 'admin'] as const) {
      for (const path of ['/(app)/launch', '/(app)/history', '/(app)/rehearsal', '/(app)/analytics']) {
        expect(resolveAccess(role, path)).toBeNull();
      }
    }
  });

  it('redirects unauthenticated or membership-less users out of the app routes', () => {
    for (const path of ['/(app)/launch', '/(app)/history', '/(app)/rehearsal', '/(app)/analytics', '/launch']) {
      expect(resolveAccess(null, path)).toBe('/');
    }
  });

  it('lets read users into history, rehearsal and analytics', () => {
    for (const path of ['/(app)/history', '/(app)/rehearsal', '/(app)/analytics']) {
      expect(resolveAccess('read', path)).toBeNull();
    }
  });
});

describe('role predicates', () => {
  it('treats write and admin as writers', () => {
    expect(canWrite('read')).toBe(false);
    expect(canWrite('write')).toBe(true);
    expect(canWrite('admin')).toBe(true);
    expect(canWrite(null)).toBe(false);
  });

  it('treats only admin as admin', () => {
    expect(isAdmin('read')).toBe(false);
    expect(isAdmin('write')).toBe(false);
    expect(isAdmin('admin')).toBe(true);
    expect(isAdmin(null)).toBe(false);
  });
});

describe('drawer item visibility by role', () => {
  it('hides launch and invite from read users and offers access request', () => {
    const items = drawerItems('read');
    expect(items).not.toContain('launch');
    expect(items).not.toContain('invite');
    expect(items).toContain('request-access');
    expect(items).toEqual(expect.arrayContaining(['history', 'rehearsal', 'analytics', 'account', 'leave']));
  });

  it('shows launch to write users and keeps invite admin-only', () => {
    const items = drawerItems('write');
    expect(items).toContain('launch');
    expect(items).not.toContain('invite');
    expect(items).toContain('request-access');
  });

  it('shows invite only to admin users and hides the access request', () => {
    const items = drawerItems('admin');
    expect(items).toContain('launch');
    expect(items).toContain('invite');
    expect(items).not.toContain('request-access');
  });

  it('shows no drawer items without a membership role', () => {
    expect(drawerItems(null)).toEqual([]);
  });
});

describe('role labels', () => {
  it('renders the Portuguese label for each role', () => {
    const labels: Record<Role, string> = { read: 'Leitura', write: 'Escrita', admin: 'Admin' };
    for (const [role, label] of Object.entries(labels)) expect(roleLabel(role as Role)).toBe(label);
  });
});
