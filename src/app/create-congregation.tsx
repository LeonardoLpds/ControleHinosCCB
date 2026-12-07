import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/typography';
import { router, useLocalSearchParams } from 'expo-router';
import type { Href } from 'expo-router';
import { Button, Caption, Field, Heading, Notice, Page } from '@/components/ui-kit';
import { useSession } from '@/context/session-context';
import { isValidEmail, normalizeEmail } from '@/lib/email-validation';

/**
 * Tela 2 (Nova Congregação): the first user of a new Comum Congregação only
 * informs an e-mail and becomes admin immediately, without prior confirmation
 * (ADR 0004).
 */
export default function CreateCongregationScreen() {
  const { name, congregationName } = useLocalSearchParams<{ name?: string; congregationName?: string }>();
  const { configured, message, busy, setMessage, createCongregation } = useSession();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const memberName = (name ?? '').trim();
  const congregation = (congregationName ?? '').trim() || 'Comum Congregação';
  const greeting = memberName
    ? `A paz de Deus, ${memberName}. Você é o primeiro a entrar na ${congregation}.`
    : `A paz de Deus, você é o primeiro a entrar na ${congregation}.`;

  async function enter() {
    const memberEmail = normalizeEmail(email);
    if (!isValidEmail(memberEmail)) {
      setMessage('Informe um e-mail válido.');
      return;
    }
    if (!configured) {
      setMessage('Configure um projeto Supabase para criar a Comum Congregação.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await createCongregation(congregation, null, memberName || 'Admin', memberEmail);
      if (created) router.replace('/(app)/launch' as Href);
    } finally {
      setSubmitting(false);
    }
  }

  return <Page width="form" edges={['top', 'bottom']}>
    <Pressable
      testID="create-congregation-back"
      accessibilityRole="button"
      accessibilityLabel="Voltar"
      onPress={() => router.back()}
      style={styles.back}
    >
      <Text className="text-accent text-[22px]">←</Text>
    </Pressable>
    <Heading>Nova Comum Congregação</Heading>
    {message ? <Notice>{message}</Notice> : null}
    <Caption>{greeting}</Caption>
    <Caption>Como primeiro usuário você terá acesso total.</Caption>
    <View style={styles.form}>
      <Field
        label="E-mail"
        testID="create-congregation-email-input"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        textContentType="emailAddress"
        onSubmitEditing={() => void enter()}
      />
      <Button label="Entrar" testID="create-congregation-submit" onPress={() => void enter()} />
      {submitting || busy ? <ActivityIndicator colorClassName="text-accent" /> : null}
    </View>
  </Page>;
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', paddingVertical: 4, paddingRight: 12 },
  form: { gap: 12, marginTop: 8 },
});
