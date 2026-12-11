import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Text, TextInput } from '@/components/ui/typography';
import { useIdentity, useSessionActions, useSessionData } from '@/context/session-context';
import type { PerformanceRow } from '@/domain/service';
import type { Position, ServiceType, SongKind } from '@/domain/song';
import { positionLabels, positions, serviceLabels, serviceTypes, validateSongRange } from '@/domain/song';
import { formatDateBR } from '@/domain/date';
import {
  formatPerformanceCode,
  formatPerformancePosition,
  groupHistory,
} from '@/lib/history';
import { capabilities } from '@/domain/permissions';
import { markForRehearsal } from '@/data/rehearsal';
import { removePerformance, removeService } from '@/data/services';
import { BottomSheet } from '@/components/bottom-sheet';
import { DateField } from '@/components/date-field';
import { SelectMenu } from '@/components/launch/select-menu';
import { SongKindTabs } from '@/components/launch/song-kind-tabs';
import { Button, IconButton, Notice, Option, Page, TextField, useFocusOutline } from '@/components/kit';

type HistoryTarget = Pick<PerformanceRow, 'id' | 'kind' | 'number' | 'position'>;

const serviceTypeFilters = ['all', ...serviceTypes] as const;

const serviceTypeShortLabels: Record<ServiceType | 'all', string> = {
  all: 'Todos',
  official: 'Oficial',
  youth: 'Jovens',
  communion: 'Santa Ceia',
};

/** `04/12/2026` becomes `04/12`; anything else is returned unchanged. */
function shortDate(iso: string): string {
  const date = formatDateBR(iso);
  return date.length === 10 ? date.slice(0, 5) : date;
}

function RemoveServiceButton({ testID, onPress }: { testID: string; onPress: () => void }) {
  const focus = useFocusOutline();

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel="Remover Culto"
      onPress={onPress}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      style={focus.outline}
      className="min-h-11 self-start justify-center active:opacity-60"
    >
      <Text className="text-[8px] uppercase tracking-[1.2px] text-textSecondary">Remover culto</Text>
    </Pressable>
  );
}

