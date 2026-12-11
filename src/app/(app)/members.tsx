import { useState } from 'react';
import { Redirect } from 'expo-router';
import type { Href } from 'expo-router';
import { Pressable, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useCSSVariable } from 'uniwind';
import { Text } from '@/components/ui/typography';
import { useIdentity, useSessionActions, useSessionData } from '@/context/session-context';
import type { MemberListItem } from '@/domain/membership';
import { isLastAdmin } from '@/lib/access-requests';
import { capabilities, roleLabels } from '@/domain/permissions';
import { removeMember, reviewWriteRequest, setMemberRole } from '@/data/members';
import { BottomSheet } from '@/components/bottom-sheet';
import { Button, Notice, Option, Page, useFocusOutline } from '@/components/kit';

const memberRoleOptions = [
  ['read', roleLabels.read],
  ['write', roleLabels.write],
  ['admin', roleLabels.admin],
] as const;

const chevronIcon = { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' } as const;

function MemberRow({ member, isCurrent, first, onPress }: {
  member: MemberListItem;
  isCurrent: boolean;
  first: boolean;
  onPress: () => void;
}) {
  const focus = useFocusOutline();
  const chevronColor = useCSSVariable('--color-textSecondary') as string | undefined;

  return (
    <Pressable
      testID={`member-row-${member.user_id}`}
      accessibilityRole="button"
      accessibilityLabel={`${member.display_name}, ${roleLabels[member.role]}`}
      onPress={onPress}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      style={focus.outline}
      className={`min-h-12 flex-row items-center gap-2 active:bg-surfaceMuted ${first ? '' : 'border-t border-border'}`}
    >
      <View className="min-w-0 flex-1 flex-row items-baseline gap-1.5">
        <Text numberOfLines={1} className="text-[14px] font-medium text-text">{member.display_name}</Text>
        {isCurrent ? <Text className="text-[8px] uppercase tracking-[1.2px] text-textSecondary">(você)</Text> : null}
      </View>
      <Text className="text-[8px] uppercase tracking-[1.2px] text-textSecondary">{roleLabels[member.role]}</Text>
      <SymbolView
        name={chevronIcon}
        size={14}
        tintColor={chevronColor}
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        aria-hidden
      />
    </Pressable>
  );
}

export default function MembersScreen() {
  const { session, role } = useIdentity();
  const { members, requests } = useSessionData();
  const { message, busy, run } = useSessionActions();
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);

  if (!capabilities.canManageMembers(role)) return <Redirect href={'/(app)/history' as Href} />;

  const currentUserId = session?.user.id ?? '';
  const lastAdmin = isLastAdmin(members, currentUserId);
  const selectedMember = members.find((member) => member.user_id === selectedMemberId) ?? null;
  const selectedRequest = requests.find((request) => request.user_id === selectedMemberId) ?? null;

  function removeSelectedMember(member: MemberListItem) {
    void run(async () => {
      const result = await removeMember(member.user_id);
      if (!result.ok) throw result.error;
    }, 'Membro removido.').then((removed) => {
      if (removed) setSelectedMemberId(null);
    });
  }

  return <Page>
    <View className="flex-row flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <Text accessibilityRole="header" className="text-[20px] font-medium tracking-[-0.5px] text-text">Membros</Text>
      <Text className="text-[8px] uppercase tracking-[1.2px] text-textSecondary">{members.length} MEMBROS</Text>
    </View>

    {message ? <Notice>{message}</Notice> : null}
    {busy ? <Text className="text-[15px] leading-[22px] text-text">Processando…</Text> : null}

    {lastAdmin ? <View className="flex-row gap-2.5 border-t border-text pt-2">
      <Text className="text-[10px] font-semibold text-text">!</Text>
      <Text className="flex-1 text-[11.5px] leading-[16px] text-text">
        Você é o único admin desta Comum Congregação. Promova outro membro antes de sair, ser removido ou mudar seu próprio papel.
      </Text>
    </View> : null}

    <View>
      {members.map((member, index) => <MemberRow
        key={member.user_id}
        member={member}
        isCurrent={member.user_id === currentUserId}
        first={index === 0}
        onPress={() => setSelectedMemberId(member.user_id)}
      />)}
      {members.length === 0 ? <Text className="text-[15px] leading-[22px] text-text">Nenhum membro encontrado.</Text> : null}
    </View>

    <BottomSheet
      visible={selectedMember !== null}
      onClose={() => setSelectedMemberId(null)}
      title="Membro"
      testID="member-sheet"
    >
      {selectedMember ? <View className="gap-3">
        <View className="gap-1">
          <Text className="text-[20px] font-semibold text-text">{selectedMember.display_name}</Text>
          <Text className="text-[9px] uppercase tracking-[1.5px] text-textSecondary">{roleLabels[selectedMember.role]}</Text>
        </View>

        {selectedMember.user_id === currentUserId ? null : <>
          <View className="flex-row flex-wrap gap-x-4">
            {memberRoleOptions.map(([value, label]) => <Option
              key={value}
              label={label}
              selected={selectedMember.role === value}
              testID={`member-role-${selectedMember.user_id}-${value}`}
              onPress={() => void run(async () => {
                const result = await setMemberRole(selectedMember.user_id, value);
                if (!result.ok) throw result.error;
              }, 'Papel atualizado.')}
            />)}
          </View>

          {selectedRequest ? <View className="gap-2 border-t border-border pt-2.5">
            <Text className="text-[8px] uppercase tracking-[1.2px] text-textSecondary">
              {`Solicitação · ${roleLabels[selectedRequest.requested_role]}`}
            </Text>
            <View className="flex-row gap-2">
              <Button
                className="flex-1"
                label="Aprovar"
                testID={`access-approve-${selectedRequest.id}`}
                onPress={() => void run(async () => {
                  const result = await reviewWriteRequest(selectedRequest.id, true);
                  if (!result.ok) throw result.error;
                }, 'Solicitação aprovada.')}
              />
              <Button
                className="flex-1"
                label="Recusar"
                variant="secondary"
                testID={`access-refuse-${selectedRequest.id}`}
                onPress={() => void run(async () => {
                  const result = await reviewWriteRequest(selectedRequest.id, false);
                  if (!result.ok) throw result.error;
                }, 'Solicitação recusada.')}
              />
            </View>
          </View> : null}

          <Button
            label="Remover membro"
            variant="secondary"
            testID={`member-remove-${selectedMember.user_id}`}
            onPress={() => removeSelectedMember(selectedMember)}
          />
        </>}
      </View> : null}
    </BottomSheet>
  </Page>;
}
