import { describe, expect, it } from 'vitest';
import { getRequestableRoles, isLastAdmin } from '../access-requests';
import type { Role } from '../../domain/permissions';

describe('requestable roles by current role', () => {
  it('lets a read member request writing or admin access', () => {
    expect(getRequestableRoles('read')).toEqual(['write', 'admin']);
  });

  it('lets a write member request admin access only', () => {
    expect(getRequestableRoles('write')).toEqual(['admin']);
  });

  it('lets an admin request nothing', () => {
    expect(getRequestableRoles('admin')).toEqual([]);
  });
});

describe('last admin detection', () => {
  const members: { user_id: string; role: Role }[] = [
    { user_id: 'admin-1', role: 'admin' },
    { user_id: 'writer-1', role: 'write' },
    { user_id: 'reader-1', role: 'read' },
  ];

  it('flags the only admin as the last admin', () => {
    expect(isLastAdmin(members, 'admin-1')).toBe(true);
  });

  it('does not flag a non-admin member', () => {
    expect(isLastAdmin(members, 'writer-1')).toBe(false);
  });

  it('does not flag an admin when another admin remains', () => {
    expect(isLastAdmin([...members, { user_id: 'admin-2', role: 'admin' }], 'admin-1')).toBe(false);
  });

  it('does not flag a user that is not in the member list', () => {
    expect(isLastAdmin(members, 'missing-user')).toBe(false);
  });
});
