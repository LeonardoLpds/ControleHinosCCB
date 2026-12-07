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
  formatPerformanceRow,
  formatServiceHeading,
  groupHistory,
} from '@/lib/history';
import { markForRehearsal } from '@/lib/rehearsal';
import { canWrite } from '@/lib/rbac';
import { supabase } from '@/lib/supabase';
import { BottomSheet } from '@/components/bottom-sheet';
import { DateField } from '@/components/date-field';
import { Chip } from '@/components/kit';
import { Button, Field, Notice, Page, PickerRow, uiStyles } from '@/components/ui-kit';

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

  const canEdit = canEditPerformance(role);
  const canRemove = canRemovePerformance(role);
  const canMark = canMarkForRehearsal(role);
  const canManage = canManageService(role);

  const groups = groupHistory(services, performances, { date: dateFilter, serviceType });

  function clearFilters() {
    setDateFilter('');
    setServiceType('all');
  }

  function rpc(name: string, args: Record<string, unknown>, success: string) {
    if (!supabase) return;
    void run(() => supabase!.rpc(name, args), success);
  }

  function removeService(serviceId: string) {
    if (!supabase) return;
    void run(() => supabase!.from('services').delete().eq('id', serviceId), 'Culto removido.');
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
      {dateFilter ? <Button label="Limpar data" secondary testID="history-date-clear" onPress={() => setDateFilter('')} /> : null}
      {serviceTypeFilters.map(([value, label]) => <Chip
        key={value}
        label={label}
        selected={serviceType === value}
        testID={`history-service-type-${value}`}
        onPress={() => setServiceType(value)}
      />)}
    </View>

    {groups.map(({ service, performances: rows }) => <View key={service.id} testID={`history-service-${service.id}`} style={uiStyles.service} className="border-t border-border">
      <View className="flex-row items-center justify-between gap-2">
        <Text style={uiStyles.serviceTitle} className="flex-1 text-accent">
          {formatServiceHeading(service)}
        </Text>
        <Text
          accessibilityLabel={`${rows.length} ${rows.length === 1 ? 'execução' : 'execuções'}`}
          className="text-[13px] text-textTertiary tabular-nums"
        >
          {rows.length}
        </Text>
      </View>

      {rows.map((item) => <View key={item.id} style={uiStyles.historyRow}>
        <Text style={uiStyles.body} className="text-text">{formatPerformanceRow(item)}</Text>
        {canEdit ? <Button label="Corrigir" secondary testID={`history-edit-${item.id}`} onPress={() => openEdit(item)} /> : null}
        {canRemove ? <Button label="Remover" secondary testID={`history-remove-${item.id}`} onPress={() => rpc('remove_performance', { target_id: item.id }, 'Execução removida.')} /> : null}
        {canMark ? <Button label="Marcar ensaio" secondary testID={`history-rehearsal-${item.id}`} onPress={() => openRehearsal(item)} /> : null}
      </View>)}

      {rows.length === 0 ? <Text style={uiStyles.body} className="text-text">Nenhuma execução registrada.</Text> : null}

      {canManage ? <Button
        label="Remover Culto"
        secondary
        testID={`history-service-remove-${service.id}`}
        onPress={() => removeService(service.id)}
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
      <PickerRow
        testIDPrefix="history-edit-kind"
        values={[['hymn', 'Hino'], ['chorus', 'Coro']] as const}
        selected={editKind}
        onSelect={(value) => { setEditKind(value as SongKind); setEditNumber(''); setEditError(''); }}
      />
      <Field
        label={editKind === 'hymn' ? 'Hino (1 a 480)' : 'Coro (1 a 6)'}
        testID="history-edit-number"
        value={editNumber}
        onChangeText={(text) => { setEditNumber(text.replace(/\D/g, '')); setEditError(''); }}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={editKind === 'hymn' ? 3 : 1}
      />
      <PickerRow
        testIDPrefix="history-edit-position"
        values={positions.map((value) => [value, positionLabels[value]] as const)}
        selected={editPosition}
        onSelect={(value) => setEditPosition(value as Position)}
      />
      {editError ? <Text accessibilityRole="alert" testID="history-edit-error" className="text-danger text-[14px]">{editError}</Text> : null}
      <Button label="Salvar correção" testID="history-edit-save" onPress={saveEdit} />
      <Button label="Cancelar" secondary onPress={closeEdit} />
    </BottomSheet>

    <BottomSheet visible={rehearsalTarget !== null} onClose={closeRehearsal} title="Marcar para ensaio" testID="history-rehearsal-sheet">
      {rehearsalTarget ? <Text style={uiStyles.body} className="text-text">{formatPerformanceCode(rehearsalTarget)} · {positionLabels[rehearsalTarget.position]}</Text> : null}
      <Field
        label="Motivo"
        testID="history-rehearsal-reason"
        value={rehearsalReason}
        onChangeText={(text) => { setRehearsalReason(text); setRehearsalError(''); }}
        placeholder="Ex.: andamento lento na 2ª estrofe"
        multiline
      />
      {rehearsalError ? <Text accessibilityRole="alert" testID="history-rehearsal-error" className="text-danger text-[14px]">{rehearsalError}</Text> : null}
      <Button label="Salvar" testID="history-rehearsal-save" onPress={saveRehearsal} />
      <Button label="Cancelar" secondary onPress={closeRehearsal} />
    </BottomSheet>
  </Page>;
}
