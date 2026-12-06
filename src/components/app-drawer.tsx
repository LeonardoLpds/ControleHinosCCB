import { useState } from 'react';
import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { useSession } from '@/context/session-context';
import { drawerItems, roleLabel, type DrawerItemKey } from '@/lib/rbac';
import { Button, Field, Notice, PickerRow } from '@/components/ui-kit';

const mainItems: DrawerItemKey[] = ['launch', 'history', 'rehearsal', 'analytics'];
const governanceItems: DrawerItemKey[] = ['invite', 'request-access'];
const accountItems: DrawerItemKey[] = ['account', 'leave'];

type Panel = 'main' | 'invite' | 'request' | 'account';

export function AppDrawer({ children }: { children: ReactNode }) {
  const {
    session,
    membership,
    role,
    congregationName,
    message,
    busy,
    leaveCongregation,
    requestWritingAccess,
    issueInvitation,
    linkEmail,
  } = useSession();
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<Panel>('main');
  const [inviteRole, setInviteRole] = useState<'read' | 'write'>('write');
  const [issuedCode, setIssuedCode] = useState('');
  const [email, setEmail] = useState('');

  const items = drawerItems(role);
  const close = () => { setOpen(false); setPanel('main'); };
  const go = (href: string) => { close(); router.replace(href as Href); };

  const labels: Record<DrawerItemKey, string> = {
    launch: '🎹  Lançar Hinos (Culto)',
    history: '📜  Histórico de Cultos',
    rehearsal: '🎼  Ensaio Mensal',
    analytics: '📊  Analítica (Em breve)',
    invite: '🎟️  Gerar Convite',
    'request-access': '🙋  Solicitar Acesso',
    account: session?.user.email ? '🔗  Vincular Conta' : '🔗  Criar Conta',
    leave: '🚪  Sair da Comum',
  };

  const hrefs: Partial<Record<DrawerItemKey, string>> = {
    launch: '/(app)/launch',
    history: '/(app)/history',
    rehearsal: '/(app)/rehearsal',
    analytics: '/(app)/analytics',
  };

  const testIDs: Partial<Record<DrawerItemKey, string>> = {
    launch: 'drawer-launch',
    history: 'drawer-history',
    rehearsal: 'drawer-rehearsal',
    analytics: 'drawer-analytics',
    invite: 'drawer-invite',
    'request-access': 'request-writing-access',
    account: 'drawer-account',
    leave: 'drawer-leave',
  };

  function onItemPress(key: DrawerItemKey) {
    if (key === 'invite') {
      setPanel('invite');
      return;
    }
    if (key === 'request-access') {
      if (role === 'read') {
        close();
        void requestWritingAccess();
      } else {
        setPanel('request');
      }
      return;
    }
    if (key === 'account') {
      setEmail(session?.user.email ?? '');
      setPanel('account');
      return;
    }
    if (key === 'leave') {
      close();
      void leaveCongregation();
      return;
    }
    const href = hrefs[key];
    if (href) go(href);
  }

  function renderItem(key: DrawerItemKey) {
    return (
      <Pressable
        key={key}
        testID={testIDs[key]}
        accessibilityRole="button"
        onPress={() => onItemPress(key)}
        style={styles.item}
      >
        <Text style={styles.itemText}>{labels[key]}</Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.shell}>
      <View style={styles.header}>
        <Pressable
          testID="open-drawer"
          accessibilityRole="button"
          accessibilityLabel="Abrir menu"
          onPress={() => setOpen(true)}
          style={styles.menuButton}
        >
          <Text style={styles.menuIcon}>☰</Text>
        </Pressable>
        <View style={styles.headerText}>
          <Text numberOfLines={1} style={styles.headerTitle}>{congregationName}</Text>
          {membership ? <Text numberOfLines={1} style={styles.headerSubtitle}>{`${membership.display_name} · ${roleLabel(membership.role)}`}</Text> : null}
        </View>
      </View>
      <View style={styles.body}>{children}</View>

      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.overlay}>
          <Pressable testID="close-drawer" accessibilityRole="button" accessibilityLabel="Fechar menu" onPress={close} style={styles.backdrop} />
          <View style={styles.panel}>
            <ScrollView contentContainerStyle={styles.panelContent} keyboardShouldPersistTaps="handled">
              <View style={styles.panelHeader}>
                <Text style={styles.panelTitle}>{congregationName}</Text>
                {membership ? <Text style={styles.panelSubtitle}>{`${membership.display_name} · ${roleLabel(membership.role)}`}</Text> : null}
              </View>

              {message ? <Notice>{message}</Notice> : null}

              {panel === 'main' ? (
                <>
                  <View style={styles.group}>{mainItems.filter((key) => items.includes(key)).map(renderItem)}</View>
                  <View style={styles.group}>{governanceItems.filter((key) => items.includes(key)).map(renderItem)}</View>
                  <View style={styles.group}>{accountItems.filter((key) => items.includes(key)).map(renderItem)}</View>
                </>
              ) : null}

              {panel === 'invite' ? (
                <View style={styles.group}>
                  <Text style={styles.panelTitle}>Gerar Convite</Text>
                  <PickerRow
                    testIDPrefix="drawer-invite-role"
                    values={([['read', 'Leitura'], ['write', 'Escrita']] as const)}
                    selected={inviteRole}
                    onSelect={(value) => setInviteRole(value as 'read' | 'write')}
                  />
                  <Button
                    label="Gerar convite (48 horas)"
                    testID="drawer-generate-invite"
                    onPress={() => { void issueInvitation(inviteRole).then((code) => { if (code) setIssuedCode(code); }); }}
                  />
                  {issuedCode ? <Text selectable style={styles.code}>{issuedCode}</Text> : null}
                  <Button label="Voltar" secondary onPress={() => setPanel('main')} />
                </View>
              ) : null}

              {panel === 'request' ? (
                <View style={styles.group}>
                  <Text style={styles.panelTitle}>Solicitar Acesso</Text>
                  <Text style={styles.panelText}>Você já possui acesso de escrita. Peça acesso de admin a um administrador da Comum Congregação.</Text>
                  <Button label="Voltar" secondary onPress={() => setPanel('main')} />
                </View>
              ) : null}

              {panel === 'account' ? (
                <View style={styles.group}>
                  <Text style={styles.panelTitle}>{session?.user.email ? 'Vincular Conta' : 'Criar Conta'}</Text>
                  <Text style={styles.panelText}>Vincule um e-mail para recuperar sua conta e manter seu histórico.</Text>
                  <Field label="E-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
                  <Button label={session?.user.email ? 'Vincular e-mail' : 'Criar conta com e-mail'} testID="drawer-account-link" onPress={() => { void linkEmail(email); }} />
                  <Button label="Voltar" secondary onPress={() => setPanel('main')} />
                </View>
              ) : null}

              {busy ? <Text style={styles.panelText}>Processando…</Text> : null}
            </ScrollView>
            <View style={styles.footer}>
              <Text style={styles.footerText}>☕ Apoiar projeto no Ko-fi</Text>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: '#f7f7f2' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e0e5de' },
  menuButton: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#edf3ee' },
  menuIcon: { fontSize: 22, color: '#235a45' },
  headerText: { flex: 1 },
  headerTitle: { color: '#183d30', fontSize: 16, fontWeight: '700' },
  headerSubtitle: { color: '#64736a', fontSize: 13, marginTop: 2 },
  body: { flex: 1 },
  overlay: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end', backgroundColor: 'rgba(15,32,25,0.45)' },
  backdrop: { flex: 1 },
  panel: { width: '86%', maxWidth: 340, backgroundColor: '#fff', height: '100%' },
  panelContent: { padding: 20, gap: 16 },
  panelHeader: { borderBottomWidth: 1, borderBottomColor: '#e8ece7', paddingBottom: 14, gap: 4 },
  panelTitle: { color: '#183d30', fontSize: 20, fontWeight: '800' },
  panelSubtitle: { color: '#64736a', fontSize: 14 },
  panelText: { color: '#27352e', fontSize: 15, lineHeight: 22 },
  group: { gap: 8 },
  item: { minHeight: 46, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, backgroundColor: '#f6f9f5' },
  itemText: { color: '#235a45', fontSize: 15, fontWeight: '600' },
  code: { fontSize: 16, letterSpacing: 1, padding: 12, backgroundColor: '#f3f6f2', color: '#183d30' },
  footer: { borderTopWidth: 1, borderTopColor: '#e8ece7', padding: 16 },
  footerText: { color: '#64736a', fontSize: 13, textAlign: 'center' },
});
