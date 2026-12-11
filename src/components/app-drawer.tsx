import { useRef, useState, type RefObject } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { HostInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsFocused } from 'expo-router';
import { Drawer, useDrawerStatus } from 'expo-router/drawer';
import type { DrawerContentComponentProps, DrawerHeaderProps } from 'expo-router/drawer';
import { SymbolView } from 'expo-symbols';
import { useCSSVariable } from 'uniwind';
import { useDismissable } from '@/components/overlays/use-dismissable';
import { Text } from '@/components/ui/typography';
import { ExternalLink } from '@/components/external-link';
import { useFocusOutline } from '@/components/kit';
import { InviteSheet } from '@/components/invite-sheet';
import { AccessRequestSheet } from '@/components/access-request-sheet';
import { AccountLinkModal } from '@/components/account-modals';
import { useIdentity, useSessionActions } from '@/context/session-context';
import { useTheme } from '@/context/theme-context';
import { toUserMessage } from '@/data/client';
import { useBreakpoints } from '@/hooks/use-breakpoints';
import { getAccountLinkLabel } from '@/lib/account-recovery';
import { formatDateBR, todayIso } from '@/domain/date';
import { capabilities, drawerItems, roleLabel, type DrawerItemKey } from '@/domain/permissions';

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
  const triggerRef = useRef<HostInstance>(null);

  return (
    <Drawer
      drawerContent={(props) => <AppDrawerContent {...props} triggerRef={triggerRef} />}
      screenOptions={{
        header: (props) => <AppHeader {...props} triggerRef={triggerRef} />,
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

function AppHeader({ navigation, triggerRef }: DrawerHeaderProps & { triggerRef: RefObject<HostInstance | null> }) {
  const { congregationName, loadError, retryLoad } = useIdentity();
  const insets = useSafeAreaInsets();
  // Every drawer screen keeps its header mounted. Only the focused one owns
  // the trigger id/testID so the DOM stays unique and Escape can focus it.
  const focused = useIsFocused();

  return (
    <View
      style={{ paddingTop: insets.top + 8 }}
      className="border-b border-border bg-surface px-5"
    >
      <View className="h-11 flex-row items-center gap-2.5">
        <Pressable
          ref={focused ? triggerRef : undefined}
          nativeID={focused ? triggerId : undefined}
          testID={focused ? 'open-drawer' : undefined}
          accessibilityRole="button"
          accessibilityLabel="Abrir menu"
          onPress={() => navigation.openDrawer()}
          className="h-11 w-11 items-center justify-center active:opacity-60"
        >
          <View className="gap-1">
            <View className="h-[1.5px] w-[18px] bg-text" />
            <View className="h-[1.5px] w-[18px] bg-text" />
            <View className="h-[1.5px] w-[18px] bg-text" />
          </View>
        </Pressable>
        <Text numberOfLines={1} className="flex-1 text-text text-[12px] font-medium uppercase tracking-[2px]">
          {congregationName}
        </Text>
        <Text numberOfLines={1} className="text-textTertiary text-[10px] tracking-[1px]">
          {formatDateBR(todayIso())}
        </Text>
      </View>
      {loadError && focused ? (
        <View className="flex-row items-center gap-2 pb-2">
          <Text numberOfLines={1} className="flex-1 text-[11px] text-danger">{toUserMessage(loadError)}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tentar carregar os dados de novo"
            onPress={() => void retryLoad()}
            className="min-h-8 justify-center px-1 active:opacity-60"
          >
            <Text className="text-[11px] font-semibold text-accent">Tentar de novo</Text>
          </Pressable>
        </View>
      ) : null}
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
      className={`min-h-11 justify-center px-2.5 py-2 active:bg-surfaceMuted ${
        active ? 'bg-accent' : 'bg-transparent'
      }`}
    >
      <Text className={`text-[13px] ${active ? 'font-semibold text-onAccent' : 'text-text'}`}>{label}</Text>
    </Pressable>
  );
}

function DrawerSectionLabel({ children }: { children: string }) {
  return (
    <Text
      accessibilityRole="header"
      className="border-b border-border pb-1.5 text-[8px] font-semibold uppercase tracking-[2px] text-textSecondary"
    >
      {children}
    </Text>
  );
}

function AppDrawerContent({
  navigation,
  state,
  triggerRef,
}: DrawerContentComponentProps & { triggerRef: RefObject<HostInstance | null> }) {
  const {
    session,
    membership,
    role,
    congregationName,
  } = useIdentity();
  const { busy, leaveCongregation } = useSessionActions();
  const { isExpanded } = useBreakpoints();
  const { theme, toggleTheme } = useTheme();
  const drawerStatus = useDrawerStatus();
  const insets = useSafeAreaInsets();
  const focus = useFocusOutline();
  const iconColor = useCSSVariable('--color-text') as string | undefined;
  const [inviteOpen, setInviteOpen] = useState(false);
  const [accessRequestOpen, setAccessRequestOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const panelRef = useRef<HostInstance>(null);

  const items = drawerItems(role);
  const activeRoute = state.routes[state.index]?.name;

  // The overlay drawer traps focus, closes on Escape or outside press and
  // returns focus to the hamburger. Expanded keeps the permanent sidebar.
  useDismissable({
    open: !isExpanded && drawerStatus === 'open',
    onClose: () => navigation.closeDrawer(),
    containerRef: panelRef,
    triggerRef,
    trapFocus: true,
  });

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
      if (!capabilities.canManageMembers(role)) return;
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
    <View ref={panelRef} style={styles.panel} className="bg-surface">
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={{ paddingTop: insets.top + 20 }}>
          <Text className="text-text text-[16px] font-semibold">{congregationName}</Text>
          {membership ? (
            <Text className="text-textSecondary mt-1 text-[8px] uppercase tracking-[1.5px]">
              {`${membership.display_name} · ${roleLabel(membership.role)}`}
            </Text>
          ) : null}
        </View>

        <View className="mt-5 gap-1">
          <DrawerSectionLabel>Principal</DrawerSectionLabel>
          {mainItems.filter((key) => items.includes(key)).map(renderItem)}
        </View>

        <View className="mt-5 gap-1">
          <DrawerSectionLabel>Governança</DrawerSectionLabel>
          {governanceItems.filter((key) => items.includes(key)).map(renderItem)}
        </View>

        <View className="mt-5 gap-1">
          <DrawerSectionLabel>Conta</DrawerSectionLabel>
          {accountItems.filter((key) => items.includes(key)).map(renderItem)}
        </View>

        {busy ? <Text className="text-textSecondary mt-4 text-[13px]">Processando…</Text> : null}
      </ScrollView>

      <View style={{ paddingBottom: insets.bottom + 16 }} className="px-5">
        <Pressable
          testID="drawer-theme-toggle"
          accessibilityRole="button"
          accessibilityLabel={`Tema: ${theme === 'dark' ? 'Escuro' : 'Claro'}`}
          onPress={toggleTheme}
          onFocus={focus.onFocus}
          onBlur={focus.onBlur}
          style={focus.outline}
          className="h-11 flex-row items-center justify-between active:bg-surfaceMuted"
        >
          <Text className="text-textSecondary text-[8px] font-semibold uppercase tracking-[1.5px]">{'Tema '}</Text>
          <View className="flex-row items-center gap-1.5">
            <Text className="text-text text-[8px] font-semibold uppercase tracking-[1.5px]">
              {theme === 'dark' ? 'Escuro' : 'Claro'}
            </Text>
            <SymbolView
              name={theme === 'dark'
                ? { ios: 'moon', android: 'dark_mode', web: 'dark_mode' }
                : { ios: 'sun.max', android: 'light_mode', web: 'light_mode' }}
              size={16}
              tintColor={iconColor}
              accessible={false}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              aria-hidden
            />
          </View>
        </Pressable>
        <View className="h-11 justify-center border-t border-border">
          <ExternalLink href="https://ko-fi.com">
            <Text className="text-textSecondary text-[8px] uppercase tracking-[1.5px]">Apoiar projeto no Ko-fi</Text>
          </ExternalLink>
        </View>
      </View>

      {inviteOpen ? <InviteSheet visible onClose={() => setInviteOpen(false)} /> : null}
      {accessRequestOpen ? <AccessRequestSheet visible onClose={() => setAccessRequestOpen(false)} /> : null}
      {accountOpen ? <AccountLinkModal visible onClose={() => setAccountOpen(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 24 },
});
