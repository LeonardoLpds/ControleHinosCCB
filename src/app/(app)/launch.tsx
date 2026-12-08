import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { Text, TextInput } from '@/components/ui/typography';
import type { TextInputInstance } from 'react-native';
import { Redirect, useIsFocused, useNavigation } from 'expo-router';
import type { Href } from 'expo-router';
import type { DrawerNavigationProp } from 'expo-router/drawer';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '@/context/session-context';
import {
  formatSongCode,
  getNextPosition,
  positionLabels,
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
  getServicePerformances,
  markForRehearsal,
} from '@/lib/rehearsal';
import type { RehearsalPerformance } from '@/lib/rehearsal';
import { BottomSheet } from '@/components/bottom-sheet';
import { DateField } from '@/components/date-field';
import { Keypad } from '@/components/launch/keypad';
import { NumberDisplay } from '@/components/launch/number-display';
import { SelectMenu } from '@/components/launch/select-menu';
import { appendDigit, removeDigit } from '@/components/launch/number';
import { Button, TextField } from '@/components/kit';

type DrawerParamList = Record<string, object | undefined>;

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
  const [openMenu, setOpenMenu] = useState<'service' | 'position' | null>(null);
  const [thisServiceSheetOpen, setThisServiceSheetOpen] = useState(false);
  const [rehearsalTarget, setRehearsalTarget] = useState<RehearsalPerformance | null>(null);
  const [rehearsalReason, setRehearsalReason] = useState('');
  const [rehearsalError, setRehearsalError] = useState('');
  const [rehearsalConfirmation, setRehearsalConfirmation] = useState('');
  const [savingRehearsal, setSavingRehearsal] = useState(false);
  const [focusRequest, setFocusRequest] = useState(0);
  const inputRef = useRef<TextInputInstance>(null);

  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const navigation = useNavigation<DrawerNavigationProp<DrawerParamList>>();

  // The launch screen draws its own header; every other drawer screen keeps
  // the shared one.
  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  // Focus after the render that applies the submit result: focusing during the
  // event handler loses the race against the re-render on slower devices.
  useEffect(() => {
    if (!focusRequest) return;
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [focusRequest]);

  useEffect(() => {
    if (!rehearsalConfirmation) return;
    const timer = setTimeout(() => setRehearsalConfirmation(''), 4000);
    return () => clearTimeout(timer);
  }, [rehearsalConfirmation]);

  // The dropdown closes on Escape on the web, like the reference design.
  useEffect(() => {
    if (Platform.OS !== 'web' || !openMenu) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [openMenu]);

  const servicePerformances = getServicePerformances(services, performances, { serviceDate, serviceType });
  const lastPerformance = servicePerformances.length > 0
    ? servicePerformances[servicePerformances.length - 1]
    : null;
  const lastCode = lastPerformance ? formatRehearsalBadge(lastPerformance.kind, lastPerformance.number) : null;

  if (!canWrite(role)) return <Redirect href={'/(app)/history' as Href} />;

  function focusInput() {
    setFocusRequest((request) => request + 1);
  }

  function selectServiceType(value: string) {
    setServiceType(value as ServiceType);
    setOpenMenu(null);
  }

  function selectPosition(value: string) {
    setPosition(value as Position);
    setOpenMenu(null);
  }

  function selectSongKind(value: SongKind) {
    setSongKind(value);
    setSongInput('');
    setValidationError('');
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

  function handleKey(key: string) {
    if (key === 'ok') {
      submit();
      return;
    }
    if (key === 'del') {
      setSongInput((current) => removeDigit(current));
      setValidationError('');
      return;
    }
    setSongInput((current) => appendDigit(current, key, songKind === 'hymn' ? 3 : 1));
    setValidationError('');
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

  return (
    <View className="flex-1 bg-paper" style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View className="mx-auto w-full max-w-[520px] flex-1 px-5">
        {/* Cabeçalho: menu, marca e data. */}
        <View className="h-11 flex-row items-center gap-2.5">
          <Pressable
            nativeID={focused ? 'drawer-trigger' : undefined}
            testID={focused ? 'open-drawer' : undefined}
            accessibilityRole="button"
            accessibilityLabel="Abrir menu"
            onPress={() => navigation.openDrawer()}
            className="h-11 w-11 items-center justify-center active:opacity-60"
          >
            <View className="gap-1">
              <View className="h-[1.5px] w-[18px] bg-ink" />
              <View className="h-[1.5px] w-[18px] bg-ink" />
              <View className="h-[1.5px] w-[18px] bg-ink" />
            </View>
          </Pressable>
          <Text
            className="text-[12px] text-ink"
            style={{ fontFamily: 'SpaceGrotesk', fontWeight: '500', letterSpacing: 2 }}
          >
            HINOS CCB
          </Text>
          <View className="ml-auto">
            <DateField
              variant="plain"
              value={serviceDate}
              label="Data do culto"
              onChange={setServiceDate}
              testID="service-date"
            />
          </View>
        </View>

        {/* Selects de culto e posição. */}
        <View className="z-10 h-[62px] flex-row items-center">
          <View className="max-w-[220px] flex-1">
            <SelectMenu
              label="CULTO"
              value={serviceType}
              options={serviceTypes.map((value) => ({
                value,
                label: serviceLabels[value],
                testID: `service-type-${value}`,
              }))}
              open={openMenu === 'service'}
              onToggle={() => setOpenMenu((current) => (current === 'service' ? null : 'service'))}
              onSelect={selectServiceType}
              triggerTestID="service-type-trigger"
              panelTestID="service-type-sheet"
              panelMinWidth={250}
            />
          </View>
          <View className="ml-auto">
            <SelectMenu
              label="POSIÇÃO"
              value={position}
              options={positions.map((value) => ({
                value,
                label: positionLabels[value],
                testID: `position-${value}`,
              }))}
              open={openMenu === 'position'}
              onToggle={() => setOpenMenu((current) => (current === 'position' ? null : 'position'))}
              onSelect={selectPosition}
              align="end"
              triggerTestID="position-trigger"
              panelTestID="position-sheet"
              panelMinWidth={190}
            />
          </View>
        </View>

        {/* Entrada do número: abas, display, campo real invisível e mensagens. */}
        <ScrollView
          className="flex-1"
          contentContainerClassName="flex-grow items-center justify-center gap-3"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View className="h-4 flex-row items-center gap-3">
            <Pressable
              testID="song-kind-hymn"
              accessibilityRole="button"
              accessibilityState={{ selected: songKind === 'hymn' }}
              onPress={() => selectSongKind('hymn')}
              className="min-h-11 justify-center"
            >
              <Text
                className={`text-[12px] ${songKind === 'hymn' ? 'text-ink' : 'text-inkMuted'}`}
                style={{ fontFamily: 'SpaceGrotesk', fontWeight: '500', letterSpacing: 2 }}
              >
                HINO
              </Text>
            </Pressable>
            <Text className="text-[10px] text-inkMuted">/</Text>
            <Pressable
              testID="song-kind-chorus"
              accessibilityRole="button"
              accessibilityState={{ selected: songKind === 'chorus' }}
              onPress={() => selectSongKind('chorus')}
              className="min-h-11 justify-center"
            >
              <Text
                className={`text-[12px] ${songKind === 'chorus' ? 'text-ink' : 'text-inkMuted'}`}
                style={{ fontFamily: 'SpaceGrotesk', fontWeight: '500', letterSpacing: 2 }}
              >
                CORO
              </Text>
            </Pressable>
          </View>

          <View className="relative w-full items-center">
            <NumberDisplay value={songInput} />
            {/* Campo acessível e alvo do e2e: o teclado do aparelho nunca abre. */}
            <TextInput
              ref={inputRef}
              testID="song-input"
              value={songInput}
              onChangeText={(text) => {
                setSongInput(text.replace(/\D/g, ''));
                setValidationError('');
              }}
              onSubmitEditing={submit}
              keyboardType="number-pad"
              inputMode="numeric"
              maxLength={songKind === 'hymn' ? 3 : 1}
              autoFocus
              showSoftInputOnFocus={false}
              editable={!draft}
              accessibilityLabel={songKind === 'hymn' ? 'Número do hino' : 'Número do coro'}
              className="absolute h-px w-px opacity-0"
            />
          </View>

          {validationError ? (
            <Text accessibilityRole="alert" testID="song-validation-error" className="text-[14px] font-medium text-ink">
              {validationError}
            </Text>
          ) : null}

          {message ? (
            <Text className="text-center text-[11px] text-inkMuted" style={{ fontFamily: 'Archivo' }}>
              {message}
            </Text>
          ) : null}

          {rehearsalConfirmation ? (
            <Text accessibilityRole="alert" testID="rehearsal-confirmation" className="text-center text-[11px] text-ink">
              {rehearsalConfirmation}
            </Text>
          ) : null}

          {draft ? (
            <View className="w-full items-center gap-1">
              <Text className="text-center text-[11px] text-inkMuted">
                Rascunho pendente: {draft.value} · {serviceLabels[draft.serviceType]} em {formatDateBR(draft.serviceDate)} · {positionLabels[draft.position]}
              </Text>
              <Pressable
                testID="retry-performance"
                accessibilityRole="button"
                onPress={retry}
                className="min-h-11 justify-center px-2 active:opacity-60"
              >
                <Text className="text-[11px] text-ink underline">Tentar novamente</Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>

        <Keypad onKey={handleKey} disabled={Boolean(draft)} />

        {/* Rodapé: último lançado do culto e atalho de ensaio. */}
        <View className="h-11 flex-row items-center justify-between">
          <Pressable
            testID="neste-culto-button"
            accessibilityRole="button"
            accessibilityLabel="Ver hinos lançados neste culto"
            onPress={() => setThisServiceSheetOpen(true)}
            className="min-h-11 flex-row items-center gap-1.5 active:opacity-60"
          >
            <Text
              className="text-[9px] text-inkMuted"
              style={{ fontFamily: 'Archivo', fontWeight: '500', letterSpacing: 1.5 }}
            >
              NESTE CULTO
            </Text>
            {lastCode ? (
              <Text
                className="text-[9px] text-inkMuted"
                style={{ fontFamily: 'Archivo', fontWeight: '500', letterSpacing: 1.5 }}
              >
                · {lastCode}
              </Text>
            ) : null}
            <Text className="text-[9px] text-inkMuted">›</Text>
          </Pressable>
          {lastPerformance ? (
            <Pressable
              testID="mark-rehearsal-button"
              accessibilityRole="button"
              accessibilityLabel={`Marcar ${formatRehearsalBadge(lastPerformance.kind, lastPerformance.number)} para ensaio`}
              onPress={openRehearsalSheet}
              className="min-h-11 justify-center active:opacity-60"
            >
              <Text
                className="text-[9px] text-ink"
                style={{ fontFamily: 'Archivo', fontWeight: '500', letterSpacing: 1.5 }}
              >
                MARCAR PARA ENSAIAR ›
              </Text>
            </Pressable>
          ) : null}
        </View>

        {/* Fecha o dropdown ao tocar fora; fica abaixo dos selects. */}
        {openMenu ? (
          <Pressable
            className="absolute inset-0 z-[5]"
            onPress={() => setOpenMenu(null)}
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
        ) : null}
      </View>

      <BottomSheet
        visible={thisServiceSheetOpen}
        onClose={() => setThisServiceSheetOpen(false)}
        title="Neste culto"
        testID="neste-culto-sheet"
      >
        {servicePerformances.length === 0 ? (
          <Text className="text-textSecondary text-[14px]">Nenhum hino lançado neste culto.</Text>
        ) : (
          servicePerformances.map((performance) => (
            <View key={performance.id} className="flex-row items-center justify-between gap-3">
              <Text className="text-text text-[14px]">{positionLabels[performance.position]}</Text>
              <Text className="text-text text-[14px] font-semibold">
                {formatRehearsalBadge(performance.kind, performance.number)}
              </Text>
            </View>
          ))
        )}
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
    </View>
  );
}
