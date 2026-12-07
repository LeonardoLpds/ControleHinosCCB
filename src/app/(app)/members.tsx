import { Redirect } from 'expo-router';
import type { Href } from 'expo-router';
import { View } from 'react-native';
import { Text } from '@/components/ui/typography';
import { useSession } from '@/context/session-context';
import { isLastAdmin } from '@/lib/access-requests';
import { isAdmin, roleLabels } from '@/lib/rbac';
import { supabase } from '@/lib/supabase';
import { Button, Card, Notice, Page, PickerRow, uiStyles } from '@/components/ui-kit';

const memberRoleOptions = [
  ['read', roleLabels.read],
  ['write', roleLabels.write],
  ['admin', roleLabels.admin],
] as const;

export default function MembersScreen() {
  const { session, role, members, requests, message, busy, run } = useSession();

  if (!isAdmin(role)) return <Redirect href={'/(app)/history' as Href} />;

  const currentUserId = session?.user.id ?? '';
  const lastAdmin = isLastAdmin(members, currentUserId);

  function rpc(name: string, args: Record<string, unknown>, success: string) {
    if (!supabase) return;
    void run(() => supabase!.rpc(name, args), success);
  }

  return <Page>
    {message ? <Notice>{message}</Notice> : null}
    {busy ? <Text style={uiStyles.body} className="text-text">Processando…</Text> : null}
    {lastAdmin ? <Notice>Você é o único admin desta Comum Congregação. Promova outro membro antes de sair, ser removido ou mudar seu próprio papel.</Notice> : null}

    <Card title="Solicitações de acesso pendentes">
      {requests.length === 0 ? <Text style={uiStyles.body} className="text-text">Nenhuma solicitação pendente.</Text> : null}
      {requests.map((request) => <View key={request.id} style={uiStyles.row} className="border-t border-border">
        <Text style={uiStyles.body} className="text-text">
          {`Membro ${request.user_id.slice(0, 8)} solicitou ${roleLabels[request.requested_role]}`}
        </Text>
        <Button
          label={`Aprovar ${roleLabels[request.requested_role]}`}
          testID={`access-approve-${request.id}`}
          onPress={() => rpc('review_write_request', { request_id: request.id, approve: true }, 'Solicitação aprovada.')}
        />
        <Button
          label="Recusar"
          secondary
          testID={`access-refuse-${request.id}`}
          onPress={() => rpc('review_write_request', { request_id: request.id, approve: false }, 'Solicitação recusada.')}
        />
      </View>)}
    </Card>

    <Card title="Membros da Comum Congregação">
      {members.map((member) => <View key={member.user_id} style={uiStyles.row} className="border-t border-border">
        <Text style={uiStyles.body} className="text-text">
          {`${member.display_name} · ${roleLabels[member.role]}${member.user_id === currentUserId ? ' (você)' : ''}`}
        </Text>
        {member.user_id === currentUserId ? null : <>
          <PickerRow
            testIDPrefix={`member-role-${member.user_id}`}
            values={memberRoleOptions}
            selected={member.role}
            onSelect={(newRole) => rpc('set_member_role', { target_user: member.user_id, new_role: newRole }, 'Papel atualizado.')}
          />
          <Button
            label="Remover membro"
            secondary
            testID={`member-remove-${member.user_id}`}
            onPress={() => rpc('remove_member', { target_user: member.user_id }, 'Membro removido.')}
          />
        </>}
      </View>)}
      {members.length === 0 ? <Text style={uiStyles.body} className="text-text">Nenhum membro encontrado.</Text> : null}
    </Card>
  </Page>;
}