export default function HistoryScreen() {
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
  const executionCount = groups.reduce((total, group) => total + group.performances.length, 0);
  const executionLabel = `${executionCount} ${executionCount === 1 ? 'execução' : 'execuções'}`;
  const serviceCountLabel = `${groups.length} ${groups.length === 1 ? 'culto' : 'cultos'}`;

  function clearFilters() {
    setDateFilter('');
    setServiceType('all');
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

  function selectEditKind(kind: SongKind) {
    setEditKind(kind);
    setEditError('');
    if (editNumber.trim() && !validateSongRange(kind, Number(editNumber))) setEditNumber('');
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
    void run(async () => {
      const result = await markForRehearsal(target.kind, target.number, reason, target.id);
      if (!result.ok) throw new Error(result.error.message);
      return result.value;
    }, `${formatPerformanceCode(target)} marcado para ensaio.`).then((saved) => {
      if (saved) closeRehearsal();
    });
  }

  return <Page>
    {message ? <Notice>{message}</Notice> : null}
    {busy ? <ActivityIndicator colorClassName="text-accent" /> : null}

    <View className="gap-1">
      <Text accessibilityRole="header" className="text-[20px] font-medium tracking-[-0.5px] text-text">Histórico</Text>
      <Text className="text-[11px] text-textSecondary">{executionLabel} em {serviceCountLabel}.</Text>
    </View>

    <View className="flex-row flex-wrap items-center gap-2">
      <DateField
        label="Filtrar por data"
        testID="history-date"
        value={dateFilter}
        onChange={setDateFilter}
      />
      {dateFilter ? <Button label="Limpar data" variant="secondary" testID="history-date-clear" onPress={() => setDateFilter('')} /> : null}
    </View>

    <View className="flex-row flex-wrap items-center gap-x-5">
      {serviceTypeFilters.map((value) => <Option
        key={value}
        label={serviceTypeShortLabels[value]}
        accessibilityLabel={value === 'all' ? 'Todos' : serviceLabels[value]}
        selected={serviceType === value}
        testID={`history-service-type-${value}`}
        onPress={() => setServiceType(value)}
      />)}
    </View>

    {groups.map(({ service, performances: rows }) => <View key={service.id} testID={`history-service-${service.id}`} className="gap-1.5 pt-1">
      <View className="flex-row items-baseline gap-2">
        <Text
          className="text-[17px] font-semibold"
          style={{ color: '#5D6675', borderBottomWidth: 1, borderBottomColor: '#D3D8E1' }}
        >
          {shortDate(service.service_date)}
        </Text>
        <Text className="text-[8px] uppercase tracking-[1.6px] text-textSecondary">
          {serviceLabels[service.service_type]}
        </Text>
        <Text
          accessibilityLabel={`${rows.length} ${rows.length === 1 ? 'execução' : 'execuções'}`}
          className="ml-auto text-[14px] text-text tabular-nums"
        >
          {rows.length}
        </Text>
      </View>

      {rows.map((item) => <View key={item.id} testID={`history-performance-${item.id}`} className="min-h-11 flex-row items-center gap-2">
        <View className="min-w-0 flex-1 flex-row items-baseline gap-2">
          <Text numberOfLines={1} className="text-[16px] font-semibold leading-5 text-text tabular-nums">{formatPerformanceCode(item)}</Text>
          <Text numberOfLines={1} className="text-[8px] uppercase tracking-[1.2px] text-textSecondary">{formatPerformancePosition(item)}</Text>
        </View>
        <View className="shrink-0 flex-row items-center">
          {canEdit ? <IconButton
            compact
            icon={{ ios: 'pencil', android: 'edit', web: 'edit' }}
            accessibilityLabel={`Corrigir execução ${formatPerformanceCode(item)}`}
            testID={`history-edit-${item.id}`}
            onPress={() => openEdit(item)}
          /> : null}
          {canMark ? <IconButton
            compact
            icon={{ ios: 'music.note', android: 'music_note', web: 'music_note' }}
            accessibilityLabel={`Marcar ${formatPerformanceCode(item)} para ensaio`}
            testID={`history-rehearsal-${item.id}`}
            onPress={() => openRehearsal(item)}
          /> : null}
          {canRemove ? <IconButton
            compact
            icon={{ ios: 'trash', android: 'delete', web: 'delete' }}
            accessibilityLabel={`Remover execução ${formatPerformanceCode(item)}`}
            testID={`history-remove-${item.id}`}
            onPress={() => void run(async () => {
              const result = await removePerformance(item.id);
              if (!result.ok) throw result.error;
            }, 'Execução removida.')}
          /> : null}
        </View>
      </View>)}

      {rows.length === 0 ? <Text className="text-[15px] leading-[22px] text-text">Nenhuma execução registrada.</Text> : null}

      {canRemoveService ? <RemoveServiceButton
        testID={`history-service-remove-${service.id}`}
        onPress={() => setServiceToRemove(service.id)}
      /> : null}
    </View>)}

    {services.length === 0 ? <View testID="history-empty" className="items-center gap-3 py-8">
      <Text className="text-center text-[15px] text-textSecondary">Nenhum Culto registrado ainda.</Text>
      {capabilities.canWrite(role)
        ? <Button label="Lançar hinos" testID="history-empty-launch" onPress={() => router.push('/(app)/launch' as Href)} />
        : <Button label="Atualizar" testID="history-empty-refresh" onPress={() => void load()} />}
    </View> : null}
    {services.length > 0 && groups.length === 0 ? <View testID="history-empty-filtered" className="items-center gap-3 py-8">
      <Text className="text-center text-[15px] text-textSecondary">Nenhum Culto com estes filtros.</Text>
      <Button label="Limpar filtros" testID="history-filter-clear" onPress={clearFilters} />
    </View> : null}

    <BottomSheet visible={editing !== null} onClose={closeEdit} title="Corrigir execução" testID="history-edit-sheet">
      <SongKindTabs kind={editKind} onChange={selectEditKind} testIDPrefix="history-edit-kind" />
      <TextInput
        testID="history-edit-number"
        accessibilityLabel={editKind === 'hymn' ? 'Número do hino' : 'Número do coro'}
        value={editNumber}
        onChangeText={(text) => { setEditNumber(text.replace(/\D/g, '')); setEditError(''); }}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={editKind === 'hymn' ? 3 : 1}
        className="text-center text-[56px] leading-[64px] text-text"
        style={{ fontFamily: 'SpaceGrotesk', fontWeight: '500' }}
      />
      <SelectMenu
        label="Posição"
        value={editPosition}
        options={positions.map((value) => ({ value, label: positionLabels[value] }))}
        open={editPositionOpen}
        onToggle={() => setEditPositionOpen((current) => !current)}
        onSelect={(value) => { setEditPosition(value as Position); setEditPositionOpen(false); }}
        align="start"
        triggerTestID="history-edit-position"
        panelTestID="history-edit-position-panel"
      />
      {editError ? <Text accessibilityRole="alert" testID="history-edit-error" className="text-danger text-[14px]">{editError}</Text> : null}
      <Button label="Salvar correção" testID="history-edit-save" onPress={saveEdit} />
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
      <Button label="Remover" variant="danger" testID="history-service-confirm-remove" onPress={removeSelectedService} />
    </BottomSheet>
  </Page>;
}
