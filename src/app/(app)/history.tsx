import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Text } from '@/components/ui/typography';
import { useSession } from '@/context/session-context';
import type { Performance } from '@/context/session-context';
import type { Position, ServiceType, SongKind } from '@/lib/domain';
import { positionLabels, positions, serviceLabels, serviceTypes, validateSongRange } from '@/lib/domain';
import {
  canEditPerformance,
  canManageService,
  canMarkForRehearsal,
  canRemovePerformance,
  formatPerformanceCode,
  formatPerformanceLabel,
  formatPerformancePosition,
  formatPerformanceTitle,
  formatServiceHeading,
  groupHistory,
} from '@/lib/history';
import { markForRehearsal } from '@/lib/rehearsal';
import { canWrite } from '@/lib/rbac';
import { runRpc } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';
import { BottomSheet } from '@/components/bottom-sheet';
import { DateField } from '@/components/date-field';
import { Button, Chip, IconButton, Notice, Page, TextField } from '@/components/kit';

type HistoryTarget = Pick<Performance, 'id' | 'kind' | 'number' | 'position'>;

const serviceTypeFilters = [
  ['all', 'Todos'],
  ...serviceTypes.map((value) => [value, serviceLabels[value]] as const),
] as const;

export default function HistoryScreen() {
  const { role, services, performances, message, busy, run, load, saveCorrection } = useSession();
  const [dateFilter, setDateFilter] = useState('');
  const [serviceType, setServiceType] = useState<ServiceType | 'all'>('all');

  const [editing, setEditing] = useState<HistoryTarget | null>(null);
  const [editKind, setEditKind] = useState<SongKind>('hymn');
  const [editNumber, setEditNumber] = useState('');
  const [editPosition, setEditPosition] = useState<Position>('silence');
  const [editError, setEditError] = useState('');

  const [rehearsalTarget, setRehearsalTarget] = useState<HistoryTarget | null>(null);
  const [rehearsalReason, setRehearsalReason] = useState('');
  const [rehearsalError, setRehearsalError] = useState('');

  const [actionTarget, setActionTarget] = useState<HistoryTarget | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const [serviceToRemove, setServiceToRemove] = useState<string | null>(null);

  const canEdit = canEditPerformance(role);
  const canRemove = canRemovePerformance(role);
  const canMark = canMarkForRehearsal(role);
  const canManage = canManageService(role);

  const groups = groupHistory(services, performances, { date: dateFilter, serviceType });

  function clearFilters() {
    setDateFilter('');
    setServiceType('all');
  }

  function removeService() {
    if (!serviceToRemove || !supabase) return;
    const serviceId = serviceToRemove;
    setServiceToRemove(null);
    void run(() => supabase!.from('services').delete().eq('id', serviceId), 'Culto removido.');
  }

  function openActions(item: HistoryTarget) {
    setActionTarget(item);
    setConfirmingRemove(false);
  }

  function closeActions() {
    setActionTarget(null);
    setConfirmingRemove(false);
  }

  function removePerformance() {
    if (!actionTarget) return;
    const target = actionTarget;
    closeActions();
    runRpc(run, 'remove_performance', { target_id: target.id }, 'Execução removida.');
  }

  function openEdit(item: HistoryTarget) {
    setEditing(item);
    setEditKind(item.kind);
    setEditNumber(String(item.number));
    setEditPosition(item.position);
    setEditError('');
  }

  function closeEdit() {
    setEditing(null);
    setEditError('');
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

  function saveRehearsal() {
    if (!rehearsalTarget) return;
    const reason = rehearsalReason.trim();
    if (!reason) {
      setRehearsalError('Informe o motivo do ensaio.');
      return;
    }
    const target = rehearsalTarget;
    void run(
      () => markForRehearsal(target.kind, target.number, reason, target.id),
      `${formatPerformanceCode(target)} marcado para ensaio.`,
    ).then((saved) => {
      if (saved) closeRehearsal();
    });
  }

  return <Page>
    {message ? <Notice>{message}</Notice> : null}
    {busy ? <ActivityIndicator colorClassName="text-accent" /> : null}

    <View className="flex-row flex-wrap items-center gap-2">
      <DateField
        label="Filtrar por data"
        testID="history-date"
        value={dateFilter}
        onChange={setDateFilter}
      />
      {dateFilter ? <Button label="Limpar data" variant="secondary" testID="history-date-clear" onPress={() => setDateFilter('')} /> : null}
      {serviceTypeFilters.map(([value, label]) => <Chip
        key={value}
        label={label}
        selected={serviceType === value}
        testID={`history-service-type-${value}`}
        onPress={() => setServiceType(value)}
      />)}
    </View>

    {groups.map(({ service, performances: rows }) => <View key={service.id} testID={`history-service-${service.id}`} className="gap-2 border-t border-border pt-2.5">
      <View className="flex-row items-center justify-between gap-2">
        <Text className="flex-1 text-[16px] font-bold text-accent">
          {formatServiceHeading(service)}
        </Text>
        <Text
          accessibilityLabel={`${rows.length} ${rows.length === 1 ? 'execução' : 'execuções'}`}
          className="text-[13px] text-textTertiary tabular-nums"
        >
          {rows.length}
        </Text>
      </View>

      {rows.map((item) => <View key={item.id} testID={`history-performance-${item.id}`} className="min-h-14 flex-row items-center gap-2">
        <View className="min-w-0 flex-1 gap-0.5">
          <Text numberOfLines={1} className="text-[15px] font-semibold leading-5 text-text tabular-nums">{formatPerformanceTitle(item)}</Text>
          <Text numberOfLines={1} className="text-[13px] leading-4 text-textSecondary">{formatPerformancePosition(item)}</Text>
        </View>
        <View className="shrink-0 flex-row items-center">
          {canEdit ? <IconButton
            icon={{ ios: 'pencil', android: 'edit', web: 'edit' }}
            accessibilityLabel={`Corrigir execução ${formatPerformanceCode(item)}`}
            testID={`history-edit-${item.id}`}
            onPress={() => openEdit(item)}
          /> : null}
          {canMark ? <IconButton
            icon={{ ios: 'music.note', android: 'music_note', web: 'music_note' }}
            accessibilityLabel={`Marcar ${formatPerformanceCode(item)} para ensaio`}
            testID={`history-rehearsal-${item.id}`}
            onPress={() => openRehearsal(item)}
          /> : null}
          {canRemove ? <IconButton
            icon={{ ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' }}
            accessibilityLabel={`Mais ações para ${formatPerformanceCode(item)}`}
            testID={`history-overflow-${item.id}`}
            onPress={() => openActions(item)}
          /> : null}
        </View>
      </View>)}

      {rows.length === 0 ? <Text className="text-[15px] leading-[22px] text-text">Nenhuma execução registrada.</Text> : null}

      {canManage ? <Button
        label="Remover Culto"
        variant="secondary"
        testID={`history-service-remove-${service.id}`}
        onPress={() => setServiceToRemove(service.id)}
      /> : null}
    </View>)}

    {services.length === 0 ? <View testID="history-empty" className="items-center gap-3 py-8">
      <Text className="text-center text-[15px] text-textSecondary">Nenhum Culto registrado ainda.</Text>
      {canWrite(role)
        ? <Button label="Lançar hinos" testID="history-empty-launch" onPress={() => router.push('/(app)/launch' as Href)} />
        : <Button label="Atualizar" testID="history-empty-refresh" onPress={() => void load()} />}
    </View> : null}
    {services.length > 0 && groups.length === 0 ? <View testID="history-empty-filtered" className="items-center gap-3 py-8">
      <Text className="text-center text-[15px] text-textSecondary">Nenhum Culto com estes filtros.</Text>
      <Button label="Limpar filtros" testID="history-filter-clear" onPress={clearFilters} />
    </View> : null}

    <BottomSheet visible={editing !== null} onClose={closeEdit} title="Corrigir execução" testID="history-edit-sheet">
      <View className="flex-row flex-wrap gap-2">
        {([['hymn', 'Hino'], ['chorus', 'Coro']] as const).map(([value, label]) => (
          <Chip
            key={value}
            label={label}
            testID={`history-edit-kind-${value}`}
            selected={editKind === value}
            onPress={() => { setEditKind(value); setEditNumber(''); setEditError(''); }}
          />
        ))}
      </View>
      <TextField
        label={editKind === 'hymn' ? 'Hino (1 a 480)' : 'Coro (1 a 6)'}
        testID="history-edit-number"
        value={editNumber}
        onChangeText={(text) => { setEditNumber(text.replace(/\D/g, '')); setEditError(''); }}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={editKind === 'hymn' ? 3 : 1}
      />
      <View className="flex-row flex-wrap gap-2">
        {positions.map((value) => (
          <Chip
            key={value}
            label={positionLabels[value]}
            testID={`history-edit-position-${value}`}
            selected={editPosition === value}
            onPress={() => setEditPosition(value)}
          />
        ))}
      </View>
      {editError ? <Text accessibilityRole="alert" testID="history-edit-error" className="text-danger text-[14px]">{editError}</Text> : null}
      <Button label="Salvar correção" testID="history-edit-save" onPress={saveEdit} />
      <Button label="Cancelar" variant="secondary" onPress={closeEdit} />
    </BottomSheet>

    <BottomSheet visible={rehearsalTarget !== null} onClose={closeRehearsal} title="Marcar para ensaio" testID="history-rehearsal-sheet">
      {rehearsalTarget ? <Text className="text-[15px] leading-[22px] text-text">{formatPerformanceCode(rehearsalTarget)} · {positionLabels[rehearsalTarget.position]}</Text> : null}
      <TextField
        label="Motivo"
        testID="history-rehearsal-reason"
        value={rehearsalReason}
        onChangeText={(text) => { setRehearsalReason(text); setRehearsalError(''); }}
        placeholder="Ex.: andamento lento na 2ª estrofe"
        multiline
      />
      {rehearsalError ? <Text accessibilityRole="alert" testID="history-rehearsal-error" className="text-danger text-[14px]">{rehearsalError}</Text> : null}
      <Button label="Salvar" testID="history-rehearsal-save" onPress={saveRehearsal} />
      <Button label="Cancelar" variant="secondary" onPress={closeRehearsal} />
    </BottomSheet>

    <BottomSheet
      visible={actionTarget !== null}
      onClose={closeActions}
      title={confirmingRemove ? 'Remover execução' : 'Ações'}
      testID="history-actions-sheet"
    >
      {actionTarget ? <Text className="text-[15px] leading-[22px] text-textSecondary">{formatPerformanceLabel(actionTarget)}</Text> : null}
      {confirmingRemove ? <>
        <Text className="text-[15px] leading-[22px] text-text">Esta ação não pode ser desfeita.</Text>
        <Button label="Remover" variant="danger" testID="history-confirm-remove" onPress={removePerformance} />
        <Button label="Cancelar" variant="secondary" onPress={() => setConfirmingRemove(false)} />
      </> : <>
        <Button
          label="Remover execução"
          variant="danger"
          testID={actionTarget ? `history-remove-${actionTarget.id}` : undefined}
          onPress={() => setConfirmingRemove(true)}
        />
        <Button label="Cancelar" variant="secondary" onPress={closeActions} />
      </>}
    </BottomSheet>

    <BottomSheet
      visible={serviceToRemove !== null}
      onClose={() => setServiceToRemove(null)}
      title="Remover Culto"
      testID="history-service-remove-sheet"
    >
      <Text className="text-[15px] leading-[22px] text-text">
        Todas as Execuções deste Culto também serão removidas. Esta ação não pode ser desfeita.
      </Text>
      <Button label="Remover" variant="danger" testID="history-service-confirm-remove" onPress={removeService} />
      <Button label="Cancelar" variant="secondary" onPress={() => setServiceToRemove(null)} />
    </BottomSheet>
  </Page>;
}
