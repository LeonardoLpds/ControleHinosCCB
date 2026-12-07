import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/typography';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import type { Href } from 'expo-router';
import * as Linking from 'expo-linking';
import { useSession } from '@/context/session-context';
import { initialRoute } from '@/lib/rbac';
import { extractInviteCode } from '@/lib/invites';
import { supabase } from '@/lib/supabase';
import { Button, ListRow, Notice, TextField } from '@/components/kit';
import { useBreakpoints } from '@/hooks/use-breakpoints';
import { pageGutters } from '@/lib/layout';
import { RedeemInviteModal } from '@/components/redeem-invite-modal';
import { SignInModal } from '@/components/account-modals';

type CongregationSuggestion = { id: string; name: string; city: string | null; score: number };
type Panel = 'account' | null;

const SEARCH_DEBOUNCE_MS = 200;
const HOME_CONTENT_WIDTH = 400;

/**
 * Home shell: a vertically centered column capped at 400, with the responsive
 * gutters from the shared breakpoint scale. It is not `Page` because the home
 * column centers instead of growing from the top.
 */
function HomeFrame({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { breakpoint } = useBreakpoints();
  const gutter = pageGutters[breakpoint];

  return (
    <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        className="flex-1 bg-bg"
        contentContainerClassName="flex-grow bg-bg"
        contentContainerStyle={{
          paddingTop: gutter + insets.top,
          paddingBottom: gutter + insets.bottom,
          paddingHorizontal: gutter,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="flex-grow justify-center">
          <View className="w-full self-center gap-3" style={{ maxWidth: HOME_CONTENT_WIDTH }}>
            {children}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function HomeTitle() {
  return <Text accessibilityRole="header" className="text-[28px] font-semibold text-text">Controle de Hinos</Text>;
}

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
  const [inviteAutoAccept, setInviteAutoAccept] = useState(false);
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
    setInviteAutoAccept(true);
    setInviteOpen(true);
  }, [inviteFromUrl]);

  if (!configured) {
    return <HomeFrame>
      <HomeTitle />
      <Text className="text-[15px] leading-[22px] text-text">
        Configure um projeto Supabase e as variáveis EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (ou a chave anon legada EXPO_PUBLIC_SUPABASE_ANON_KEY) para iniciar. As chaves publishable e anon são públicas e apropriadas para o cliente com RLS; nunca use service_role.
      </Text>
      <Text className="text-[14px] text-textSecondary">Consulte docs/PILOT.md para migrations e validação local.</Text>
    </HomeFrame>;
  }

  if (!ready) {
    return <HomeFrame><HomeTitle /><ActivityIndicator colorClassName="text-accent" /></HomeFrame>;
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

  return <HomeFrame>
    <HomeTitle />
    {message ? <Notice>{message}</Notice> : null}
    <TextField
      label="Nome"
      testID="initial-name-input"
      value={name}
      onChangeText={setName}
      autoCapitalize="words"
      textContentType="name"
    />
    <TextField
      label="Comum Congregação"
      testID="initial-congregation-input"
      value={congregationQuery}
      onChangeText={changeCongregation}
      autoCapitalize="words"
      autoCorrect={false}
    />
    {suggestions.length ? <View testID="congregation-suggestions">
      {suggestions.map((item, index) => <ListRow
        key={item.id}
        testID={`congregation-suggestion-${item.id}`}
        title={item.name}
        subtitle={item.city ?? undefined}
        divider={index > 0}
        onPress={() => selectSuggestion(item)}
      />)}
    </View> : null}
    <Button label="Entrar" testID="initial-enter-button" onPress={() => void enter()} />
    {submitting || busy ? <ActivityIndicator colorClassName="text-accent" /> : null}
    <View className="mt-1 flex-row justify-between">
      <Button
        label="Já tenho conta"
        variant="text"
        testID="initial-have-account"
        onPress={() => setPanel(panel === 'account' ? null : 'account')}
      />
      <Button
        label="Entrar com convite"
        variant="text"
        testID="initial-invite"
        onPress={() => { setInviteAutoAccept(false); setInviteOpen(true); }}
      />
    </View>
    {panel === 'account' ? <SignInModal visible onClose={() => setPanel(null)} /> : null}
    {inviteOpen ? <RedeemInviteModal
      visible
      autoAccept={inviteAutoAccept}
      initialCode={inviteFromUrl}
      initialName={name}
      onClose={() => setInviteOpen(false)}
    /> : null}
  </HomeFrame>;
}
