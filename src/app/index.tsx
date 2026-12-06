import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import type { Href } from 'expo-router';
import { useSession } from '@/context/session-context';
import type { Congregation } from '@/context/session-context';
import { initialRoute } from '@/lib/rbac';
import { Button, Card, Field, Heading, Notice, Page } from '@/components/ui-kit';

export default function InicialScreen() {
  const {
    configured,
    ready,
    session,
    membership,
    role,
    message,
    busy,
    startAnonymous,
    sendEmailLink,
    linkEmail,
    discover,
    createCongregation,
    joinCongregation,
    redeemInvitation,
  } = useSession();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [congregationName, setCongregationName] = useState('');
  const [city, setCity] = useState('');
  const [query, setQuery] = useState('');
  const [queryCity, setQueryCity] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [congregations, setCongregations] = useState<Congregation[]>([]);

  if (!configured) {
    return <Page>
      <Heading>Controle de Hinos</Heading>
      <Text style={{ color: '#27352e', fontSize: 15, lineHeight: 22 }}>
        Configure um projeto Supabase e as variáveis EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (ou a chave anon legada EXPO_PUBLIC_SUPABASE_ANON_KEY) para iniciar. As chaves publishable e anon são públicas e apropriadas para o cliente com RLS; nunca use service_role.
      </Text>
      <Text style={{ color: '#64736a', fontSize: 14 }}>Consulte docs/PILOT.md para migrations e validação local.</Text>
    </Page>;
  }

  if (!ready) {
    return <Page><Heading>Controle de Hinos</Heading><ActivityIndicator color="#235a45" /></Page>;
  }

  if (session && membership) return <Redirect href={initialRoute(role) as Href} />;

  return <Page>
    <Heading>Controle de Hinos</Heading>
    <Text style={{ color: '#64736a', fontSize: 14, marginBottom: 4 }}>Registro compartilhado de cultos</Text>
    {message ? <Notice>{message}</Notice> : null}
    {busy ? <ActivityIndicator color="#235a45" /> : null}
    {!session ? <Card title="Acesso">
      <Field label="Seu nome" value={name} onChangeText={setName} />
      <Field label="E-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
      <Button label="Entrar com link de e-mail" onPress={() => void sendEmailLink(email, name)} />
      <Button label="Continuar anonimamente" testID="start-anonymous" secondary onPress={() => void startAnonymous(name)} />
    </Card> : <>
      <Card title="Entrar ou criar">
        {session.user.is_anonymous ? <>
          <Text style={{ color: '#27352e', fontSize: 15, lineHeight: 22 }}>Sessão anônima. Vincule um e-mail para recuperar a conta e para criar uma Comum Congregação.</Text>
          <Field label="E-mail para recuperação" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
          <Button label="Vincular e-mail" onPress={() => void linkEmail(email)} />
        </> : null}
        <Field label="Nome da Comum Congregação" value={congregationName} onChangeText={setCongregationName} />
        <Field label="Cidade" value={city} onChangeText={setCity} />
        <Button label="Criar como primeiro Admin" onPress={() => void createCongregation(congregationName, city, name || 'Admin')} />
        <Field label="Buscar por nome" value={query} onChangeText={setQuery} />
        <Field label="Filtrar por cidade" value={queryCity} onChangeText={setQueryCity} />
        <Button label="Buscar Comuns Congregações" testID="discover-congregations" secondary onPress={() => { void discover(query, queryCity).then(setCongregations); }} />
        {congregations.map((item) => <View key={item.id} style={{ gap: 8, borderTopWidth: 1, borderTopColor: '#e8ece7', paddingTop: 10 }}>
          <Text style={{ color: '#27352e', fontSize: 15, lineHeight: 22 }}>{item.name}{item.city ? ` · ${item.city}` : ''}</Text>
          <Button label="Entrar para leitura" testID={`join-congregation-${item.id}`} secondary onPress={() => void joinCongregation(item.id, name || 'Participante')} />
        </View>)}
        <Field label="Código de convite" value={inviteCode} onChangeText={setInviteCode} autoCapitalize="none" />
        <Button label="Usar convite" secondary onPress={() => void redeemInvitation(inviteCode, name || 'Participante')} />
      </Card>
    </>}
  </Page>;
}
