import { useMemo, useState } from 'react';
import { useIdentity, useSessionActions, useSessionData } from '@/context/session-context';
import type { MemberListItem } from '@/domain/membership';
import type { Role } from '@/domain/permissions';
import { capabilities } from '@/domain/permissions';
import { isLastAdmin } from '@/lib/access-requests';
import { removeMember, reviewWriteRequest, setMemberRole } from '@/data/members';

/**
 * Owns everything the members screen does: the selected member sheet, the
 * role/request/removal commands and the last-admin rule. The screen component
 * only renders what this returns.
 */
export function useMembers() {
  const { session, role } = useIdentity();
  const { members, requests } = useSessionData();
  const { message, busy, run } = useSessionActions();
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);

  const currentUserId = session?.user.id ?? '';
  const canManage = capabilities.canManageMembers(role);
  const lastAdmin = isLastAdmin(members, currentUserId);
  const selectedMember = useMemo(
    () => members.find((member) => member.user_id === selectedMemberId) ?? null,
    [members, selectedMemberId],
  );
  const selectedRequest = useMemo(
    () => requests.find((request) => request.user_id === selectedMemberId) ?? null,
    [requests, selectedMemberId],
  );

  function openMember(member: MemberListItem) {
    setSelectedMemberId(member.user_id);
  }

  function closeMember() {
    setSelectedMemberId(null);
  }

  function changeRole(member: MemberListItem, value: Role) {
    void run(async () => {
      const result = await setMemberRole(member.user_id, value);
      if (!result.ok) throw result.error;
    }, 'Papel atualizado.');
  }

  function approveRequest(requestId: string) {
    void run(async () => {
      const result = await reviewWriteRequest(requestId, true);
      if (!result.ok) throw result.error;
    }, 'Solicitação aprovada.');
  }

  function refuseRequest(requestId: string) {
    void run(async () => {
      const result = await reviewWriteRequest(requestId, false);
      if (!result.ok) throw result.error;
    }, 'Solicitação recusada.');
  }

  function removeSelectedMember(member: MemberListItem) {
    void run(async () => {
      const result = await removeMember(member.user_id);
      if (!result.ok) throw result.error;
    }, 'Membro removido.').then((removed) => {
      if (removed) setSelectedMemberId(null);
    });
  }

  return {
    message,
    busy,
    canManage,
    lastAdmin,
    currentUserId,
    members,
    selectedMember,
    selectedRequest,
    openMember,
    closeMember,
    changeRole,
    approveRequest,
    refuseRequest,
    removeSelectedMember,
  };
}
