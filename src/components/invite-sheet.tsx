import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/typography';
import { useIdentity, useSessionActions } from '@/context/session-context';
import { buildInviteUrl, copyAndShareInvite } from '@/lib/invites';
import { roleLabels, type Role } from '@/domain/permissions';
import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/kit';

const inviteRoles: Role[] = ['read', 'write', 'admin'];

export function InviteSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { congregationName } = useIdentity();
  const { issueInvitation, busy } = useSessionActions();
  const [issuedCode, setIssuedCode] = useState('');
  const [feedback, setFeedback] = useState('');

  async function generate(role: Role) {
    setFeedback('');
    const code = await issueInvitation(role);
    if (!code) return;
    setIssuedCode(code);
    const { copied, shared } = await copyAndShareInvite(code, congregationName);
    setFeedback(
      copied && shared
        ? 'Link copiado e compartilhado.'
        : copied
          ? 'Link copiado. Compartilhe o código abaixo.'
          : shared
            ? 'Convite compartilhado. Copie o código abaixo.'
            : 'Copie o link ou o código abaixo.',
    );
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Gerar Convite" testID="invite-sheet">
      <Text className="text-textSecondary text-[14px] leading-5">Escolha o acesso do convidado. O convite vale 48 horas e só pode ser usado uma vez.</Text>
      <View className="gap-2">
        {inviteRoles.map((role) => (
          <Button
            key={role}
            label={roleLabels[role]}
            testID={`invite-option-${role}`}
            onPress={() => { void generate(role); }}
          />
        ))}
      </View>
      {busy ? <Text className="text-textSecondary text-[14px] leading-5">Gerando…</Text> : null}
      {issuedCode ? (
        <View className="gap-2">
          <Text selectable testID="invite-issued-link" className="text-[15px] tracking-[1px] p-3 bg-surfaceMuted text-text rounded-control">{buildInviteUrl(issuedCode)}</Text>
          <Text selectable testID="invite-issued-code" className="text-[15px] tracking-[1px] p-3 bg-surfaceMuted text-text rounded-control">{issuedCode}</Text>
          {feedback ? <Text className="text-textSecondary text-[14px] leading-5">{feedback}</Text> : null}
        </View>
      ) : null}
      <Button label="Fechar" variant="secondary" onPress={onClose} />
    </BottomSheet>
  );
}
