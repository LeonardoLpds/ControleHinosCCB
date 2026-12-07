import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/ui/typography';
import type { TextInputInstance } from 'react-native';
import { Redirect } from 'expo-router';
import type { Href } from 'expo-router';
import { useSession } from '@/context/session-context';
import type { RehearsalPerformance } from '@/lib/rehearsal';
import {
  formatIsoDate,
  formatSongCode,
  getNextPosition,
  positionLabels,
  positionShortLabels,
  positions,
  serviceLabels,
  serviceTypes,
  validateSongRange,
} from '@/lib/domain';
import { canWrite } from '@/lib/rbac';
import type { Position, ServiceType, SongKind } from '@/lib/domain';
import { createPerformanceSubmission } from '@/lib/performance-submission';
import type { PerformanceSubmission } from '@/lib/performance-submission';
import {
  formatRehearsalBadge,
  getLastServicePerformance,
  markForRehearsal,
} from '@/lib/rehearsal';
import { BottomSheet } from '@/components/bottom-sheet';
import { ServiceDateField } from '@/components/service-date-field';
import { Button, Field, Notice, Page } from '@/components/ui-kit';

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const newKey = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
  const random = Math.floor(Math.random() * 16);
  return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
});

export default function LaunchScreen() {
  const { role, message, appendSong, services, performances } = useSession();
  const [serviceDate, setServiceDate] = useState(today());
  const [serviceType, setServiceType] = useState<ServiceType>('official');
  const [position, setPosition] = useState<Position>('silence');
  const [songKind, setSongKind] = useState<SongKind>('hymn');
  const [songInput, setSongInput] = useState('');
  const [validationError, setValidationError] = useState('');
  const [draft, setDraft] = useState<PerformanceSubmission | null>(null);
  const [serviceSheetOpen, setServiceSheetOpen] = useState(false);
  const [positionSheetOpen, setPositionSheetOpen] = useState(false);
  const [kindSheetOpen, setKindSheetOpen] = useState(false);
  const [rehearsalTarget, setRehearsalTarget] = useState<RehearsalPerformance | null>(null);
  const [rehearsalReason, setRehearsalReason] = useState('');
  const [rehearsalError, setRehearsalError] = useState('');
  const [rehearsalConfirmation, setRehearsalConfirmation] = useState('');
  const [savingRehearsal, setSavingRehearsal] = useState(false);
  const [focusRequest, setFocusRequest] = useState(0);
  const inputRef = useRef<TextInputInstance>(null);

  // Focus after the render that applies the submit result: focusing during the
  // event handler loses the race against the re-render on slower devices.
  useEffect(() => {
    if (!focusRequest) return;
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [focusRequest]);

  const lastPerformance = getLastServicePerformance(services, performances, { serviceDate, serviceType });

  useEffect(() => {
    if (!rehearsalConfirmation) return;
    const timer = setTimeout(() => setRehearsalConfirmation(''), 4000);
    return () => clearTimeout(timer);
  }, [rehearsalConfirmation]);

  if (!canWrite(role)) return <Redirect href={'/(app)/history' as Href} />;

  function focusInput() {
    setFocusRequest((request) => request + 1);
  }

  function selectServiceType(value: ServiceType) {
    setServiceType(value);
    setServiceSheetOpen(false);
  }

  function selectPosition(value: Position) {
    setPosition(value);
    setPositionSheetOpen(false);
  }

  function selectSongKind(value: SongKind) {
    setSongKind(value);
    setSongInput('');
    setValidationError('');
    setKindSheetOpen(false);
    focusInput();
  }

  function appendSuccess(submission: PerformanceSubmission) {
    setDraft(null);
    setSongInput('');
    setValidationError('');
    setPosition(getNextPosition(submission.position));
    focusInput();
  }

  function submit() {
    const number = Number(songInput);
    if (!songInput.trim() || !validateSongRange(songKind, number)) {
      setValidationError(songKind === 'hymn' ? 'Use um Hino de 1 a 480.' : 'Use um Coro de 1 a 6.');
      focusInput();
      return;
    }
    setValidationError('');
    const submission = createPerformanceSubmission(
      formatSongCode(songKind, number),
      newKey(),
      { serviceDate, serviceType, position },
    );
    void appendSong(submission).then((saved) => {
      if (!saved) {
        setDraft(submission);
        return;
      }
      appendSuccess(submission);
    });
  }

  function retry() {
    if (!draft) return;
    const submission = draft;
    void appendSong(submission).then((saved) => {
      if (!saved) return;
      appendSuccess(submission);
    });
  }

  function openRehearsalSheet() {
    if (!lastPerformance) return;
    setRehearsalTarget(lastPerformance);
    setRehearsalReason('');
    setRehearsalError('');
  }

  function closeRehearsalSheet() {
    setRehearsalTarget(null);
    setRehearsalReason('');
    setRehearsalError('');
  }

  function saveRehearsal() {
    if (!rehearsalTarget) return;
    const reason = rehearsalReason.trim();
    if (!reason) {
      setRehearsalError('Informe o motivo do ensaio.');
      return;
    }
    const target = rehearsalTarget;
    setSavingRehearsal(true);
    setRehearsalError('');
    void markForRehearsal(target.kind, target.number, reason, target.id)
      .then(() => {
        setRehearsalTarget(null);
        setRehearsalReason('');
        setRehearsalConfirmation(`Marcado para ensaio: ${formatRehearsalBadge(target.kind, target.number)}.`);
        focusInput();
      })
      .catch((error: unknown) => {
        setRehearsalError(error instanceof Error ? error.message : 'Não foi possível marcar para ensaio.');
      })
      .finally(() => setSavingRehearsal(false));
  }

  return <Page width="quickEntry">
    {message ? <Notice>{message}</Notice> : null}

    <View style={styles.contextRow}>
      <Pressable
        testID="service-type-trigger"
        accessibilityRole="button"
        accessibilityLabel={`Tipo de culto: ${serviceLabels[serviceType]}`}
        onPress={() => setServiceSheetOpen(true)}
        className="min-h-[40px] justify-center px-[14px] py-2 rounded-field border border-borderStrong bg-surface"
      >
        <Text className="text-accent text-[15px] font-semibold">{serviceLabels[serviceType]} ✎</Text>
      </Pressable>
      <ServiceDateField value={serviceDate} label={formatIsoDate(serviceDate)} onChange={setServiceDate} />
    </View>

    <Pressable
      testID="position-trigger"
      accessibilityRole="button"
      accessibilityLabel={`Posição litúrgica: ${positionShortLabels[position]}`}
      onPress={() => setPositionSheetOpen(true)}
      className="self-start min-h-[38px] justify-center px-[14px] py-[7px] rounded-pill bg-accentSoft border border-borderStrong"
    >
      <Text className="text-accent text-[15px] font-semibold">Posição: {positionShortLabels[position]} ▾</Text>
    </Pressable>

    <View style={styles.entryBlock}>
      <View style={styles.entryRow}>
        <Pressable
          testID="song-kind-trigger"
          accessibilityRole="button"
          accessibilityLabel={`Tipo de música: ${songKind === 'hymn' ? 'Hino' : 'Coro'}`}
          onPress={() => setKindSheetOpen(true)}
          className="w-[96px] min-h-[58px] justify-center items-center rounded-field border border-borderStrong bg-surface"
        >
          <Text className="text-accent text-[16px] font-bold">{songKind === 'hymn' ? 'Hino' : 'Coro'} ▾</Text>
        </Pressable>
        <TextInput
          ref={inputRef}
          testID="song-input"
          value={songInput}
          onChangeText={(text) => { setSongInput(text.replace(/\D/g, '')); setValidationError(''); }}
          onSubmitEditing={submit}
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={songKind === 'hymn' ? 3 : 1}
          autoFocus
          editable={!draft}
          placeholder={songKind === 'hymn' ? '000' : '0'}
          placeholderTextColorClassName="text-textTertiary"
          style={styles.songInput}
          className="flex-1 min-h-[58px] rounded-field border border-borderStrong bg-surface text-text text-[26px] font-bold text-center px-3 py-2 focus:border-focus"
        />
        <Pressable
          testID="submit-performance"
          accessibilityRole="button"
          accessibilityState={{ disabled: Boolean(draft) }}
          disabled={Boolean(draft)}
          onPress={submit}
          className={`w-[66px] min-h-[58px] justify-center items-center rounded-field bg-accent active:bg-accentPressed ${draft ? 'opacity-45' : ''}`}
        >
          <Text className="text-onAccent text-[17px] font-extrabold">OK</Text>
        </Pressable>
      </View>
      {validationError ? <Text accessibilityRole="alert" testID="song-validation-error" className="text-danger text-[14px]">{validationError}</Text> : null}
    </View>

    {draft ? <View className="w-full max-w-[460px] self-center gap-2.5 p-3 rounded-field bg-accentSoft">
      <Text className="text-text text-[14px] leading-5">
        Rascunho pendente: {draft.value} · {serviceLabels[draft.serviceType]} em {draft.serviceDate} · {positionLabels[draft.position]}
      </Text>
      <Button label="Tentar novamente" testID="retry-performance" secondary onPress={retry} />
    </View> : null}

    {lastPerformance ? <Pressable
      testID="mark-rehearsal-button"
      accessibilityRole="button"
      accessibilityLabel={`Marcar ${formatRehearsalBadge(lastPerformance.kind, lastPerformance.number)} para ensaio`}
      onPress={openRehearsalSheet}
      className="self-center min-h-[42px] justify-center px-[18px] py-[9px] rounded-pill bg-accentSoft border border-borderStrong"
    >
      <Text className="text-accent text-[15px] font-semibold">
        Marcar [{formatRehearsalBadge(lastPerformance.kind, lastPerformance.number)}] para ensaio
      </Text>
    </Pressable> : null}

    {rehearsalConfirmation ? <Text accessibilityRole="alert" testID="rehearsal-confirmation" className="text-accent text-[14px] text-center">
      {rehearsalConfirmation}
    </Text> : null}

    <BottomSheet visible={serviceSheetOpen} onClose={() => setServiceSheetOpen(false)} title="Tipo de culto" testID="service-type-sheet">
      {serviceTypes.map((value) => (
        <Pressable
          key={value}
          testID={`service-type-${value}`}
          accessibilityRole="button"
          onPress={() => selectServiceType(value)}
          className={`min-h-[48px] justify-center px-[14px] py-2.5 rounded-field border ${serviceType === value ? 'bg-accent border-accent' : 'bg-surfaceMuted border-border'}`}
        >
          <Text className={`text-[16px] font-semibold ${serviceType === value ? 'text-onAccent' : 'text-accent'}`}>{serviceLabels[value]}</Text>
        </Pressable>
      ))}
    </BottomSheet>

    <BottomSheet visible={positionSheetOpen} onClose={() => setPositionSheetOpen(false)} title="Posição litúrgica" testID="position-sheet">
      <View style={styles.positionGrid}>
        {positions.map((value) => (
          <Pressable
            key={value}
            testID={`position-${value}`}
            accessibilityRole="button"
            accessibilityLabel={positionLabels[value]}
            onPress={() => selectPosition(value)}
            className={`min-w-[56px] min-h-[48px] justify-center items-center px-3 rounded-field border ${position === value ? 'bg-accent border-accent' : 'bg-surfaceMuted border-border'}`}
          >
            <Text className={`text-[16px] font-bold ${position === value ? 'text-onAccent' : 'text-accent'}`}>{positionShortLabels[value]}</Text>
          </Pressable>
        ))}
      </View>
    </BottomSheet>

    <BottomSheet visible={kindSheetOpen} onClose={() => setKindSheetOpen(false)} title="Hino ou Coro" testID="song-kind-sheet">
      {(['hymn', 'chorus'] as const).map((value) => (
        <Pressable
          key={value}
          testID={`song-kind-${value}`}
          accessibilityRole="button"
          onPress={() => selectSongKind(value)}
          className={`min-h-[48px] justify-center px-[14px] py-2.5 rounded-field border ${songKind === value ? 'bg-accent border-accent' : 'bg-surfaceMuted border-border'}`}
        >
          <Text className={`text-[16px] font-semibold ${songKind === value ? 'text-onAccent' : 'text-accent'}`}>{value === 'hymn' ? 'Hino' : 'Coro'}</Text>
        </Pressable>
      ))}
    </BottomSheet>

    <BottomSheet
      visible={Boolean(rehearsalTarget)}
      onClose={closeRehearsalSheet}
      title={rehearsalTarget ? `Marcar [${formatRehearsalBadge(rehearsalTarget.kind, rehearsalTarget.number)}] para ensaio` : 'Marcar para ensaio'}
      testID="rehearsal-sheet"
    >
      <Field
        label="Motivo"
        testID="rehearsal-reason-input"
        value={rehearsalReason}
        onChangeText={(text) => { setRehearsalReason(text); setRehearsalError(''); }}
        placeholder="Ex.: andamento lento na 2ª estrofe"
        multiline
      />
      {rehearsalError ? <Text accessibilityRole="alert" testID="rehearsal-error" className="text-danger text-[14px]">{rehearsalError}</Text> : null}
      <Button
        label={savingRehearsal ? 'Salvando…' : 'Salvar'}
        testID="rehearsal-save-button"
        onPress={saveRehearsal}
      />
    </BottomSheet>
  </Page>;
}

const styles = StyleSheet.create({
  contextRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  entryBlock: { width: '100%', maxWidth: 460, alignSelf: 'center', gap: 8, marginTop: 12 },
  entryRow: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  songInput: { minWidth: 0 },
  positionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
});
