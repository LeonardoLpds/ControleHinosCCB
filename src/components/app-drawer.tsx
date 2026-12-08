import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsFocused } from 'expo-router';
import { Drawer, useDrawerStatus } from 'expo-router/drawer';
import type { DrawerContentComponentProps, DrawerHeaderProps } from 'expo-router/drawer';
import { useCSSVariable } from 'uniwind';
import { Text } from '@/components/ui/typography';
import { ExternalLink } from '@/components/external-link';
import { SectionLabel, useFocusOutline } from '@/components/kit';
import { InviteSheet } from '@/components/invite-sheet';
import { AccessRequestSheet } from '@/components/access-request-sheet';
import { AccountLinkModal } from '@/components/account-modals';
import { useSession } from '@/context/session-context';
import { useTheme } from '@/context/theme-context';
import { useBreakpoints } from '@/hooks/use-breakpoints';
import { getAccountLinkLabel } from '@/lib/account-recovery';
import { drawerItems, isAdmin, roleLabel, type DrawerItemKey } from '@/lib/rbac';

const triggerId = 'drawer-trigger';

const mainItems: DrawerItemKey[] = ['launch', 'history', 'rehearsal', 'analytics'];
const governanceItems: DrawerItemKey[] = ['invite', 'members', 'request-access'];
const accountItems: DrawerItemKey[] = ['account', 'leave'];

const routeNames: Partial<Record<DrawerItemKey, 'launch' | 'history' | 'rehearsal' | 'analytics' | 'members'>> = {
  launch: 'launch',
  history: 'history',
  rehearsal: 'rehearsal',
  analytics: 'analytics',
  members: 'members',
};

const testIDs: Record<DrawerItemKey, string> = {
  launch: 'drawer-launch',
  history: 'drawer-history',
  rehearsal: 'drawer-rehearsal',
  analytics: 'drawer-analytics',
  invite: 'drawer-invite',
  members: 'drawer-members',
  'request-access': 'drawer-request-access',
  account: 'drawer-account',
  leave: 'drawer-leave',
};

/**
 * Authenticated navigation. The drawer sits on the left, overlays the content
 * on compact/medium widths and stays permanent from the expanded breakpoint.
 */
export function AppDrawer() {
  const { isExpanded, width } = useBreakpoints();
  const backgroundColor = useCSSVariable('--color-bg') as string | undefined;
  const drawerBackground = useCSSVariable('--color-surface') as string | undefined;
  const overlayColor = useCSSVariable('--color-scrim') as string | undefined;

  return (
    <Drawer
      drawerContent={(props) => <AppDrawerContent {...props} />}
      screenOptions={{
        header: (props) => <AppHeader {...props} />,
        drawerPosition: 'left',
        drawerType: isExpanded ? 'permanent' : 'front',
        drawerStyle: {
          // Expanded keeps the spec's persistent 240 sidebar. Below it, the
          // overlay uses 86% of the screen capped at 320; before hydration the
          // width is unknown, so use a neutral fallback both layouts tolerate.
          width: isExpanded ? 240 : width > 0 ? Math.min(width * 0.86, 320) : 300,
          backgroundColor: drawerBackground,
        },
        overlayColor,
        sceneStyle: { backgroundColor },
        // Swipe-to-open comes from react-native-gesture-handler and works on
        // Android/iOS. react-native-drawer-layout does not support swipe on
        // web, so on web the hamburger is the only way to open the drawer.
      }}
    >
      <Drawer.Screen name="launch" options={{ title: 'Lançar Hinos (Culto)' }} />
      <Drawer.Screen name="history" options={{ title: 'Histórico de Cultos' }} />
      <Drawer.Screen name="rehearsal" options={{ title: 'Ensaio Mensal' }} />
      <Drawer.Screen name="analytics" options={{ title: 'Analítica (Em breve)' }} />
      <Drawer.Screen name="members" options={{ title: 'Membros' }} />
    </Drawer>
  );
}

function AppHeader({ navigation }: DrawerHeaderProps) {
  const { congregationName } = useSession();
  const insets = useSafeAreaInsets();
  // Every drawer screen keeps its header mounted. Only the focused one owns
  // the trigger id/testID so the DOM stays unique and Escape can focus it.
  const focused = useIsFocused();

  return (
    <View
      style={{ paddingTop: insets.top + 10 }}
      className="flex-row items-center gap-3 border-b border-border bg-surface px-4 pb-3"
    >
      <Pressable
        nativeID={focused ? triggerId : undefined}
        testID={focused ? 'open-drawer' : undefined}
        accessibilityRole="button"
        accessibilityLabel="Abrir menu"
        onPress={() => navigation.openDrawer()}
        className="h-11 w-11 items-center justify-center rounded-control bg-accentSoft active:bg-surfaceMuted"
      >
        <Text className="text-accent text-[22px]">☰</Text>
      </Pressable>
      <View className="flex-1">
        <Text numberOfLines={1} className="text-text text-[16px] font-bold">{congregationName}</Text>
      </View>
    </View>
  );
}

