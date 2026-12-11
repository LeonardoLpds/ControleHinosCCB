import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import type { TextInputInstance } from 'react-native';
import { useIsFocused, useNavigation } from 'expo-router';
import type { DrawerNavigationProp } from 'expo-router/drawer';
import { useSessionActions, useSessionData } from '@/context/session-context';
import { formatSongCode, getNextPosition, validateSongRange } from '@/domain/song';
import type { Position, ServiceType, SongKind } from '@/domain/song';
import { todayIso } from '@/domain/date';
import { createPerformanceSubmission } from '@/lib/performance-submission';
import type { PerformanceSubmission } from '@/lib/performance-submission';
import { formatRehearsalBadge, getServicePerformances } from '@/lib/rehearsal';
import type { RehearsalPerformance } from '@/lib/rehearsal';
import { markForRehearsal } from '@/data/rehearsal';
import { appendDigit, removeDigit } from '@/components/launch/number';
import { createSubmissionKey } from './submission-key';

type DrawerParamList = Record<string, object | undefined>;
export type OpenMenu = 'service' | 'position';

/**
 * Owns everything the launch screen does: the draft fields, the pending
 * submission and its retry, focus requests, the dropdowns and the rehearsal
 * mark. The screen component only renders what this returns.
 */
export function useLaunch() {
  const { services, performances } = useSessionData();
  const { appendSong } = useSessionActions();
  const [serviceDate, setServiceDate] = useState(todayIso);
  const [serviceType, setServiceType] = useState<ServiceType>('official');
  const [position, setPosition] = useState<Position>('silence');
  const [songKind, setSongKind] = useState<SongKind>('hymn');
  const [songInput, setSongInput] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const [draft, setDraft] = useState<PerformanceSubmission | null>(null);
  const [openMenu, setOpenMenu] = useState<OpenMenu | null>(null);
  const [thisServiceSheetOpen, setThisServiceSheetOpen] = useState(false);
  const [rehearsalTarget, setRehearsalTarget] = useState<RehearsalPerformance | null>(null);
  const [rehearsalReason, setRehearsalReason] = useState('');
  const [rehearsalError, setRehearsalError] = useState('');
  const [savingRehearsal, setSavingRehearsal] = useState(false);
  const [focusRequest, setFocusRequest] = useState(0);
  const inputRef = useRef<TextInputInstance>(null);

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
  const hasNumber = songInput.trim().length > 0;
  const invalidNumber = hasNumber && !validateSongRange(songKind, Number(songInput));
  const canSubmit = hasNumber && !invalidNumber;

  function focusInput() {
    setFocusRequest((request) => request + 1);
  }

  function openDrawer() {
    navigation.openDrawer();
  }

  function changeServiceDate(value: string) {
    setServiceDate(value);
  }

  function toggleMenu(menu: OpenMenu) {
    setOpenMenu((current) => (current === menu ? null : menu));
  }

  function closeMenu() {
    setOpenMenu(null);
  }

  function openThisServiceSheet() {
    setThisServiceSheetOpen(true);
  }

  function closeThisServiceSheet() {
    setThisServiceSheetOpen(false);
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
    focusInput();
  }

  function appendSuccess(submission: PerformanceSubmission) {
    setDraft(null);
    setSongInput('');
    setPosition(getNextPosition(submission.position));
    focusInput();
  }

  /** Keeps the display and OK in sync with a new typed value. */
  function updateSongInput(next: string) {
    setSongInput(next);
    if (next.trim() && !validateSongRange(songKind, Number(next))) {
      setShakeKey((current) => current + 1);
    }
  }

  /** The real field only accepts digits; a no-op keeps the shake from firing. */
  function changeSongText(text: string) {
    const next = text.replace(/\D/g, '');
    if (next === songInput) return;
    updateSongInput(next);
  }

  function submit() {
    const number = Number(songInput);
    if (!songInput.trim() || !validateSongRange(songKind, number)) {
      focusInput();
      return;
    }
    const submission = createPerformanceSubmission(
      formatSongCode(songKind, number),
      createSubmissionKey(),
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
      return;
    }
    const next = appendDigit(songInput, key, songKind === 'hymn' ? 3 : 1);
    if (next === songInput) return;
    updateSongInput(next);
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

  function changeRehearsalReason(text: string) {
    setRehearsalReason(text);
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
      .then((result) => {
        if (!result.ok) {
          setRehearsalError(result.error.message);
          return;
        }
        setRehearsalTarget(null);
        setRehearsalReason('');
        focusInput();
      })
      .finally(() => setSavingRehearsal(false));
  }

  return {
    focused,
    openDrawer,
    inputRef,
    serviceDate,
    changeServiceDate,
    serviceType,
    position,
    songKind,
    songInput,
    shakeKey,
    draft,
    openMenu,
    thisServiceSheetOpen,
    rehearsalTarget,
    rehearsalReason,
    rehearsalError,
    savingRehearsal,
    servicePerformances,
    lastPerformance,
    lastCode,
    invalidNumber,
    canSubmit,
    toggleMenu,
    closeMenu,
    openThisServiceSheet,
    closeThisServiceSheet,
    selectServiceType,
    selectPosition,
    selectSongKind,
    changeSongText,
    submit,
    retry,
    handleKey,
    openRehearsalSheet,
    closeRehearsalSheet,
    changeRehearsalReason,
    saveRehearsal,
  };
}
