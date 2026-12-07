import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/typography';
import { useFocusEffect } from 'expo-router';
import { useSession } from '@/context/session-context';
import { validateSongRange } from '@/lib/domain';
import type { SongKind } from '@/lib/domain';
import {
  fetchRehearsalItems,
  formatRehearsalBadge,
  markForRehearsal,
  reopenRehearsalItem,
  resolveRehearsalItem,
  splitRehearsalItems,
} from '@/lib/rehearsal';
import type { RehearsalItem } from '@/lib/rehearsal';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { canWrite } from '@/lib/rbac';
import { BottomSheet } from '@/components/bottom-sheet';
import { Button, Card, Field, Notice, Page, PickerRow, uiStyles } from '@/components/ui-kit';

export default function RehearsalScreen() {
  const { membership, role } = useSession();
  const congregationId = membership?.congregation_id ?? null;
  const writable = canWrite(role);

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
    if (!isSupabaseConfigured) {
      setLoading(false);
      setError('Supabase não configurado.');
      return;
    }
    try {
      setItems(await fetchRehearsalItems(congregationId));
      setError('');
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar os ensaios.');
    } finally {
      setLoading(false);
    }
  }, [congregationId]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  useEffect(() => {
    if (!congregationId || !supabase) return;
    const channel = supabase.channel(`rehearsal:${congregationId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rehearsal_items', filter: `congregation_id=eq.${congregationId}` },
        () => { void load(); },
      )
      .subscribe();
    return () => { void supabase?.removeChannel(channel); };
  }, [congregationId, load]);

  const { pending, done } = useMemo(() => splitRehearsalItems(items), [items]);

  async function run(action: () => Promise<void>, success: string): Promise<boolean> {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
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
      () => markForRehearsal(addKind, number, reason).then(() => undefined),
      `${formatRehearsalBadge(addKind, number)} adicionado para ensaio.`,
    ).then((saved) => {
      if (!saved) return;
      setAddOpen(false);
      setAddNumber('');
      setAddReason('');
    });
  }

  const renderItem = (item: RehearsalItem) => {
    const badge = formatRehearsalBadge(item.kind, item.number);
    return <View key={item.id} testID={`rehearsal-item-${item.id}`} style={styles.item} className="border-t border-border">
      <View style={styles.itemHeader}>
        <Text className="min-w-[52px] text-center px-2.5 py-1.5 rounded-control bg-accentSoft text-accent text-[16px] font-bold">{badge}</Text>
        {writable ? <Button
          label={item.status === 'pending' ? 'Concluído' : 'Reabrir'}
          testID={`rehearsal-${item.status === 'pending' ? 'resolve' : 'reopen'}-${item.id}`}
          secondary
          onPress={() => {
            if (item.status === 'pending') {
              void run(() => resolveRehearsalItem(item.id), `${badge} concluído.`);
            } else {
              void run(() => reopenRehearsalItem(item.id), `${badge} reaberto.`);
            }
          }}
        /> : null}
      </View>
      <Text style={uiStyles.body} className="text-text">{item.reason}</Text>
    </View>;
  };

  return <Page>
    {error ? <Text accessibilityRole="alert" className="text-danger text-[14px]">{error}</Text> : null}
    {notice ? <Notice>{notice}</Notice> : null}

    <Card title="Ensaio Mensal">
      <Text style={uiStyles.body} className="text-text">Pendências de ensaio da Comum Congregação.</Text>
      {writable ? <Button label="+ Adicionar manualmente" testID="rehearsal-add-button" onPress={openAddSheet} /> : null}
      {busy ? <ActivityIndicator colorClassName="text-accent" /> : null}
      {loading ? <ActivityIndicator colorClassName="text-accent" /> : <>
        <Text className="text-text text-[17px] font-bold mt-1.5">Pendentes</Text>
        {pending.length === 0 ? <Text style={uiStyles.body} className="text-text">Nenhuma pendência de ensaio.</Text> : pending.map(renderItem)}

        <Text className="text-text text-[17px] font-bold mt-1.5">Concluídos</Text>
        {done.length === 0 ? <Text style={uiStyles.body} className="text-text">Nenhum item concluído.</Text> : done.map(renderItem)}
      </>}
    </Card>

    <BottomSheet visible={addOpen} onClose={closeAddSheet} title="Adicionar para ensaio" testID="rehearsal-add-sheet">
      <PickerRow
        testIDPrefix="rehearsal-add-kind"
        values={[['hymn', 'Hino'], ['chorus', 'Coro']] as const}
        selected={addKind}
        onSelect={(value) => { setAddKind(value as SongKind); setAddNumber(''); setAddError(''); }}
      />
      <Field
        label={addKind === 'hymn' ? 'Hino (1 a 480)' : 'Coro (1 a 6)'}
        testID="rehearsal-add-number"
        value={addNumber}
        onChangeText={(text) => { setAddNumber(text.replace(/\D/g, '')); setAddError(''); }}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={addKind === 'hymn' ? 3 : 1}
      />
      <Field
        label="Motivo"
        testID="rehearsal-add-reason"
        value={addReason}
        onChangeText={(text) => { setAddReason(text); setAddError(''); }}
        placeholder="Ex.: andamento lento na 2ª estrofe"
        multiline
      />
      {addError ? <Text accessibilityRole="alert" testID="rehearsal-add-error" className="text-danger text-[14px]">{addError}</Text> : null}
      <Button label={busy ? 'Salvando…' : 'Salvar'} testID="rehearsal-add-save" onPress={saveManual} />
    </BottomSheet>
  </Page>;
}

const styles = StyleSheet.create({
  item: { paddingTop: 10, gap: 6 },
  itemHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
});
