import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useIdentity } from '@/context/session-context';
import { validateSongRange } from '@/domain/song';
import type { SongKind } from '@/domain/song';
import { formatRehearsalBadge, splitRehearsalItems } from '@/lib/rehearsal';
import type { RehearsalItem } from '@/lib/rehearsal';
import {
  listRehearsalItems,
  markForRehearsal,
  reopenRehearsalItem,
  resolveRehearsalItem,
} from '@/data/rehearsal';
import type { Result } from '@/data/client';
import { subscribeToCongregation } from '@/data/realtime';
import { capabilities } from '@/domain/permissions';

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
  const [addOpen, setAddOpen] = useState(false);
  const [addKind, setAddKind] = useState<SongKind>('hymn');
  const [addNumber, setAddNumber] = useState('');
  const [addReason, setAddReason] = useState('');
  const [addError, setAddError] = useState('');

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
    setAddReason('');
    setAddError('');
    setAddOpen(true);
  }

  function closeAddSheet() {
    setAddOpen(false);
    setAddError('');
  }

  function selectAddKind(kind: SongKind) {
    setAddKind(kind);
    setAddNumber('');
    setAddError('');
  }

  function changeAddNumber(text: string) {
    setAddNumber(text.replace(/\D/g, ''));
    setAddError('');
  }

  function changeAddReason(text: string) {
    setAddReason(text);
    setAddError('');
  }

  function saveManual() {
    const number = Number(addNumber);
    if (!addNumber.trim() || !validateSongRange(addKind, number)) {
      setAddError(addKind === 'hymn' ? 'Use um Hino de 1 a 480.' : 'Use um Coro de 1 a 6.');
      return;
    }
    if (!addReason.trim()) {
      setAddError('Informe o motivo do ensaio.');
      return;
    }
    const reason = addReason.trim();
    setAddError('');
    void run(
      () => markForRehearsal(addKind, number, reason),
      `${formatRehearsalBadge(addKind, number)} adicionado para ensaio.`,
    ).then((saved) => {
      if (!saved) return;
      setAddOpen(false);
      setAddNumber('');
      setAddReason('');
    });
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
    addOpen,
    addKind,
    addNumber,
    addReason,
    addError,
    openAddSheet,
    closeAddSheet,
    selectAddKind,
    changeAddNumber,
    changeAddReason,
    saveManual,
    toggleItem,
  };
}
