import { useEffect, useRef, useState } from 'react';
import { Text } from '@/components/ui/typography';
import { useIdentity, useSessionActions } from '@/context/session-context';
import { extractInviteCode } from '@/lib/invites';
import { BottomSheet } from '@/components/bottom-sheet';
import { Button, Notice, TextField } from '@/components/kit';

type RedeemInviteModalProps = {
  visible: boolean;
  initialCode?: string;
  initialName?: string;
  /** Deep link: accept as soon as a code and a name are present. */
  autoAccept?: boolean;
  onClose: () => void;
};

const AUTO_ACCEPT_DELAY_MS = 400;

export function RedeemInviteModal({
  visible,
  initialCode = '',
  initialName = '',
  autoAccept = false,
  onClose,
}: RedeemInviteModalProps) {
  const { session } = useIdentity();
  const { startAnonymous, redeemInvitation, busy, message, setMessage } = useSessionActions();
  const [name, setName] = useState(initialName);
  const [code, setCode] = useState(() => extractInviteCode(initialCode));
  const submitted = useRef(false);
  const submitRef = useRef<() => Promise<void>>(async () => {});

  async function submit() {
    const inviteCode = extractInviteCode(code);
    const memberName = name.trim() || 'Participante';
    if (!inviteCode) {
      setMessage('Informe o código do convite.');
      return;
    }
    if (!session && !(await startAnonymous(memberName))) return;
    const redeemed = await redeemInvitation(inviteCode, memberName);
    if (redeemed) onClose();
  }

  useEffect(() => {
    submitRef.current = submit;
  });

  useEffect(() => {
    if (!visible || !autoAccept || submitted.current) return;
    if (!extractInviteCode(code) || !name.trim()) return;
    // Wait for a typing pause so a half-typed name is never submitted. The ref
    // marks the single automatic attempt: a failure keeps the sheet open for a
    // manual retry instead of looping.
    const timer = setTimeout(() => {
      if (submitted.current) return;
      submitted.current = true;
      void submitRef.current();
    }, AUTO_ACCEPT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [visible, autoAccept, code, name]);

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Entrar com convite" testID="redeem-invite-sheet">
      <Text className="text-textSecondary text-[14px] leading-5">Cole o link ou o código do convite de uso único.</Text>
      <TextField label="Nome" testID="redeem-invite-name" value={name} onChangeText={setName} autoCapitalize="words" textContentType="name" />
      <TextField label="Código do convite" testID="redeem-invite-code" value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} />
      {message ? <Notice>{message}</Notice> : null}
      <Button label="Usar convite" testID="redeem-invite-submit" onPress={() => { void submit(); }} />
      {busy ? <Text className="text-textSecondary text-[14px] leading-5">Processando…</Text> : null}
      <Button label="Fechar" variant="secondary" onPress={onClose} />
    </BottomSheet>
  );
}
