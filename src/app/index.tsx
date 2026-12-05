import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { parseSong, positionLabels, positions, serviceLabels, serviceTypes } from '@/lib/domain';
import type { Position, ServiceType } from '@/lib/domain';
import { createPerformanceSubmission, invokePerformanceSubmission } from '@/lib/performance-submission';
import type { PerformanceSubmission } from '@/lib/performance-submission';

type Membership = { congregation_id: string; role: 'read' | 'write' | 'admin'; display_name: string };
type Congregation = { id: string; name: string; city: string };
type Service = { id: string; service_date: string; service_type: ServiceType; removed_at: string | null };
type Performance = { id: string; service_id: string; kind: 'hymn' | 'chorus'; number: number; position: Position; ordinal: number; removed_at: string | null; created_by: string };
type Member = { user_id: string; display_name: string; role: string; identity_confirmed: boolean };
type WriteRequest = { id: string; user_id: string; status: string };

const today = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; };
const newKey = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
  const random = Math.floor(Math.random() * 16);
  return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
});

export default function HomeScreen() {
  const [session, setSession] = useState<Session | null>(null);
  const [membership, setMembership] = useState<Membership | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [performances, setPerformances] = useState<Performance[]>([]);
  const [congregations, setCongregations] = useState<Congregation[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [requests, setRequests] = useState<WriteRequest[]>([]);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [congregationName, setCongregationName] = useState('');
  const [city, setCity] = useState('');
  const [query, setQuery] = useState('');
  const [queryCity, setQueryCity] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [issuedCode, setIssuedCode] = useState('');
  const [inviteRole, setInviteRole] = useState<'read' | 'write'>('write');
  const [serviceDate, setServiceDate] = useState(today());
  const [serviceType, setServiceType] = useState<ServiceType>('official');
  const [position, setPosition] = useState<Position>('silence');
  const [songInput, setSongInput] = useState('');
  const [draft, setDraft] = useState<PerformanceSubmission | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const role = membership?.role ?? 'read';
  const currentService = useMemo(() => services.find((service) => service.service_date === serviceDate && service.service_type === serviceType && !service.removed_at), [services, serviceDate, serviceType]);
  const canWrite = role === 'write' || role === 'admin';

  const load = useCallback(async () => {
    if (!supabase || !session) return;
    const { data: member } = await supabase.from('memberships').select('congregation_id,role,display_name').eq('user_id', session.user.id).maybeSingle();
    setMembership(member as Membership | null);
    if (!member) return;
    const cid = member.congregation_id;
    const [serviceResult, memberResult, requestResult] = await Promise.all([
      supabase.from('services').select('id,service_date,service_type,removed_at').eq('congregation_id', cid).order('service_date', { ascending: false }).limit(100),
      role === 'admin' ? supabase.rpc('list_members') : Promise.resolve({ data: [] }),
      role === 'admin' ? supabase.from('write_requests').select('id,user_id,status').eq('congregation_id', cid).eq('status', 'pending') : Promise.resolve({ data: [] }),
    ]);
    setServices((serviceResult.data ?? []) as Service[]);
    setMembers((memberResult.data ?? []) as Member[]);
    setRequests((requestResult.data ?? []) as WriteRequest[]);
    if (serviceResult.data?.length) {
      const ids = serviceResult.data.map((service) => service.id);
      const { data } = await supabase.from('performances').select('id,service_id,kind,number,position,ordinal,removed_at,created_by').in('service_id', ids).order('ordinal');
      setPerformances((data ?? []) as Performance[]);
    } else setPerformances([]);
  }, [session, role]);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: auth } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => auth.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const congregationId = membership?.congregation_id;
  const memberUserId = session?.user.id;
  useEffect(() => {
    if (!congregationId || !memberUserId || !supabase) return;
    const channel = supabase.channel(`congregation:${congregationId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'performances' }, () => { void load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'services', filter: `congregation_id=eq.${congregationId}` }, () => { void load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'memberships', filter: `congregation_id=eq.${congregationId}` }, () => { void load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'write_requests', filter: `congregation_id=eq.${congregationId}` }, () => { void load(); })
      .subscribe();
    return () => { void supabase?.removeChannel(channel); };
  }, [congregationId, memberUserId, load]);

  async function run(action: () => PromiseLike<unknown>, success: string) {
    if (!supabase) return;
    setBusy(true); setMessage('');
    try {
      const result = await action() as { error?: { message: string }; data?: unknown };
      if (result?.error) throw result.error;
      setMessage(success); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Não foi possível concluir. Tente novamente.'); }
    finally { setBusy(false); }
  }

  async function startAnonymous() {
    if (!supabase) return;
    await run(async () => { const result = await supabase!.auth.signInAnonymously({ options: { data: { display_name: name || 'Participante' } } }); if (result.error) throw result.error; setSession(result.data.session); return result; }, 'Sessão anônima iniciada.');
  }
  async function sendEmailLink() {
    if (!supabase || !email.includes('@')) return setMessage('Informe um e-mail válido.');
    const redirect = Platform.OS === 'web' ? window.location.origin : Linking.createURL('auth/callback');
    await run(() => supabase!.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: redirect, data: { display_name: name || 'Participante' } } }), 'Link de acesso enviado. Confirme o e-mail para criar ou recuperar a conta.');
  }
  async function linkEmail() {
    if (!supabase || !session) return;
    const redirect = Platform.OS === 'web' ? window.location.origin : Linking.createURL('auth/callback');
    await run(() => supabase!.auth.updateUser({ email: email.trim() }, { emailRedirectTo: redirect }), 'Confirme o e-mail enviado para vincular sua conta.');
  }
  async function discover() {
    if (!supabase) return;
    let search = supabase.from('congregations').select('id,name,city');
    if (query.trim()) search = search.ilike('name', `%${query.trim()}%`);
    if (queryCity.trim()) search = search.ilike('city', `%${queryCity.trim()}%`);
    const { data, error } = await search.limit(25);
    if (error) setMessage(error.message); else setCongregations((data ?? []) as Congregation[]);
  }
  async function createCongregation() {
    if (!supabase) return;
    const { error } = await supabase.rpc('create_congregation', { congregation_name: congregationName, congregation_city: city, member_name: name || 'Admin' });
    if (error) return setMessage(error.message);
    setMessage('Comum Congregação criada.');
    await load();
  }
  async function appendSong(submission: PerformanceSubmission) {
    if (!parseSong(submission.value)) { setMessage('Use um Hino de 1 a 480 ou Corinho no formato C1 a C6.'); return false; }
    if (!supabase) return false;
    setBusy(true); setMessage('');
    try {
      const { error } = await invokePerformanceSubmission(submission, (args) => supabase!.rpc('append_performance', args));
      if (error) throw error;
    } catch (error) {
      setBusy(false); setDraft(submission);
      setMessage(`Falha ao salvar. O rascunho foi mantido: ${error instanceof Error ? error.message : 'erro de conexão'}`);
      return false;
    }
    setBusy(false);
    setSongInput(''); setDraft(null);
    const nextIndex = Math.min(positions.indexOf(submission.position) + 1, positions.length - 1);
    setPosition(positions[nextIndex]); setMessage('Execução registrada.'); await load(); return true;
  }
  async function saveCorrection(item: Performance) {
    const parsed = parseSong(songInput);
    if (!parsed) return setMessage('Use um Hino de 1 a 480 ou Corinho no formato C1 a C6.');
    await run(() => supabase!.rpc('update_performance', { target_id: item.id, song_kind: parsed.kind, song_number: parsed.number, liturgical_position: position }), 'Execução corrigida.');
    setEditing(null); setSongInput('');
  }

  if (!isSupabaseConfigured || !supabase) return <Page><Heading>Controle de Hinos</Heading><Text style={styles.body}>Configure um projeto Supabase e as variáveis EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (ou a chave anon legada EXPO_PUBLIC_SUPABASE_ANON_KEY) para iniciar. As chaves publishable e anon são públicas e apropriadas para o cliente com RLS; nunca use service_role.</Text><Text style={styles.caption}>Consulte docs/PILOT.md para migrations e validação local.</Text></Page>;

  return <Page>
    <Heading>Controle de Hinos</Heading>
    <Text style={styles.caption}>Registro compartilhado de cultos</Text>
    {message ? <Text accessibilityRole="alert" style={styles.message}>{message}</Text> : null}
    {busy ? <ActivityIndicator color="#235a45" /> : null}
    {!session ? <Card title="Acesso">
      <Field label="Seu nome" value={name} onChangeText={setName} />
      <Field label="E-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
      <Button label="Entrar com link de e-mail" onPress={() => void sendEmailLink()} />
      <Button label="Continuar anonimamente" testID="start-anonymous" secondary onPress={() => void startAnonymous()} />
    </Card> : !membership ? <>
      <Card title="Entrar ou criar">
        {session.user.is_anonymous ? <><Text style={styles.body}>Sessão anônima. Vincule um e-mail para recuperar a conta e para criar uma Comum Congregação.</Text><Field label="E-mail para recuperação" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" /><Button label="Vincular e-mail" onPress={() => void linkEmail()} /></> : null}
        <Field label="Nome da Comum Congregação" value={congregationName} onChangeText={setCongregationName} />
        <Field label="Cidade" value={city} onChangeText={setCity} />
        <Button label="Criar como primeiro Admin" onPress={() => void createCongregation()} />
        <Field label="Buscar por nome" value={query} onChangeText={setQuery} />
        <Field label="Filtrar por cidade" value={queryCity} onChangeText={setQueryCity} />
        <Button label="Buscar Comuns Congregações" testID="discover-congregations" secondary onPress={() => void discover()} />
        {congregations.map((item) => <View key={item.id} style={styles.row}><Text style={styles.body}>{item.name} · {item.city}</Text><Button label="Entrar para leitura" testID={`join-congregation-${item.id}`} secondary onPress={() => void run(() => supabase!.rpc('join_congregation', { target_congregation: item.id, member_name: name || 'Participante' }), 'Entrada confirmada com acesso de leitura.')} /></View>)}
        <Field label="Código de convite" value={inviteCode} onChangeText={setInviteCode} autoCapitalize="none" />
        <Button label="Usar convite" secondary onPress={() => void run(() => supabase!.rpc('redeem_invitation', { invite_code: inviteCode.trim(), member_name: name || 'Participante' }), 'Convite aceito.')} />
      </Card>
    </> : <>
      <Card title={`${membership.display_name} · ${role === 'admin' ? 'Admin' : role === 'write' ? 'Escrita' : 'Leitura'}`}>
        <Button label="Sair da Comum Congregação" secondary onPress={() => void run(() => supabase!.rpc('leave_congregation'), 'Você saiu da Comum Congregação.')} />
        {session.user.is_anonymous ? <><Field label="E-mail para recuperação" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" /><Button label="Vincular e-mail" secondary onPress={() => void linkEmail()} /></> : null}
        {role === 'read' ? <Button label="Solicitar acesso de escrita" testID="request-writing-access" onPress={() => void run(() => supabase!.rpc('request_writing_access'), 'Solicitação enviada ao Admin.')} /> : null}
      </Card>
      {canWrite ? <Card title="Registrar Execução">
        <Field label="Data (AAAA-MM-DD)" testID="service-date" value={serviceDate} onChangeText={setServiceDate} />
        <PickerRow testIDPrefix="service-type" values={serviceTypes.map((value) => [value, serviceLabels[value]] as const)} selected={serviceType} onSelect={(value) => setServiceType(value as ServiceType)} />
        <PickerRow testIDPrefix="position" values={positions.map((value) => [value, positionLabels[value]] as const)} selected={position} onSelect={(value) => setPosition(value as Position)} />
        <Field label="Hino (ex.: 12) ou Corinho (ex.: C3)" testID="song-input" value={songInput} onChangeText={setSongInput} autoCapitalize="characters" editable={!draft} />
        {draft ? <Text style={styles.message}>Rascunho pendente: {draft.value} · {serviceLabels[draft.serviceType]} em {draft.serviceDate} · {positionLabels[draft.position]}</Text> : null}
        {!draft ? <Button label={editing ? 'Salvar correção' : currentService ? 'Confirmar Execução' : 'Criar Culto e confirmar'} testID="submit-performance" onPress={() => { const item = performances.find((row) => row.id === editing); if (item) void saveCorrection(item); else void appendSong(createPerformanceSubmission(songInput, newKey(), { serviceDate, serviceType, position })); }} /> : null}
        {draft ? <Button label="Tentar novamente" testID="retry-performance" secondary onPress={() => void appendSong(draft)} /> : null}
      </Card> : null}
      {role === 'admin' ? <Card title="Administração">
        <PickerRow values={([['read', 'Leitura'], ['write', 'Escrita']] as const)} selected={inviteRole} onSelect={(value) => setInviteRole(value as 'read' | 'write')} />
        <Button label={`Gerar convite de ${inviteRole === 'write' ? 'escrita' : 'leitura'} (48 horas)`} onPress={async () => { const { data, error } = await supabase!.rpc('issue_invitation', { invite_role: inviteRole }); setIssuedCode(data ?? ''); setMessage(error?.message ?? 'Convite gerado. Compartilhe o código.'); }} />
        {issuedCode ? <Text selectable style={styles.code}>{issuedCode}</Text> : null}
        {requests.map((request) => <View key={request.id} style={styles.row}><Text style={styles.body}>Solicitação de {request.user_id.slice(0, 8)}</Text><Button label="Aprovar escrita" onPress={() => void run(() => supabase!.rpc('review_write_request', { request_id: request.id, approve: true }), 'Acesso de escrita aprovado.')} /><Button label="Recusar" secondary onPress={() => void run(() => supabase!.rpc('review_write_request', { request_id: request.id, approve: false }), 'Solicitação recusada.')} /></View>)}
        {members.filter((member) => member.user_id !== session.user.id).map((member) => <View key={member.user_id} style={styles.row}><Text style={styles.body}>{member.display_name} · {member.role}{member.identity_confirmed ? ' · identidade confirmada' : ''}</Text><Button label={member.role === 'admin' ? 'Transferir admin para escrita' : member.role === 'write' ? 'Mudar para leitura' : 'Promover a admin'} secondary onPress={() => void run(() => supabase!.rpc('set_member_role', { target_user: member.user_id, new_role: member.role === 'admin' ? 'write' : member.role === 'write' ? 'read' : 'admin' }), 'Papel atualizado.')} /><Button label="Remover membro" secondary onPress={() => void run(() => supabase!.rpc('remove_member', { target_user: member.user_id }), 'Membro removido.')} /></View>)}
      </Card> : null}
      <Card title="Histórico">
        <Field label="Consultar data" testID="history-date" value={serviceDate} onChangeText={setServiceDate} />
        <PickerRow testIDPrefix="history-service-type" values={serviceTypes.map((value) => [value, serviceLabels[value]] as const)} selected={serviceType} onSelect={(value) => setServiceType(value as ServiceType)} />
        {services.filter((service) => service.service_date === serviceDate && service.service_type === serviceType).map((service) => <View key={service.id} style={styles.service}>
          <Text style={styles.serviceTitle}>{serviceLabels[service.service_type]}{service.removed_at ? ' · removido' : ''}</Text>
          {performances.filter((item) => item.service_id === service.id && item.removed_at === null).map((item) => <View key={item.id} style={styles.historyRow}><Text style={styles.body}>{item.ordinal}. {item.kind === 'chorus' ? 'C' : ''}{item.number} · {positionLabels[item.position]}</Text>{canWrite && !service.removed_at ? <><Button label="Corrigir" secondary onPress={() => { setEditing(item.id); setSongInput(`${item.kind === 'chorus' ? 'C' : ''}${item.number}`); setPosition(item.position); setServiceType(service.service_type); setServiceDate(service.service_date); }} /><Button label="Remover" secondary onPress={() => void run(() => supabase!.rpc('remove_performance', { target_id: item.id }), 'Execução removida.')} /></> : null}</View>)}
          {role === 'admin' && performances.filter((item) => item.service_id === service.id && item.removed_at !== null).map((item) => <View key={item.id} style={styles.historyRow}><Text style={styles.body}>Removido: {item.kind === 'chorus' ? 'C' : ''}{item.number}</Text><Button label="Restaurar" secondary onPress={() => void run(() => supabase!.rpc('restore_performance', { target_id: item.id }), 'Execução restaurada.')} /></View>)}
          {role === 'admin' ? <Button label={service.removed_at ? 'Restaurar Culto' : 'Remover Culto'} secondary onPress={() => void run(() => supabase!.rpc('set_service_removed', { target_id: service.id, restore: Boolean(service.removed_at) }), service.removed_at ? 'Culto restaurado.' : 'Culto removido.')} /> : null}
        </View>)}
        {services.length === 0 ? <Text style={styles.body}>Nenhum Culto registrado ainda.</Text> : null}
      </Card>
    </>}
  </Page>;
}

function Page({ children }: { children: React.ReactNode }) { return <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled"><View style={styles.content}>{children}</View></ScrollView>; }
function Heading({ children }: { children: React.ReactNode }) { return <Text style={styles.heading}>{children}</Text>; }
function Card({ title, children }: { title: string; children: React.ReactNode }) { return <View style={styles.card}><Text style={styles.cardTitle}>{title}</Text>{children}</View>; }
function Field(props: React.ComponentProps<typeof TextInput> & { label: string }) { const { label, ...input } = props; return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput {...input} style={styles.input} placeholderTextColor="#748078" /></View>; }
function Button({ label, onPress, secondary = false, testID }: { label: string; onPress: () => void; secondary?: boolean; testID?: string }) { return <Pressable testID={testID} accessibilityRole="button" onPress={onPress} style={[styles.button, secondary && styles.buttonSecondary]}><Text style={[styles.buttonText, secondary && styles.buttonSecondaryText]}>{label}</Text></Pressable>; }
function PickerRow({ values, selected, onSelect, testIDPrefix }: { values: readonly (readonly [string, string])[]; selected: string; onSelect: (value: string) => void; testIDPrefix?: string }) { return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.picker}>{values.map(([value, label]) => <Pressable key={value} testID={testIDPrefix ? `${testIDPrefix}-${value}` : undefined} onPress={() => onSelect(value)} style={[styles.chip, selected === value && styles.chipSelected]}><Text style={[styles.chipText, selected === value && styles.chipTextSelected]}>{label}</Text></Pressable>)}</ScrollView>; }

const styles = StyleSheet.create({ page: { flexGrow: 1, backgroundColor: '#f7f7f2', padding: 20, paddingTop: 44 }, content: { width: '100%', maxWidth: 720, alignSelf: 'center', gap: 12 }, heading: { color: '#183d30', fontSize: 30, fontWeight: '800' }, caption: { color: '#64736a', fontSize: 14, marginBottom: 4 }, body: { color: '#27352e', fontSize: 15, lineHeight: 22 }, message: { color: '#183d30', padding: 12, backgroundColor: '#e1eee5', borderRadius: 10 }, card: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: '#e0e5de', padding: 16, gap: 12 }, cardTitle: { color: '#183d30', fontSize: 18, fontWeight: '700' }, field: { gap: 6 }, label: { color: '#55655b', fontSize: 13, fontWeight: '600' }, input: { backgroundColor: '#f8faf7', borderWidth: 1, borderColor: '#d7dfd6', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, color: '#18231d', fontSize: 16 }, button: { minHeight: 46, borderRadius: 11, backgroundColor: '#235a45', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10 }, buttonSecondary: { backgroundColor: '#edf3ee', borderWidth: 1, borderColor: '#d2dfd4' }, buttonText: { color: '#fff', fontSize: 14, fontWeight: '700', textAlign: 'center' }, buttonSecondaryText: { color: '#235a45' }, picker: { flexGrow: 0 }, chip: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 20, borderWidth: 1, borderColor: '#ccd8ce', marginRight: 7 }, chipSelected: { backgroundColor: '#235a45', borderColor: '#235a45' }, chipText: { color: '#30483b', fontSize: 13 }, chipTextSelected: { color: '#fff' }, row: { gap: 8, borderTopWidth: 1, borderTopColor: '#e8ece7', paddingTop: 10 }, service: { borderTopWidth: 1, borderTopColor: '#e6ebe5', paddingTop: 10, gap: 8 }, serviceTitle: { color: '#235a45', fontWeight: '700', fontSize: 16 }, historyRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }, code: { fontSize: 16, letterSpacing: 1, padding: 12, backgroundColor: '#f3f6f2', color: '#183d30' } });
