import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useIdentity } from '@/context/session-context';
import { validateSongRange } from '@/domain/song';
import type { SongKind } from '@/domain/song';
import { formatRehearsalBadge, splitRehearsalItems } from '@/lib/rehearsal';
import type { RehearsalItem } from '@/lib/rehearsal';
import {
  listRehearsalItems,
  reopenRehearsalItem,
  resolveRehearsalItem,
} from '@/data/rehearsal';
import type { Result } from '@/data/client';
import { subscribeToCongregation } from '@/data/realtime';
import { capabilities } from '@/domain/permissions';
import { useMarkForRehearsal } from './mark-for-rehearsal';

/**
 * Owns everything the rehearsal screen does: the pending/done lists, the
 * manual add sheet and the commands behind them. The screen component only
 * renders what this returns.
 */
export function useRehearsal() {
  const { membership, role, configured } = useIdentity();
  const congregationId = membership?.congregation_id ?? null;
  const writable = capabilities.canWrite(role);

  const [items, setItems] = useState<RehearsalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [addKind, setAddKind] = useState<SongKind>('hymn');
  const [addNumber, setAddNumber] = useState('');
  const mark = useMarkForRehearsal({
    run,
    successMessage: (target) => `${formatRehearsalBadge(target.kind, target.number)} adicionado para ensaio.`,
    onSuccess: () => setAddNumber(''),
  });

  const load = useCallback(async () => {
    if (!congregationId) {
      setItems([]);
      setLoading(false);
      return;
    }
    if (!configured) {
      setLoading(false);
      setError('Supabase não configurado.');
      return;
    }
    const result = await listRehearsalItems(congregationId);
    if (result.ok) {
      setItems(result.value);
      setError('');
    } else {
      setError(result.error.message);
    }
    setLoading(false);
  }, [congregationId, configured]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  useEffect(() => {
    if (!congregationId) return;
    // Shares the congregation channel owned by src/data/realtime: never a
    // second Realtime connection for the same congregation.
    return subscribeToCongregation(congregationId, {
      rehearsal: () => load(),
    });
  }, [congregationId, load]);

  const { pending, done } = useMemo(() => splitRehearsalItems(items), [items]);

  async function run(action: () => Promise<Result<unknown>>, success: string): Promise<boolean> {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await action();
      if (!result.ok) {
        setError(result.error.message);
        return false;
      }
      setNotice(success);
      await load();
      return true;
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Não foi possível concluir.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  function openAddSheet() {
    setAddKind('hymn');
    setAddNumber('');
    mark.open({ kind: 'hymn', number: 0 });
  }

  function selectAddKind(kind: SongKind) {
    setAddKind(kind);
    setAddNumber('');
    mark.clearError();
  }

  function changeAddNumber(text: string) {
    setAddNumber(text.replace(/\D/g, ''));
    mark.clearError();
  }

  function saveManual() {
    const number = Number(addNumber);
    if (!addNumber.trim() || !validateSongRange(addKind, number)) {
      mark.reportError(addKind === 'hymn' ? 'Use um Hino de 1 a 480.' : 'Use um Coro de 1 a 6.');
      return;
    }
    void mark.submit({ kind: addKind, number });
  }

  function toggleItem(item: RehearsalItem) {
    const badge = formatRehearsalBadge(item.kind, item.number);
    if (item.status === 'pending') {
      void run(() => resolveRehearsalItem(item.id), `${badge} concluído.`);
    } else {
      void run(() => reopenRehearsalItem(item.id), `${badge} reaberto.`);
    }
  }

  return {
    writable,
    loading,
    busy,
    error,
    notice,
    pending,
    done,
    addKind,
    addNumber,
    openAddSheet,
    selectAddKind,
    changeAddNumber,
    saveManual,
    toggleItem,
    mark,
  };
}
