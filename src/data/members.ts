import type { MemberListItem } from '../domain/membership';
import type { Role } from '../domain/permissions';
import { db, runQuery } from './client';
import type { Result } from './client';

/** Every member of the current Comum Congregação, as the list RPC returns. */
export function listMembers(): Promise<Result<MemberListItem[]>> {
  return runQuery(async () => {
    const { data, error } = await db.rpc('list_members');
    return { data: (data ?? []) as MemberListItem[], error };
  });
}

export function removeMember(userId: string): Promise<Result<void>> {
  return runQuery<void>(() => db.rpc('remove_member', { target_user: userId }));
}

export function setMemberRole(userId: string, role: Role): Promise<Result<void>> {
  return runQuery<void>(() => db.rpc('set_member_role', { target_user: userId, new_role: role }));
}

/** Approves or refuses a pending access request. */
export function reviewWriteRequest(requestId: string, approve: boolean): Promise<Result<void>> {
  return runQuery<void>(() => db.rpc('review_write_request', { request_id: requestId, approve }));
}
