import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import type { Href } from 'expo-router';
import * as Linking from 'expo-linking';
import { useSession } from '@/context/session-context';
import { initialRoute } from '@/lib/rbac';
import { extractInviteCode } from '@/lib/invites';
import { supabase } from '@/lib/supabase';
import { Button, Card, Field, Heading, Notice, Page } from '@/components/ui-kit';
import { RedeemInviteModal } from '@/components/redeem-invite-modal';

type CongregationSuggestion = { id: string; name: string; city: string | null; score: number };
type Panel = 'account' | null;

const SEARCH_DEBOUNCE_MS = 200;

export default function InicialScreen() {
  const {
    configured,
    ready,
    session,
    membership,
    role,
    message,
    busy,
    setMessage,
    startAnonymous,
    sendEmailLink,
    joinCongregation,
  } = useSession();
  const params = useLocalSearchParams<{ invite?: string | string[] }>();
  const url = Linking.useURL();
  const [name, setName] = useState('');
  const [congregationQuery, setCongregationQuery] = useState('');
  const [selected, setSelected] = useState<CongregationSuggestion | null>(null);
  const [suggestionsByQuery, setSuggestionsByQuery] = useState<{ query: string; items: CongregationSuggestion[] }>({ query: '', items: [] });
  const [panel, setPanel] = useState<Panel>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const searchSequence = useRef(0);
  const openedInvite = useRef('');

  const inviteParam = Array.isArray(params.invite) ? params.invite[0] : params.invite;
  const inviteFromUrl = extractInviteCode(inviteParam ?? '') || extractInviteCode(url ?? '');

  const currentQuery = congregationQuery.trim();
  const suggestions = currentQuery.length >= 2
    && !(selected && selected.name === congregationQuery)
    && suggestionsByQuery.query === currentQuery
    ? suggestionsByQuery.items
    : [];

  useEffect(() => {
    const query = congregationQuery.trim();
    if (query.length < 2) return;
    const sequence = ++searchSequence.current;
    const timer = setTimeout(() => {
      if (!supabase) return;
      supabase.rpc('search_congregations', { query_text: query }).then(({ data, error }) => {
        if (sequence !== searchSequence.current) return;
        if (error) {
          setSuggestionsByQuery({ query, items: [] });
          setMessage(error.message);
          return;
        }
        setSuggestionsByQuery({ query, items: (data ?? []) as CongregationSuggestion[] });
      });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [congregationQuery, setMessage]);

  useEffect(() => {
    if (!inviteFromUrl || openedInvite.current === inviteFromUrl) return;
    openedInvite.current = inviteFromUrl;
    setInviteOpen(true);
  }, [inviteFromUrl]);

  if (!configured) {
    return <Page>
      <Heading>Controle de Hinos</Heading>
      <Text style={styles.body}>
        Configure um projeto Supabase e as variáveis EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (ou a chave anon legada EXPO_PUBLIC_SUPABASE_ANON_KEY) para iniciar. As chaves publishable e anon são públicas e apropriadas para o cliente com RLS; nunca use service_role.
      </Text>
      <Text style={styles.caption}>Consulte docs/PILOT.md para migrations e validação local.</Text>
    </Page>;
  }

  if (!ready) {
    return <Page><Heading>Controle de Hinos</Heading><ActivityIndicator color="#235a45" /></Page>;
  }

  if (session && membership) return <Redirect href={initialRoute(role) as Href} />;

  function changeCongregation(value: string) {
    setCongregationQuery(value);
    if (selected && value !== selected.name) setSelected(null);
  }

  function selectSuggestion(item: CongregationSuggestion) {
    setSelected(item);
    setCongregationQuery(item.name);
  }

  async function enter() {
    if (!supabase) return;
    const memberName = name.trim();
    const congregationName = congregationQuery.trim();
    if (!memberName || !congregationName) {
      setMessage('Informe seu nome e a Comum Congregação.');
      return;
    }
    setSubmitting(true);
    setMessage('');
    try {
      let congregationId = selected?.id ?? null;
      if (!congregationId) {
        const { data, error } = await supabase.rpc('find_exact_congregation', { query_text: congregationName });
        if (error) throw error;
        congregationId = (data as string | null) ?? null;
      }
      if (!congregationId) {
        router.push({ pathname: '/create-congregation', params: { name: memberName, congregationName } } as unknown as Href);
        return;
      }
      if (!session) {
        const started = await startAnonymous(memberName);
        if (!started) return;
      }
      await joinCongregation(congregationId, memberName);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível concluir. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  }

  return <Page>
    <View style={styles.form}>
      <Heading>Controle de Hinos</Heading>
      {message ? <Notice>{message}</Notice> : null}
      <Field
        label="Nome"
        testID="initial-name-input"
        value={name}
        onChangeText={setName}
        autoCapitalize="words"
        textContentType="name"
      />
      <Field
        label="Comum Congregação"
        testID="initial-congregation-input"
        value={congregationQuery}
        onChangeText={changeCongregation}
        autoCapitalize="words"
        autoCorrect={false}
      />
      {suggestions.length ? <View style={styles.suggestions}>
        {suggestions.map((item) => <Pressable
          key={item.id}
          testID={`congregation-suggestion-${item.id}`}
          accessibilityRole="button"
          onPress={() => selectSuggestion(item)}
          style={styles.suggestion}
        >
          <Text style={styles.suggestionName}>{item.name}</Text>
          {item.city ? <Text style={styles.suggestionCity}>{item.city}</Text> : null}
        </Pressable>)}
      </View> : null}
      <Button label="Entrar" testID="initial-enter-button" onPress={() => void enter()} />
      {submitting || busy ? <ActivityIndicator color="#235a45" /> : null}
      <View style={styles.links}>
        <Pressable testID="initial-have-account" accessibilityRole="button" onPress={() => setPanel(panel === 'account' ? null : 'account')}>
          <Text style={styles.link}>Já tenho conta</Text>
        </Pressable>
        <Pressable testID="initial-invite" accessibilityRole="button" onPress={() => setInviteOpen(true)}>
          <Text style={styles.link}>Entrar com convite</Text>
        </Pressable>
      </View>
      {panel === 'account' ? <Card title="Já tenho conta">
        <Field label="E-mail" testID="initial-account-email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" textContentType="emailAddress" />
        <Button label="Enviar link de acesso" testID="initial-account-submit" onPress={() => void sendEmailLink(email, name.trim() || 'Participante')} />
        <Button label="Fechar" secondary onPress={() => setPanel(null)} />
      </Card> : null}
    </View>
    {inviteOpen ? <RedeemInviteModal
      visible
      initialCode={inviteFromUrl}
      initialName={name}
      onClose={() => setInviteOpen(false)}
    /> : null}
  </Page>;
}

const styles = StyleSheet.create({
  form: { gap: 12, marginTop: 96 },
  body: { color: '#27352e', fontSize: 15, lineHeight: 22 },
  caption: { color: '#64736a', fontSize: 14 },
  suggestions: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#e0e5de', overflow: 'hidden' },
  suggestion: { paddingHorizontal: 14, paddingVertical: 11, borderTopWidth: 1, borderTopColor: '#eef1ed', gap: 2 },
  suggestionName: { color: '#183d30', fontSize: 15, fontWeight: '600' },
  suggestionCity: { color: '#64736a', fontSize: 13 },
  links: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4, marginTop: 4 },
  link: { color: '#235a45', fontSize: 13, fontWeight: '600' },
});
