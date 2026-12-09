import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Text } from '@/components/ui/typography';
import { router, useLocalSearchParams } from 'expo-router';
import type { Href } from 'expo-router';
import { Button, Notice, Page, TextField } from '@/components/kit';
import { useSession } from '@/context/session-context';
import { isValidEmail, normalizeEmail } from '@/lib/email-validation';

const keywordStyle = { color: '#5D6675', borderBottomWidth: 1, borderBottomColor: '#D3D8E1' } as const;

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
      accessibilityRole="button"
      accessibilityLabel="Voltar"
      testID="create-congregation-back"
      onPress={() => router.back()}
      className="min-h-11 self-start justify-center"
    >
      <Text className="text-[9px] font-medium uppercase tracking-[2px] text-textSecondary">Voltar</Text>
    </Pressable>
    <Text accessibilityRole="header" className="text-[30px] font-medium tracking-[-1px] text-text">Nova Comum Congregação</Text>
    {message ? <Notice>{message}</Notice> : null}
    <Text className="text-[13px] leading-[20px] text-textSecondary">{greeting}</Text>
    <View className="flex-row flex-wrap items-baseline">
      <Text className="text-[13px] leading-[20px] text-textSecondary">Como primeiro usuário você terá </Text>
      <Text className="text-[13px] leading-[20px]" style={keywordStyle}>acesso total</Text>
      <Text className="text-[13px] leading-[20px] text-textSecondary">.</Text>
    </View>
    <View className="mt-2 w-full max-w-[300px] self-center gap-3">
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
