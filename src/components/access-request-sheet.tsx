import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/typography';
import { useIdentity, useSessionActions } from '@/context/session-context';
import { getRequestableRoles } from '@/lib/access-requests';
import type { RequestableRole } from '@/lib/access-requests';
import { roleLabels } from '@/domain/permissions';
import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/kit';

export function AccessRequestSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { role } = useIdentity();
  const { requestAccess, busy } = useSessionActions();
  const [sentRole, setSentRole] = useState<RequestableRole | null>(null);
  const options = role ? getRequestableRoles(role) : [];

  async function submit(target: RequestableRole) {
    const sent = await requestAccess(target);
    if (sent) setSentRole(target);
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Solicitar Acesso" testID="access-request-sheet">
      <Text className="text-textSecondary text-[14px] leading-5">
        Escolha o nível de acesso que deseja solicitar. Um administrador da Comum Congregação aprova o pedido.
      </Text>
      {sentRole ? <Text accessibilityRole="alert" className="text-text p-3 bg-accentSoft rounded-field text-[14px]">{`Solicitação de ${roleLabels[sentRole]} enviada ao Admin.`}</Text> : null}
      <View className="gap-2">
        {options.map((target) => (
          <Button
            key={target}
            label={roleLabels[target]}
            testID={`access-request-option-${target}`}
            onPress={() => { void submit(target); }}
          />
        ))}
      </View>
      {options.length === 0 ? <Text className="text-textSecondary text-[14px] leading-5">Você já possui o acesso máximo desta Comum Congregação.</Text> : null}
      {busy ? <Text className="text-textSecondary text-[14px] leading-5">Enviando…</Text> : null}
      <Button label="Fechar" variant="secondary" onPress={onClose} />
    </BottomSheet>
  );
}
