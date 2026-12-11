import type { Role } from '../domain/permissions';

/** Access levels a member can ask an admin to grant, given their current role. */
export type RequestableRole = 'write' | 'admin';

export function getRequestableRoles(currentRole: Role): RequestableRole[] {
  if (currentRole === 'read') return ['write', 'admin'];
  if (currentRole === 'write') return ['admin'];
  return [];
}

type MemberRole = { user_id: string; role: Role };

/**
 * True when the current user is the only admin left in the congregation, so
 * leaving, demoting themselves or being removed would orphan it (ADR 0001).
 */
export function isLastAdmin(members: readonly MemberRole[], currentUserId: string): boolean {
  const admins = members.filter((member) => member.role === 'admin');
  return admins.length === 1 && admins[0].user_id === currentUserId;
}
