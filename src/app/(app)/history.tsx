import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useSession } from '@/context/session-context';
import type { Performance } from '@/context/session-context';
import type { Position, ServiceType } from '@/lib/domain';
import { positionLabels, positions, serviceLabels, serviceTypes } from '@/lib/domain';
import { supabase } from '@/lib/supabase';
import { Button, Card, Field, Notice, Page, PickerRow, uiStyles } from '@/components/ui-kit';

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

export default function HistoryScreen() {
  const { session, role, services, performances, members, requests, message, busy, run, saveCorrection } = useSession();
  const [serviceDate, setServiceDate] = useState(today());
  const [serviceType, setServiceType] = useState<ServiceType>('official');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [editPosition, setEditPosition] = useState<Position>('silence');

  const canWrite = role === 'write' || role === 'admin';
  const filtered = services.filter((service) => service.service_date === serviceDate && service.service_type === serviceType);

  function rpc(name: string, args: Record<string, unknown>, success: string) {
    if (!supabase) return;
    void run(() => supabase!.rpc(name, args), success);
  }

  function beginCorrection(item: Performance) {
    setEditingId(item.id);
    setEditValue(`${item.kind === 'chorus' ? 'C' : ''}${item.number}`);
    setEditPosition(item.position);
  }

  function submitCorrection() {
    if (!editingId) return;
    void saveCorrection(editingId, editValue, editPosition).then((saved) => {
      if (!saved) return;
      setEditingId(null);
      setEditValue('');
    });
  }

  return <Page>
    {message ? <Notice>{message}</Notice> : null}
    {busy ? <ActivityIndicator color="#235a45" /> : null}

    <Card title="Histórico">
      <Field label="Consultar data" testID="history-date" value={serviceDate} onChangeText={setServiceDate} />
      <PickerRow testIDPrefix="history-service-type" values={serviceTypes.map((value) => [value, serviceLabels[value]] as const)} selected={serviceType} onSelect={(value) => setServiceType(value as ServiceType)} />
      {editingId ? <View style={uiStyles.service}>
        <Text style={uiStyles.serviceTitle}>Corrigir execução</Text>
        <Field label="Hino (ex.: 12) ou Corinho (ex.: C3)" value={editValue} onChangeText={setEditValue} autoCapitalize="characters" />
        <PickerRow values={positions.map((value) => [value, positionLabels[value]] as const)} selected={editPosition} onSelect={(value) => setEditPosition(value as Position)} />
        <Button label="Salvar correção" onPress={submitCorrection} />
        <Button label="Cancelar" secondary onPress={() => { setEditingId(null); setEditValue(''); }} />
      </View> : null}
      {filtered.map((service) => <View key={service.id} style={uiStyles.service}>
        <Text style={uiStyles.serviceTitle}>{serviceLabels[service.service_type]}{service.removed_at ? ' · removido' : ''}</Text>
        {performances.filter((item) => item.service_id === service.id && item.removed_at === null).map((item) => <View key={item.id} style={uiStyles.historyRow}>
          <Text style={uiStyles.body}>{item.ordinal}. {item.kind === 'chorus' ? 'C' : ''}{item.number} · {positionLabels[item.position]}</Text>
          {canWrite && !service.removed_at ? <>
            <Button label="Corrigir" secondary onPress={() => beginCorrection(item)} />
            <Button label="Remover" secondary onPress={() => rpc('remove_performance', { target_id: item.id }, 'Execução removida.')} />
          </> : null}
        </View>)}
        {role === 'admin' && performances.filter((item) => item.service_id === service.id && item.removed_at !== null).map((item) => <View key={item.id} style={uiStyles.historyRow}>
          <Text style={uiStyles.body}>Removido: {item.kind === 'chorus' ? 'C' : ''}{item.number}</Text>
          <Button label="Restaurar" secondary onPress={() => rpc('restore_performance', { target_id: item.id }, 'Execução restaurada.')} />
        </View>)}
        {role === 'admin' ? <Button label={service.removed_at ? 'Restaurar Culto' : 'Remover Culto'} secondary onPress={() => rpc('set_service_removed', { target_id: service.id, restore: Boolean(service.removed_at) }, service.removed_at ? 'Culto restaurado.' : 'Culto removido.')} /> : null}
      </View>)}
      {services.length === 0 ? <Text style={uiStyles.body}>Nenhum Culto registrado ainda.</Text> : null}
      {services.length > 0 && filtered.length === 0 ? <Text style={uiStyles.body}>Nenhum Culto nesta data e tipo.</Text> : null}
    </Card>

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
