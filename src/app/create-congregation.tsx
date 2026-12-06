import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { Caption, Card, Field, Heading, Page } from '@/components/ui-kit';

/**
 * Minimal shell for Tela 2 (Nova Congregação). Issue #12 replaces the body with
 * the confirmed-email / anonymous auto-admin creation flow. It already receives
 * Nome and Comum Congregação from Tela 1 so that context is not lost.
 */
export default function CreateCongregationScreen() {
  const { name, congregationName } = useLocalSearchParams<{ name?: string; congregationName?: string }>();

  return <Page>
    <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ alignSelf: 'flex-start', paddingVertical: 4, paddingRight: 12 }}>
      <Text style={{ color: '#235a45', fontSize: 22 }}>←</Text>
    </Pressable>
    <Heading>Nova Congregação</Heading>
    <Caption>A paz de Deus, você é o primeiro a entrar nessa congregação.</Caption>
    <Caption>Como primeiro usuário você terá acesso total.</Caption>
    <Card title="Confirme os dados">
      <Field label="Nome" testID="create-congregation-name" value={name ?? ''} editable={false} />
      <Field label="Comum Congregação" testID="create-congregation-name-congregation" value={congregationName ?? ''} editable={false} />
      <Caption>A criação da Comum Congregação será concluída na próxima etapa.</Caption>
    </Card>
  </Page>;
}
