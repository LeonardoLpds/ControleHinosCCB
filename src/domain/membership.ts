import type { Role } from './permissions';

/** Access level stored in `public.access_role`; the app's Role union. */
export type AccessRole = Role;

/** Row of `public.memberships`, mirroring supabase/schema.sql. */
export type MemberRow = {
  user_id: string;
  congregation_id: string;
  role: AccessRole;
  display_name: string;
  created_at: string;
  email: string | null;
};

/** One row of the `list_members` RPC: membership summary plus identity status. */
export type MemberListItem = Pick<MemberRow, 'user_id' | 'display_name' | 'role'> & {
  identity_confirmed: boolean;
};

/** Row of `public.write_requests`, mirroring supabase/schema.sql. */
export type WriteRequestRow = {
  id: string;
  congregation_id: string;
  user_id: string;
  status: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  requested_role: AccessRole;
};

/** Pending request fields a session loads for admins. */
export type WriteRequestSummary = Pick<
  WriteRequestRow,
  'id' | 'user_id' | 'status' | 'requested_role'
>;

/** Row of `public.invitations`, mirroring supabase/schema.sql. */
export type InvitationRow = {
  id: string;
  congregation_id: string;
  code_hash: string;
  role: AccessRole;
  expires_at: string;
  used_by: string | null;
  used_at: string | null;
  created_by: string;
  created_at: string;
};
