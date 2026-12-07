import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSession } from '@/context/session-context';
import { buildInviteUrl, copyAndShareInvite } from '@/lib/invites';
import { roleLabels, type Role } from '@/lib/rbac';
import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/ui-kit';

const inviteRoles: Role[] = ['read', 'write', 'admin'];

export function InviteSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { congregationName, issueInvitation, busy } = useSession();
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
      <Text style={styles.hint}>Escolha o acesso do convidado. O convite vale 48 horas e só pode ser usado uma vez.</Text>
      <View style={styles.options}>
        {inviteRoles.map((role) => (
          <Button
            key={role}
            label={roleLabels[role]}
            testID={`invite-option-${role}`}
            onPress={() => { void generate(role); }}
          />
        ))}
      </View>
      {busy ? <Text style={styles.hint}>Gerando…</Text> : null}
      {issuedCode ? (
        <View style={styles.result}>
          <Text selectable testID="invite-issued-link" style={styles.code}>{buildInviteUrl(issuedCode)}</Text>
          <Text selectable testID="invite-issued-code" style={styles.code}>{issuedCode}</Text>
          {feedback ? <Text style={styles.hint}>{feedback}</Text> : null}
        </View>
      ) : null}
      <Button label="Fechar" secondary onPress={onClose} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  hint: { color: '#64736a', fontSize: 14, lineHeight: 20 },
  options: { gap: 8 },
  result: { gap: 8 },
  code: { fontSize: 15, letterSpacing: 1, padding: 12, backgroundColor: '#f3f6f2', color: '#183d30', borderRadius: 8 },
});
