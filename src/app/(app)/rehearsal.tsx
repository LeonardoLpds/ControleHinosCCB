import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Text } from '@/components/ui/typography';
import { useFocusEffect } from 'expo-router';
import { useSession } from '@/context/session-context';
import { validateSongRange } from '@/domain/song';
import type { SongKind } from '@/domain/song';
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
import { capabilities } from '@/domain/permissions';
import { BottomSheet } from '@/components/bottom-sheet';
import { Button, Notice, Option, Page, TextField, useFocusOutline } from '@/components/kit';

function TextAction({ label, onPress, testID, accessibilityLabel, className }: {
  label: string;
  onPress: () => void;
  testID?: string;
  accessibilityLabel?: string;
  className?: string;
}) {
  const focus = useFocusOutline();

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      style={focus.outline}
      className={`min-h-11 justify-center active:opacity-60 ${className ?? ''}`}
    >
      <Text className="text-[9px] uppercase tracking-[1.5px] text-text">{label}</Text>
    </Pressable>
  );
}

function SectionHeader({ label }: { label: string }) {
  return (
    <View className="border-t border-border pt-2">
      <Text className="text-[9px] uppercase tracking-[2px] text-textSecondary">{label}</Text>
    </View>
  );
}

export default function RehearsalScreen() {
  const { membership, role } = useSession();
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
    const action = item.status === 'pending' ? 'Concluído' : 'Reabrir';
    return <View key={item.id} testID={`rehearsal-item-${item.id}`} className="gap-1">
      <View className="flex-row items-center justify-between gap-2">
        <Text className="text-[19px] font-semibold text-text">{badge}</Text>
        {writable ? <TextAction
          label={action}
          accessibilityLabel={`${action} ${badge}`}
          testID={`rehearsal-${item.status === 'pending' ? 'resolve' : 'reopen'}-${item.id}`}
          onPress={() => {
            if (item.status === 'pending') {
              void run(() => resolveRehearsalItem(item.id), `${badge} concluído.`);
            } else {
              void run(() => reopenRehearsalItem(item.id), `${badge} reaberto.`);
            }
          }}
        /> : null}
      </View>
      <Text className="text-[12.5px] leading-[17px] text-textSecondary">{item.reason}</Text>
    </View>;
  };

  return <Page>
    {error ? <Notice variant="danger" testID="rehearsal-error">{error}</Notice> : null}
    {notice ? <Notice>{notice}</Notice> : null}

    <View className="gap-1">
      <Text accessibilityRole="header" className="text-[30px] font-medium tracking-[-1px] text-text">Ensaio mensal</Text>
      <Text className="text-[12px] text-textSecondary">Pendências da Comum Congregação.</Text>
    </View>

    {writable ? <TextAction label="+ Adicionar manualmente" testID="rehearsal-add-button" onPress={openAddSheet} className="self-start" /> : null}
    {busy ? <ActivityIndicator colorClassName="text-accent" /> : null}
    {loading ? <ActivityIndicator colorClassName="text-accent" /> : <>
      <View className="gap-2">
        <SectionHeader label={`Pendentes · ${pending.length}`} />
        {pending.length === 0
          ? <Text className="text-[12px] text-textSecondary">Nenhuma pendência de ensaio.</Text>
          : pending.map(renderItem)}
      </View>

      <View className="gap-2">
        <SectionHeader label={`Concluídos · ${done.length}`} />
        {done.length === 0
          ? <Text className="text-[12px] text-textSecondary">Nenhum item concluído.</Text>
          : done.map(renderItem)}
      </View>
    </>}

    <BottomSheet visible={addOpen} onClose={closeAddSheet} title="Adicionar para ensaio" testID="rehearsal-add-sheet">
      <View className="flex-row flex-wrap gap-5">
        {([['hymn', 'Hino'], ['chorus', 'Coro']] as const).map(([value, label]) => (
          <Option
            key={value}
            label={label}
            testID={`rehearsal-add-kind-${value}`}
            selected={addKind === value}
            onPress={() => { setAddKind(value); setAddNumber(''); setAddError(''); }}
          />
        ))}
      </View>
      <TextField
        label={addKind === 'hymn' ? 'Hino (1 a 480)' : 'Coro (1 a 6)'}
        testID="rehearsal-add-number"
        value={addNumber}
        onChangeText={(text) => { setAddNumber(text.replace(/\D/g, '')); setAddError(''); }}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={addKind === 'hymn' ? 3 : 1}
      />
      <TextField
        label="Motivo"
        testID="rehearsal-add-reason"
        value={addReason}
        onChangeText={(text) => { setAddReason(text); setAddError(''); }}
        placeholder="Ex.: andamento lento na 2ª estrofe"
        multiline
      />
      {addError ? <Notice variant="danger" testID="rehearsal-add-error">{addError}</Notice> : null}
      <Button label={busy ? 'Salvando…' : 'Salvar'} testID="rehearsal-add-save" onPress={saveManual} />
    </BottomSheet>
  </Page>;
}
