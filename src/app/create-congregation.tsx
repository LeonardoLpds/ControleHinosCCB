import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Text } from '@/components/ui/typography';
import { router, useLocalSearchParams } from 'expo-router';
import type { Href } from 'expo-router';
import { Button, Notice, Page, TextField } from '@/components/kit';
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
    <Button
      label="← Voltar"
      variant="text"
      accessibilityLabel="Voltar"
      testID="create-congregation-back"
      className="self-start"
      onPress={() => router.back()}
    />
    <Text accessibilityRole="header" className="text-[28px] font-semibold text-text">Nova Comum Congregação</Text>
    {message ? <Notice>{message}</Notice> : null}
    <Text className="text-[15px] leading-[22px] text-textSecondary">{greeting}</Text>
    <Text className="text-[15px] leading-[22px] text-textSecondary">Como primeiro usuário você terá acesso total.</Text>
    <View className="mt-2 gap-3">
      <TextField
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
