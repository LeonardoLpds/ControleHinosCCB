import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useSession } from '@/context/session-context';
import type { Performance } from '@/context/session-context';
import type { Position, ServiceType, SongKind } from '@/lib/domain';
import { positionLabels, positions, serviceLabels, serviceTypes, validateSongRange } from '@/lib/domain';
import {
  canEditPerformance,
  canManageService,
  canMarkForRehearsal,
  canRemovePerformance,
  canRestorePerformance,
  canViewRemovedPerformances,
  filterPerformances,
  filterServices,
  formatHistoryDate,
  formatPerformanceCode,
  formatPerformanceRow,
} from '@/lib/history';
import { markForRehearsal } from '@/lib/rehearsal';
import { supabase } from '@/lib/supabase';
import { BottomSheet } from '@/components/bottom-sheet';
import { Button, Card, Field, Notice, Page, PickerRow, uiStyles } from '@/components/ui-kit';

type HistoryTarget = Pick<Performance, 'id' | 'kind' | 'number' | 'position'>;

const serviceTypeFilters = [
  ['all', 'Todos'],
  ...serviceTypes.map((value) => [value, serviceLabels[value]] as const),
] as const;

export default function HistoryScreen() {
  const { session, role, services, performances, members, requests, message, busy, run, saveCorrection } = useSession();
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
  const canRestore = canRestorePerformance(role);
  const canManage = canManageService(role);
  const includeRemoved = canViewRemovedPerformances(role);

  const filteredServices = filterServices(
    services,
    { date: dateFilter.trim(), serviceType },
    { includeRemoved },
  );

  function rpc(name: string, args: Record<string, unknown>, success: string) {
    if (!supabase) return;
    void run(() => supabase!.rpc(name, args), success);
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
    {busy ? <ActivityIndicator color="#235a45" /> : null}

    <Card title="Histórico de Cultos">
      <Field
        label="Filtrar por data (AAAA-MM-DD)"
        testID="history-date"
        value={dateFilter}
        onChangeText={setDateFilter}
        placeholder="Todas as datas"
        autoCapitalize="none"
        keyboardType="numbers-and-punctuation"
      />
      {dateFilter ? <Button label="Limpar data" secondary testID="history-date-clear" onPress={() => setDateFilter('')} /> : null}
      <PickerRow
        testIDPrefix="history-service-type"
        values={serviceTypeFilters}
        selected={serviceType}
        onSelect={(value) => setServiceType(value as ServiceType | 'all')}
      />

      {filteredServices.map((service) => {
        const rows = filterPerformances(performances, { serviceId: service.id, includeRemoved });
        const serviceActive = service.removed_at === null;
        return <View key={service.id} testID={`history-service-${service.id}`} style={uiStyles.service}>
          <Text style={uiStyles.serviceTitle}>
            {formatHistoryDate(service.service_date)} · {serviceLabels[service.service_type]}{service.removed_at ? ' · removido' : ''}
          </Text>

          {rows.map((item) => item.removed_at !== null ? <View key={item.id} style={uiStyles.historyRow}>
            <Text style={uiStyles.body}>Removido: {formatPerformanceRow(item)}</Text>
            {canRestore ? <Button
              label="Restaurar"
              secondary
              testID={`history-restore-${item.id}`}
              onPress={() => rpc('restore_performance', { target_id: item.id }, 'Execução restaurada.')}
            /> : null}
          </View> : <View key={item.id} style={uiStyles.historyRow}>
            <Text style={uiStyles.body}>{formatPerformanceRow(item)}</Text>
            {serviceActive ? <>
              {canEdit ? <Button label="Corrigir" secondary testID={`history-edit-${item.id}`} onPress={() => openEdit(item)} /> : null}
              {canRemove ? <Button label="Remover" secondary testID={`history-remove-${item.id}`} onPress={() => rpc('remove_performance', { target_id: item.id }, 'Execução removida.')} /> : null}
              {canMark ? <Button label="Marcar ensaio" secondary testID={`history-rehearsal-${item.id}`} onPress={() => openRehearsal(item)} /> : null}
            </> : null}
          </View>)}

          {rows.length === 0 ? <Text style={uiStyles.body}>Nenhuma execução registrada.</Text> : null}

          {canManage ? <Button
            label={service.removed_at ? 'Restaurar Culto' : 'Remover Culto'}
            secondary
            testID={`history-service-toggle-${service.id}`}
            onPress={() => rpc('set_service_removed', { target_id: service.id, restore: Boolean(service.removed_at) }, service.removed_at ? 'Culto restaurado.' : 'Culto removido.')}
          /> : null}
        </View>;
      })}

      {services.length === 0 ? <Text style={uiStyles.body}>Nenhum Culto registrado ainda.</Text> : null}
      {services.length > 0 && filteredServices.length === 0 ? <Text style={uiStyles.body}>Nenhum Culto com estes filtros.</Text> : null}
    </Card>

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
      {editError ? <Text accessibilityRole="alert" testID="history-edit-error" style={styles.error}>{editError}</Text> : null}
      <Button label="Salvar correção" testID="history-edit-save" onPress={saveEdit} />
      <Button label="Cancelar" secondary onPress={closeEdit} />
    </BottomSheet>

    <BottomSheet visible={rehearsalTarget !== null} onClose={closeRehearsal} title="Marcar para ensaio" testID="history-rehearsal-sheet">
      {rehearsalTarget ? <Text style={uiStyles.body}>{formatPerformanceCode(rehearsalTarget)} · {positionLabels[rehearsalTarget.position]}</Text> : null}
      <Field
        label="Motivo"
        testID="history-rehearsal-reason"
        value={rehearsalReason}
        onChangeText={(text) => { setRehearsalReason(text); setRehearsalError(''); }}
        placeholder="Ex.: andamento lento na 2ª estrofe"
        multiline
      />
      {rehearsalError ? <Text accessibilityRole="alert" testID="history-rehearsal-error" style={styles.error}>{rehearsalError}</Text> : null}
      <Button label="Salvar" testID="history-rehearsal-save" onPress={saveRehearsal} />
      <Button label="Cancelar" secondary onPress={closeRehearsal} />
    </BottomSheet>

    {role === 'admin' ? <Card title="Administração">
      {requests.map((request) => <View key={request.id} style={uiStyles.row}>
        <Text style={uiStyles.body}>Solicitação de {request.user_id.slice(0, 8)}</Text>
        <Button label="Aprovar escrita" onPress={() => rpc('review_write_request', { request_id: request.id, approve: true }, 'Acesso de escrita aprovado.')} />
        <Button label="Recusar" secondary onPress={() => rpc('review_write_request', { request_id: request.id, approve: false }, 'Solicitação recusada.')} />
      </View>)}
      {members.filter((member) => member.user_id !== session?.user.id).map((member) => <View key={member.user_id} style={uiStyles.row}>
        <Text style={uiStyles.body}>{member.display_name} · {member.role}{member.identity_confirmed ? ' · identidade confirmada' : ''}</Text>
        <Button
          label={member.role === 'admin' ? 'Transferir admin para escrita' : member.role === 'write' ? 'Mudar para leitura' : 'Promover a admin'}
          secondary
          onPress={() => rpc('set_member_role', { target_user: member.user_id, new_role: member.role === 'admin' ? 'write' : member.role === 'write' ? 'read' : 'admin' }, 'Papel atualizado.')}
        />
        <Button label="Remover membro" secondary onPress={() => rpc('remove_member', { target_user: member.user_id }, 'Membro removido.')} />
      </View>)}
      {requests.length === 0 && members.length === 0 ? <Text style={uiStyles.body}>Nenhuma pendência de administração.</Text> : null}
    </Card> : null}
  </Page>;
}

const styles = {
  error: { color: '#8a2f2f', fontSize: 14 },
} as const;
