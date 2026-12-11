import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Text } from '@/components/ui/typography';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import type { Href } from 'expo-router';
import * as Linking from 'expo-linking';
import { useIdentity, useSessionActions } from '@/context/session-context';
import { initialRoute } from '@/domain/permissions';
import { extractInviteCode } from '@/lib/invites';
import { claimInvite, getProcessedInvite, subscribeInviteMemory } from '@/data/invites';
import { findCongregationByName, searchCongregations } from '@/data/congregation';
import type { CongregationSuggestion } from '@/data/congregation';
import { Button, ListRow, Notice, Page, TextField } from '@/components/kit';
import { HomeTitle } from '@/components/home-title';
import { SessionLoadError } from '@/components/session-load-error';
import { RedeemInviteModal } from '@/components/redeem-invite-modal';
import { SignInModal } from '@/components/account-modals';

type Panel = 'account' | null;

const SEARCH_DEBOUNCE_MS = 200;

const keywordStyle = { color: '#5D6675', borderBottomWidth: 1, borderBottomColor: '#D3D8E1' } as const;

export default function InicialScreen() {
  const { configured, ready, session, membership, role, loadError } = useIdentity();
  const { message, busy, setMessage, startAnonymous, joinCongregation } = useSessionActions();
  const params = useLocalSearchParams<{ invite?: string | string[] }>();
  const url = Linking.useURL();
  const [name, setName] = useState('');
  const [congregationQuery, setCongregationQuery] = useState('');
  const [selected, setSelected] = useState<CongregationSuggestion | null>(null);
  const [suggestionsByQuery, setSuggestionsByQuery] = useState<{ query: string; items: CongregationSuggestion[] }>({ query: '', items: [] });
  const [panel, setPanel] = useState<Panel>(null);
  const [manualInviteOpen, setManualInviteOpen] = useState(false);
  const [dismissedInvite, setDismissedInvite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const searchSequence = useRef(0);
  const processedInvite = useSyncExternalStore(subscribeInviteMemory, getProcessedInvite, getProcessedInvite);

  const inviteParam = Array.isArray(params.invite) ? params.invite[0] : params.invite;
  const inviteFromUrl = extractInviteCode(inviteParam ?? '') || extractInviteCode(url ?? '');
  const deepLinkInviteOpen = Boolean(inviteFromUrl)
    && processedInvite === inviteFromUrl
    && dismissedInvite !== inviteFromUrl;
  const inviteOpen = manualInviteOpen || deepLinkInviteOpen;
  const inviteAutoAccept = deepLinkInviteOpen && !manualInviteOpen;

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
      if (!configured) return;
      void searchCongregations(query).then((result) => {
        if (sequence !== searchSequence.current) return;
        if (!result.ok) {
          setSuggestionsByQuery({ query, items: [] });
          setMessage(result.error.message);
          return;
        }
        setSuggestionsByQuery({ query, items: result.value });
      });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [congregationQuery, configured, setMessage]);

  useEffect(() => {
    if (inviteFromUrl) claimInvite(inviteFromUrl);
  }, [inviteFromUrl]);

  if (!configured) {
    return <Page width="home" center edges={['top', 'bottom']}>
      <HomeTitle />
      <Text className="text-[15px] leading-[22px] text-text">
        Configure um projeto Supabase e as variáveis EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (ou a chave anon legada EXPO_PUBLIC_SUPABASE_ANON_KEY) para iniciar. As chaves publishable e anon são públicas e apropriadas para o cliente com RLS; nunca use service_role.
      </Text>
      <Text className="text-[14px] text-textSecondary">Consulte docs/PILOT.md para migrations e validação local.</Text>
    </Page>;
  }

  if (!ready) {
    return <Page width="home" center edges={['top', 'bottom']}>
      <HomeTitle />
      {loadError ? <SessionLoadError /> : <ActivityIndicator colorClassName="text-accent" />}
    </Page>;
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
    const memberName = name.trim();
    const congregationName = congregationQuery.trim();
    if (!memberName || !congregationName) {
      setMessage('Informe seu nome e a Comum Congregação.');
      return;
    }
    let congregationId = selected?.id ?? null;
    if (!congregationId) {
      setSubmitting(true);
      const found = await findCongregationByName(congregationName);
      setSubmitting(false);
      if (!found.ok) {
        setMessage(found.error.message);
        return;
      }
      congregationId = found.value;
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
  }

  return <Page width="home" center edges={['top', 'bottom']}>
    <HomeTitle />
    {message ? <Notice>{message}</Notice> : null}
    <View className="items-center gap-1">
      <Text className="text-[28px] font-medium tracking-[-1px] text-text">A paz de Deus.</Text>
      <View className="flex-row flex-wrap items-baseline justify-center">
        <Text className="text-[11px] text-textSecondary">Entre na sua </Text>
        <Text className="text-[11px]" style={keywordStyle}>Comum Congregação</Text>
        <Text className="text-[11px] text-textSecondary">.</Text>
      </View>
    </View>
    <View className="w-full max-w-[300px] self-center gap-3">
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
      <View className="mt-1 flex-row justify-center gap-5">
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
          onPress={() => setManualInviteOpen(true)}
        />
      </View>
    </View>
    {panel === 'account' ? <SignInModal visible onClose={() => setPanel(null)} /> : null}
    {inviteOpen ? <RedeemInviteModal
      visible
      autoAccept={inviteAutoAccept}
      initialCode={inviteFromUrl}
      initialName={name}
      onClose={() => {
        setManualInviteOpen(false);
        setDismissedInvite(inviteFromUrl);
      }}
    /> : null}
  </Page>;
}