function DrawerLink({
  label,
  testID,
  active = false,
  onPress,
  role = 'link',
}: {
  label: string;
  testID: string;
  active?: boolean;
  onPress: () => void;
  role?: 'link' | 'button';
}) {
  const focus = useFocusOutline();

  return (
    <Pressable
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={active ? { selected: true } : undefined}
      onPress={onPress}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      style={focus.outline}
      className={`min-h-11 justify-center rounded-control px-3 py-2 active:bg-surfaceMuted ${
        active ? 'bg-accentSoft' : 'bg-transparent'
      }`}
    >
      <Text className={`text-[15px] ${active ? 'font-semibold text-accent' : 'text-text'}`}>{label}</Text>
    </Pressable>
  );
}

function AppDrawerContent({ navigation, state }: DrawerContentComponentProps) {
  const {
    session,
    membership,
    role,
    congregationName,
    busy,
    leaveCongregation,
  } = useSession();
  const { isExpanded } = useBreakpoints();
  const { theme, toggleTheme } = useTheme();
  const drawerStatus = useDrawerStatus();
  const insets = useSafeAreaInsets();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [accessRequestOpen, setAccessRequestOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  const items = drawerItems(role);
  const activeRoute = state.routes[state.index]?.name;

  // The drawer does not document a focus trap, so web keyboard handling is
  // ours: Escape closes the overlay drawer and returns focus to the trigger.
  useEffect(() => {
    if (Platform.OS !== 'web' || isExpanded || drawerStatus !== 'open') return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      navigation.closeDrawer();
      document.getElementById(triggerId)?.focus();
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [drawerStatus, isExpanded, navigation]);

  const close = () => {
    if (!isExpanded) navigation.closeDrawer();
  };

  const labels: Record<DrawerItemKey, string> = {
    launch: 'Lançar Hinos (Culto)',
    history: 'Histórico de Cultos',
    rehearsal: 'Ensaio Mensal',
    analytics: 'Analítica (Em breve)',
    invite: 'Gerar Convite',
    members: 'Gerenciar Membros e Solicitações',
    'request-access': 'Solicitar Acesso',
    account: getAccountLinkLabel(Boolean(session?.user.email), Boolean(session?.user.is_anonymous)),
    leave: 'Sair da Comum Congregação',
  };

  function onItemPress(key: DrawerItemKey) {
    if (key === 'invite') {
      if (!isAdmin(role)) return;
      close();
      setInviteOpen(true);
      return;
    }
    if (key === 'request-access') {
      close();
      setAccessRequestOpen(true);
      return;
    }
    if (key === 'account') {
      close();
      setAccountOpen(true);
      return;
    }
    if (key === 'leave') {
      void leaveCongregation().then((left) => { if (left) close(); });
      return;
    }
    const route = routeNames[key];
    if (route) {
      navigation.navigate(route);
      close();
    }
  }

  function renderItem(key: DrawerItemKey) {
    return (
      <DrawerLink
        key={key}
        testID={testIDs[key]}
        label={labels[key]}
        active={routeNames[key] === activeRoute}
        onPress={() => onItemPress(key)}
        role={routeNames[key] ? 'link' : 'button'}
      />
    );
  }

  return (
    <View style={styles.panel} className="bg-surface">
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={{ paddingTop: insets.top + 20 }}>
          <Text className="text-text text-[20px] font-extrabold">{congregationName}</Text>
          {membership ? (
            <Text className="text-textSecondary mt-1 text-[14px]">
              {`${membership.display_name} · ${roleLabel(membership.role)}`}
            </Text>
          ) : null}
        </View>

        <View className="mt-6 gap-1">
          <SectionLabel>Principal</SectionLabel>
          {mainItems.filter((key) => items.includes(key)).map(renderItem)}
        </View>

        <View className="mt-4 gap-1">
          <SectionLabel>Governança</SectionLabel>
          {governanceItems.filter((key) => items.includes(key)).map(renderItem)}
        </View>

        <View className="mt-4 gap-1">
          <SectionLabel>Conta</SectionLabel>
          {accountItems.filter((key) => items.includes(key)).map(renderItem)}
          <DrawerLink
            testID="drawer-theme-toggle"
            label={theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
            onPress={toggleTheme}
            role="button"
          />
        </View>

        {busy ? <Text className="text-textSecondary mt-4 text-[13px]">Processando…</Text> : null}
      </ScrollView>

      <View
        style={{ paddingBottom: insets.bottom + 16 }}
        className="gap-1 border-t border-border px-4 pt-4"
      >
        <ExternalLink href="https://ko-fi.com">
          <Text className="text-accent text-[14px] underline">Apoiar projeto no Ko-fi</Text>
        </ExternalLink>
      </View>

      {inviteOpen ? <InviteSheet visible onClose={() => setInviteOpen(false)} /> : null}
      {accessRequestOpen ? <AccessRequestSheet visible onClose={() => setAccessRequestOpen(false)} /> : null}
      {accountOpen ? <AccountLinkModal visible onClose={() => setAccountOpen(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1 },
  content: { paddingHorizontal: 16, paddingBottom: 24 },
});
