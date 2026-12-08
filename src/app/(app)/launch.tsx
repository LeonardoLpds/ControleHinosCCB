import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text, TextInput } from '@/components/ui/typography';
import type { TextInputInstance } from 'react-native';
import { Redirect } from 'expo-router';
import type { Href } from 'expo-router';
import { useSession } from '@/context/session-context';
import type { RehearsalPerformance } from '@/lib/rehearsal';
import {
  formatSongCode,
  getNextPosition,
  positionLabels,
  positionShortLabels,
  positions,
  serviceLabels,
  serviceTypes,
  validateSongRange,
} from '@/lib/domain';
import { formatDateBR, todayIso } from '@/lib/date';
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
import { DateField } from '@/components/date-field';
import { Button, Chip, Notice, Page, TextField } from '@/components/kit';

const newKey = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
  const random = Math.floor(Math.random() * 16);
  return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
});

export default function LaunchScreen() {
  const { role, message, appendSong, services, performances } = useSession();
  const [serviceDate, setServiceDate] = useState(todayIso);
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

    <View className="flex-row flex-wrap items-center gap-2.5">
      <Pressable
        testID="service-type-trigger"
        accessibilityRole="button"
        accessibilityLabel={`Tipo de culto: ${serviceLabels[serviceType]}`}
        onPress={() => setServiceSheetOpen(true)}
        className="min-h-11 justify-center py-1 active:opacity-60"
      >
        <Text className="text-accent text-[15px] font-semibold">{serviceLabels[serviceType]} ⌄</Text>
      </Pressable>
      <DateField value={serviceDate} label="Data do culto" onChange={setServiceDate} testID="service-date" />
      <Pressable
        testID="position-trigger"
        accessibilityRole="button"
        accessibilityLabel={`Posição litúrgica: ${positionShortLabels[position]}`}
        onPress={() => setPositionSheetOpen(true)}
        className="min-h-11 justify-center py-1 active:opacity-60"
      >
        <Text className="text-accent text-[15px] font-semibold">Posição {positionShortLabels[position]} ⌄</Text>
      </Pressable>
    </View>

    <View className="w-full max-w-[460px] self-center gap-2 mt-3">
      <View className="h-16 flex-row items-stretch overflow-hidden rounded-field border border-borderStrong bg-surface">
        <Pressable
          testID="song-kind-trigger"
          accessibilityRole="button"
          accessibilityLabel={`Tipo de música: ${songKind === 'hymn' ? 'Hino' : 'Coro'}`}
          onPress={() => setKindSheetOpen(true)}
          className="justify-center px-4 active:bg-accentSoft"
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
          className="flex-1 min-w-0 bg-transparent text-text text-[26px] font-bold text-center px-2 py-2"
        />
        <Pressable
          testID="submit-performance"
          accessibilityRole="button"
          accessibilityState={{ disabled: Boolean(draft) }}
          disabled={Boolean(draft)}
          onPress={submit}
          className={`justify-center items-center px-4 active:bg-accentSoft ${draft ? 'opacity-45' : ''}`}
        >
          <Text className="text-accent text-[17px] font-extrabold">OK</Text>
        </Pressable>
      </View>
      {validationError ? <Text accessibilityRole="alert" testID="song-validation-error" className="text-danger text-[14px] leading-5">{validationError}</Text> : null}
      {lastPerformance ? <Pressable
        testID="mark-rehearsal-button"
        accessibilityRole="button"
        accessibilityLabel={`Marcar ${formatRehearsalBadge(lastPerformance.kind, lastPerformance.number)} para ensaio`}
        onPress={openRehearsalSheet}
        className="self-end min-h-11 justify-center px-1 active:opacity-60"
      >
        <Text className="text-textSecondary text-[15px]">
          Ensaio · <Text className="text-text font-semibold">{formatRehearsalBadge(lastPerformance.kind, lastPerformance.number)}</Text>
        </Text>
      </Pressable> : null}
    </View>

    {draft ? <View className="w-full max-w-[460px] self-center gap-2.5 p-3 rounded-field bg-accentSoft">
      <Text className="text-text text-[14px] leading-5">
        Rascunho pendente: {draft.value} · {serviceLabels[draft.serviceType]} em {formatDateBR(draft.serviceDate)} · {positionLabels[draft.position]}
      </Text>
      <Button label="Tentar novamente" testID="retry-performance" variant="secondary" onPress={retry} />
    </View> : null}

    {rehearsalConfirmation ? <Text accessibilityRole="alert" testID="rehearsal-confirmation" className="text-accent text-[14px] text-center">
      {rehearsalConfirmation}
    </Text> : null}

    <BottomSheet visible={serviceSheetOpen} onClose={() => setServiceSheetOpen(false)} title="Tipo de culto" testID="service-type-sheet">
      <View className="flex-row flex-wrap gap-2">
        {serviceTypes.map((value) => (
          <Chip
            key={value}
            label={serviceLabels[value]}
            testID={`service-type-${value}`}
            selected={serviceType === value}
            onPress={() => selectServiceType(value)}
          />
        ))}
      </View>
    </BottomSheet>

    <BottomSheet visible={positionSheetOpen} onClose={() => setPositionSheetOpen(false)} title="Posição litúrgica" testID="position-sheet">
      <View className="flex-row flex-wrap justify-center gap-2">
        {positions.map((value) => (
          <Chip
            key={value}
            label={positionShortLabels[value]}
            accessibilityLabel={positionLabels[value]}
            testID={`position-${value}`}
            selected={position === value}
            onPress={() => selectPosition(value)}
          />
        ))}
      </View>
    </BottomSheet>

    <BottomSheet visible={kindSheetOpen} onClose={() => setKindSheetOpen(false)} title="Hino ou Coro" testID="song-kind-sheet">
      <View className="flex-row flex-wrap gap-2">
        {([['hymn', 'Hino'], ['chorus', 'Coro']] as const).map(([value, label]) => (
          <Chip
            key={value}
            label={label}
            testID={`song-kind-${value}`}
            selected={songKind === value}
            onPress={() => selectSongKind(value)}
          />
        ))}
      </View>
    </BottomSheet>

    <BottomSheet
      visible={Boolean(rehearsalTarget)}
      onClose={closeRehearsalSheet}
      title={rehearsalTarget ? `Ensaio · ${formatRehearsalBadge(rehearsalTarget.kind, rehearsalTarget.number)}` : 'Marcar para ensaio'}
      testID="rehearsal-sheet"
    >
      <TextField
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
