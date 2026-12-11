import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { useIdentity, useSessionActions, useSessionData } from '@/context/session-context';
import type { PerformanceRow } from '@/domain/service';
import type { Position, ServiceType, SongKind } from '@/domain/song';
import { validateSongRange } from '@/domain/song';
import { formatPerformanceCode, groupHistory } from '@/lib/history';
import { capabilities } from '@/domain/permissions';
import { markForRehearsal } from '@/data/rehearsal';
import { removePerformance, removeService } from '@/data/services';
import { formatHistoryCounts } from './labels';

export type HistoryTarget = Pick<PerformanceRow, 'id' | 'kind' | 'number' | 'position'>;

/**
 * Owns everything the history screen does: the date/type filters, the
 * edit/rehearsal/removal sheets and the commands behind them. The screen
 * component only renders what this returns.
 */
export function useHistory() {
  const { role } = useIdentity();
  const { services, performances } = useSessionData();
  const { message, busy, run, load, saveCorrection } = useSessionActions();
  const [dateFilter, setDateFilter] = useState('');
  const [serviceType, setServiceType] = useState<ServiceType | 'all'>('all');

  const [editing, setEditing] = useState<HistoryTarget | null>(null);
  const [editKind, setEditKind] = useState<SongKind>('hymn');
  const [editNumber, setEditNumber] = useState('');
  const [editPosition, setEditPosition] = useState<Position>('silence');
  const [editPositionOpen, setEditPositionOpen] = useState(false);
  const [editError, setEditError] = useState('');

  const [rehearsalTarget, setRehearsalTarget] = useState<HistoryTarget | null>(null);
  const [rehearsalReason, setRehearsalReason] = useState('');
  const [rehearsalError, setRehearsalError] = useState('');

  const [serviceToRemove, setServiceToRemove] = useState<string | null>(null);

  const canEdit = capabilities.canWrite(role);
  const canRemove = capabilities.canRemovePerformance(role);
  const canMark = capabilities.canMarkForRehearsal(role);
  const canRemoveService = capabilities.canRemoveService(role);

  const groups = groupHistory(services, performances, { date: dateFilter, serviceType });
  const hasServices = services.length > 0;
  const executionCount = groups.reduce((total, group) => total + group.performances.length, 0);
  const { executionLabel, serviceCountLabel } = formatHistoryCounts(groups.length, executionCount);

  // Closes the position dropdown on Escape before the sheet's own handler
  // (window capture runs first and marks the event as handled).
  useEffect(() => {
    if (Platform.OS !== 'web' || !editPositionOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setEditPositionOpen(false);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [editPositionOpen]);

  function changeDateFilter(value: string) {
    setDateFilter(value);
  }

  function clearDateFilter() {
    setDateFilter('');
  }

  function selectServiceType(value: ServiceType | 'all') {
    setServiceType(value);
  }

  function clearFilters() {
    setDateFilter('');
    setServiceType('all');
  }

  function requestServiceRemoval(serviceId: string) {
    setServiceToRemove(serviceId);
  }

  function closeServiceRemoval() {
    setServiceToRemove(null);
  }

  function removeSelectedService() {
    if (!serviceToRemove) return;
    const serviceId = serviceToRemove;
    setServiceToRemove(null);
    void run(async () => {
      const result = await removeService(serviceId);
      if (!result.ok) throw result.error;
    }, 'Culto removido.');
  }

  function removeExecution(item: HistoryTarget) {
    void run(async () => {
      const result = await removePerformance(item.id);
      if (!result.ok) throw result.error;
    }, 'Execução removida.');
  }

  function openEdit(item: HistoryTarget) {
    setEditing(item);
    setEditKind(item.kind);
    setEditNumber(String(item.number));
    setEditPosition(item.position);
    setEditPositionOpen(false);
    setEditError('');
  }

  function closeEdit() {
    setEditing(null);
    setEditPositionOpen(false);
    setEditError('');
  }

  function changeEditNumber(text: string) {
    setEditNumber(text.replace(/\D/g, ''));
    setEditError('');
  }

  function selectEditKind(kind: SongKind) {
    setEditKind(kind);
    setEditError('');
    if (editNumber.trim() && !validateSongRange(kind, Number(editNumber))) setEditNumber('');
  }

  function toggleEditPosition() {
    setEditPositionOpen((current) => !current);
  }

  function selectEditPosition(value: string) {
    setEditPosition(value as Position);
    setEditPositionOpen(false);
  }

  function saveEdit() {
    if (!editing) return;
    const number = Number(editNumber);
    if (!editNumber.trim() || !validateSongRange(editKind, number)) {
      setEditError(editKind === 'hymn' ? 'Use um Hino de 1 a 480.' : 'Use um Coro de 1 a 6.');
      return;
    }
    const value = editKind === 'chorus' ? `C${number}` : String(number);
    void saveCorrection(editing.id, value, editPosition).then((saved) => {
      if (saved) closeEdit();
    });
  }

  function openRehearsal(item: HistoryTarget) {
    setRehearsalTarget(item);
    setRehearsalReason('');
    setRehearsalError('');
  }

  function closeRehearsal() {
    setRehearsalTarget(null);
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
    void run(async () => {
      const result = await markForRehearsal(target.kind, target.number, reason, target.id);
      if (!result.ok) throw new Error(result.error.message);
      return result.value;
    }, `${formatPerformanceCode(target)} marcado para ensaio.`).then((saved) => {
      if (saved) closeRehearsal();
    });
  }

  function openLaunch() {
    router.push('/(app)/launch' as Href);
  }

  return {
    message,
    busy,
    load,
    openLaunch,
    dateFilter,
    changeDateFilter,
    clearDateFilter,
    serviceType,
    selectServiceType,
    clearFilters,
    groups,
    hasServices,
    executionLabel,
    serviceCountLabel,
    canEdit,
    canRemove,
    canMark,
    canRemoveService,
    editing,
    editKind,
    editNumber,
    editPosition,
    editPositionOpen,
    editError,
    openEdit,
    closeEdit,
    changeEditNumber,
    selectEditKind,
    toggleEditPosition,
    selectEditPosition,
    saveEdit,
    rehearsalTarget,
    rehearsalReason,
    rehearsalError,
    openRehearsal,
    closeRehearsal,
    changeRehearsalReason,
    saveRehearsal,
    serviceToRemove,
    requestServiceRemoval,
    closeServiceRemoval,
    removeSelectedService,
    removeExecution,
  };
}
