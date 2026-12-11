import { ActivityIndicator, Pressable, View } from 'react-native';
import { Text } from '@/components/ui/typography';
import { formatRehearsalBadge } from '@/lib/rehearsal';
import type { RehearsalItem } from '@/lib/rehearsal';
import { BottomSheet } from '@/components/bottom-sheet';
import { Button, Notice, Option, Page, TextField, useFocusOutline } from '@/components/kit';
import { useRehearsal } from './use-rehearsal';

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

/** Visual composition of the rehearsal screen. Behavior lives in `useRehearsal`. */
export function RehearsalScreen() {
  const {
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
  } = useRehearsal();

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
          onPress={() => toggleItem(item)}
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
            onPress={() => selectAddKind(value)}
          />
        ))}
      </View>
      <TextField
        label={addKind === 'hymn' ? 'Hino (1 a 480)' : 'Coro (1 a 6)'}
        testID="rehearsal-add-number"
        value={addNumber}
        onChangeText={changeAddNumber}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={addKind === 'hymn' ? 3 : 1}
      />
      <TextField
        label="Motivo"
        testID="rehearsal-add-reason"
        value={addReason}
        onChangeText={changeAddReason}
        placeholder="Ex.: andamento lento na 2ª estrofe"
        multiline
      />
      {addError ? <Notice variant="danger" testID="rehearsal-add-error">{addError}</Notice> : null}
      <Button label={busy ? 'Salvando…' : 'Salvar'} testID="rehearsal-add-save" onPress={saveManual} />
    </BottomSheet>
  </Page>;
}
