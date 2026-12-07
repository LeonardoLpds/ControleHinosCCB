import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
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

  return <Page>
    {message ? <Notice>{message}</Notice> : null}

    <View style={styles.contextRow}>
      <Pressable
        testID="service-type-trigger"
        accessibilityRole="button"
        accessibilityLabel={`Tipo de culto: ${serviceLabels[serviceType]}`}
        onPress={() => setServiceSheetOpen(true)}
        style={styles.contextButton}
      >
        <Text style={styles.contextText}>{serviceLabels[serviceType]} ✎</Text>
      </Pressable>
      <ServiceDateField value={serviceDate} label={formatIsoDate(serviceDate)} onChange={setServiceDate} />
    </View>

    <Pressable
      testID="position-trigger"
      accessibilityRole="button"
      accessibilityLabel={`Posição litúrgica: ${positionShortLabels[position]}`}
      onPress={() => setPositionSheetOpen(true)}
      style={styles.positionPill}
    >
      <Text style={styles.positionText}>Posição: {positionShortLabels[position]} ▾</Text>
    </Pressable>

    <View style={styles.entryBlock}>
      <View style={styles.entryRow}>
        <Pressable
          testID="song-kind-trigger"
          accessibilityRole="button"
          accessibilityLabel={`Tipo de música: ${songKind === 'hymn' ? 'Hino' : 'Coro'}`}
          onPress={() => setKindSheetOpen(true)}
          style={styles.kindTrigger}
        >
          <Text style={styles.kindText}>{songKind === 'hymn' ? 'Hino' : 'Coro'} ▾</Text>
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
          placeholderTextColor="#9aa79e"
          style={styles.songInput}
        />
        <Pressable
          testID="submit-performance"
          accessibilityRole="button"
          accessibilityState={{ disabled: Boolean(draft) }}
          disabled={Boolean(draft)}
          onPress={submit}
          style={[styles.okButton, draft && styles.okButtonDisabled]}
        >
          <Text style={styles.okText}>OK</Text>
        </Pressable>
      </View>
      {validationError ? <Text accessibilityRole="alert" testID="song-validation-error" style={styles.error}>{validationError}</Text> : null}
    </View>

    {draft ? <View style={styles.draftBox}>
      <Text style={styles.draftText}>
        Rascunho pendente: {draft.value} · {serviceLabels[draft.serviceType]} em {draft.serviceDate} · {positionLabels[draft.position]}
      </Text>
      <Button label="Tentar novamente" testID="retry-performance" secondary onPress={retry} />
    </View> : null}

    {lastPerformance ? <Pressable
      testID="mark-rehearsal-button"
      accessibilityRole="button"
      accessibilityLabel={`Marcar ${formatRehearsalBadge(lastPerformance.kind, lastPerformance.number)} para ensaio`}
      onPress={openRehearsalSheet}
      style={styles.rehearsalButton}
    >
      <Text style={styles.rehearsalButtonText}>
        Marcar [{formatRehearsalBadge(lastPerformance.kind, lastPerformance.number)}] para ensaio
      </Text>
    </Pressable> : null}

    {rehearsalConfirmation ? <Text accessibilityRole="alert" testID="rehearsal-confirmation" style={styles.rehearsalConfirmation}>
      {rehearsalConfirmation}
    </Text> : null}

    <BottomSheet visible={serviceSheetOpen} onClose={() => setServiceSheetOpen(false)} title="Tipo de culto" testID="service-type-sheet">
      {serviceTypes.map((value) => (
        <Pressable
          key={value}
          testID={`service-type-${value}`}
          accessibilityRole="button"
          onPress={() => selectServiceType(value)}
          style={[styles.sheetOption, serviceType === value && styles.sheetOptionSelected]}
        >
          <Text style={[styles.sheetOptionText, serviceType === value && styles.sheetOptionTextSelected]}>{serviceLabels[value]}</Text>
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
            style={[styles.positionOption, position === value && styles.positionOptionSelected]}
          >
            <Text style={[styles.positionOptionText, position === value && styles.positionOptionTextSelected]}>{positionShortLabels[value]}</Text>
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
          style={[styles.sheetOption, songKind === value && styles.sheetOptionSelected]}
        >
          <Text style={[styles.sheetOptionText, songKind === value && styles.sheetOptionTextSelected]}>{value === 'hymn' ? 'Hino' : 'Coro'}</Text>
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
      {rehearsalError ? <Text accessibilityRole="alert" testID="rehearsal-error" style={styles.error}>{rehearsalError}</Text> : null}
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
  contextButton: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#d2dfd4',
    backgroundColor: '#fff',
  },
  contextText: { color: '#235a45', fontSize: 15, fontWeight: '600' },
  positionPill: {
    alignSelf: 'flex-start',
    minHeight: 38,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 19,
    backgroundColor: '#edf3ee',
    borderWidth: 1,
    borderColor: '#d2dfd4',
  },
  positionText: { color: '#235a45', fontSize: 15, fontWeight: '600' },
  entryBlock: { width: '100%', maxWidth: 460, alignSelf: 'center', gap: 8, marginTop: 12 },
  entryRow: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  kindTrigger: {
    width: 96,
    minHeight: 58,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#d2dfd4',
    backgroundColor: '#fff',
  },
  kindText: { color: '#235a45', fontSize: 16, fontWeight: '700' },
  songInput: {
    flex: 1,
    minHeight: 58,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#d2dfd4',
    backgroundColor: '#fff',
    color: '#183d30',
    fontSize: 26,
    fontWeight: '700',
    textAlign: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  okButton: {
    width: 66,
    minHeight: 58,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
    backgroundColor: '#235a45',
  },
  okButtonDisabled: { opacity: 0.45 },
  okText: { color: '#fff', fontSize: 17, fontWeight: '800' },
  error: { color: '#8a2f2f', fontSize: 14 },
  draftBox: { width: '100%', maxWidth: 460, alignSelf: 'center', gap: 10, padding: 12, borderRadius: 12, backgroundColor: '#e1eee5' },
  draftText: { color: '#183d30', fontSize: 14, lineHeight: 20 },
  rehearsalButton: {
    alignSelf: 'center',
    minHeight: 42,
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 21,
    backgroundColor: '#edf3ee',
    borderWidth: 1,
    borderColor: '#c7d8cb',
  },
  rehearsalButtonText: { color: '#235a45', fontSize: 15, fontWeight: '600' },
  rehearsalConfirmation: { color: '#235a45', fontSize: 14, textAlign: 'center' },
  sheetOption: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#f6f9f5',
    borderWidth: 1,
    borderColor: '#e0e5de',
  },
  sheetOptionSelected: { backgroundColor: '#235a45', borderColor: '#235a45' },
  sheetOptionText: { color: '#235a45', fontSize: 16, fontWeight: '600' },
  sheetOptionTextSelected: { color: '#fff' },
  positionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  positionOption: {
    minWidth: 56,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#f6f9f5',
    borderWidth: 1,
    borderColor: '#e0e5de',
  },
  positionOptionSelected: { backgroundColor: '#235a45', borderColor: '#235a45' },
  positionOptionText: { color: '#235a45', fontSize: 16, fontWeight: '700' },
  positionOptionTextSelected: { color: '#fff' },
});
