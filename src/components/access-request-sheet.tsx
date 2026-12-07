import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSession } from '@/context/session-context';
import { getRequestableRoles } from '@/lib/access-requests';
import type { RequestableRole } from '@/lib/access-requests';
import { roleLabels } from '@/lib/rbac';
import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/ui-kit';

export function AccessRequestSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { role, requestAccess, busy } = useSession();
  const [sentRole, setSentRole] = useState<RequestableRole | null>(null);
  const options = role ? getRequestableRoles(role) : [];

  async function submit(target: RequestableRole) {
    const sent = await requestAccess(target);
    if (sent) setSentRole(target);
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Solicitar Acesso" testID="access-request-sheet">
      <Text style={styles.hint}>
        Escolha o nível de acesso que deseja solicitar. Um administrador da Comum Congregação aprova o pedido.
      </Text>
      {sentRole ? <Text accessibilityRole="alert" style={styles.success}>{`Solicitação de ${roleLabels[sentRole]} enviada ao Admin.`}</Text> : null}
      <View style={styles.options}>
        {options.map((target) => (
          <Button
            key={target}
            label={roleLabels[target]}
            testID={`access-request-option-${target}`}
            onPress={() => { void submit(target); }}
          />
        ))}
      </View>
      {options.length === 0 ? <Text style={styles.hint}>Você já possui o acesso máximo desta Comum Congregação.</Text> : null}
      {busy ? <Text style={styles.hint}>Enviando…</Text> : null}
      <Button label="Fechar" secondary onPress={onClose} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  hint: { color: '#64736a', fontSize: 14, lineHeight: 20 },
  success: { color: '#183d30', padding: 12, backgroundColor: '#e1eee5', borderRadius: 10, fontSize: 14 },
  options: { gap: 8 },
});
