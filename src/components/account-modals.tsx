import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/typography';
import { useIdentity, useSessionActions } from '@/context/session-context';
import { getAccountLinkLabel, isGoogleOAuthEnabled } from '@/lib/account-recovery';
import { isValidEmail } from '@/lib/email-validation';
import { BottomSheet } from '@/components/bottom-sheet';
import { Button, Notice, Option, TextField } from '@/components/kit';

const signInModes = [['password', 'E-mail + Senha'], ['magic', 'Magic Link']] as const;

type ModalProps = { visible: boolean; onClose: () => void };

export function SignInModal({ visible, onClose }: ModalProps) {
  const { busy, message, setMessage, sendEmailLink, signInWithPassword, signInWithGoogle } = useSessionActions();
  const [mode, setMode] = useState<string>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const googleEnabled = isGoogleOAuthEnabled();

  async function submit() {
    if (!isValidEmail(email)) {
      setMessage('Informe um e-mail válido.');
      return;
    }
    if (mode === 'password') {
      await signInWithPassword(email, password);
      return;
    }
    await sendEmailLink(email);
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Já tenho conta" testID="sign-in-sheet">
      <Text className="text-textSecondary text-[14px] leading-5">Entre para recuperar sua Comum Congregação e seu histórico neste aparelho.</Text>
      <View className="flex-row flex-wrap gap-2">
        {signInModes.map(([value, label]) => (
          <Option
            key={value}
            label={label}
            testID={`sign-in-mode-${value}`}
            selected={mode === value}
            onPress={() => setMode(value)}
          />
        ))}
      </View>
      <TextField
        label="E-mail"
        testID="sign-in-email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        textContentType="emailAddress"
      />
      {mode === 'password' ? <TextField
        label="Senha"
        testID="sign-in-password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        textContentType="password"
      /> : null}
      {message ? <Notice>{message}</Notice> : null}
      <Button
        label={mode === 'password' ? 'Entrar' : 'Enviar Magic Link'}
        testID="sign-in-submit"
        onPress={() => { void submit(); }}
      />
      {googleEnabled ? <Button label="Entrar com Google" testID="sign-in-google" variant="secondary" onPress={() => { void signInWithGoogle(); }} /> : null}
      {busy ? <Text className="text-textSecondary text-[14px] leading-5">Processando…</Text> : null}
      <Button label="Fechar" variant="secondary" onPress={onClose} />
    </BottomSheet>
  );
}

export function AccountLinkModal({ visible, onClose }: ModalProps) {
  const { session } = useIdentity();
  const { busy, message, setMessage, linkAccount, linkGoogle } = useSessionActions();
  const hasEmail = Boolean(session?.user.email);
  const isAnonymous = Boolean(session?.user.is_anonymous);
  const label = getAccountLinkLabel(hasEmail, isAnonymous);
  const googleEnabled = isGoogleOAuthEnabled();
  const [email, setEmail] = useState(session?.user.email ?? '');
  const [password, setPassword] = useState('');

  async function submit() {
    if (!isValidEmail(email)) {
      setMessage('Informe um e-mail válido.');
      return;
    }
    await linkAccount(email, password);
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} title={label} testID="account-link-sheet">
      <Text className="text-textSecondary text-[14px] leading-5">
        {hasEmail
          ? 'Defina uma senha ou vincule o Google para entrar em outros aparelhos sem perder seu histórico.'
          : 'Crie sua conta para entrar em outros aparelhos sem perder seu histórico.'}
      </Text>
      <TextField
        label="E-mail"
        testID="account-link-email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        textContentType="emailAddress"
      />
      <TextField
        label="Senha"
        testID="account-link-password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        textContentType="newPassword"
      />
      {message ? <Notice>{message}</Notice> : null}
      <Button label="Salvar e-mail e senha" testID="drawer-account-link" onPress={() => { void submit(); }} />
      {googleEnabled ? <Button label={hasEmail ? 'Vincular Google' : 'Criar conta com Google'} testID="account-link-google" variant="secondary" onPress={() => { void linkGoogle(); }} /> : null}
      {busy ? <Text className="text-textSecondary text-[14px] leading-5">Processando…</Text> : null}
      <Button label="Fechar" variant="secondary" onPress={onClose} />
    </BottomSheet>
  );
}
