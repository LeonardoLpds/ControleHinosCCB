import { Redirect } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AppDrawer } from '@/components/app-drawer';
import { Page } from '@/components/kit';
import { SessionLoadError } from '@/components/session-load-error';
import { Text } from '@/components/ui/typography';
import { useIdentity } from '@/context/session-context';
import { useRouteFocus } from '@/features/navigation/use-route-focus';

export default function AppLayout() {
  const { ready, session, membership, loadError } = useIdentity();
  useRouteFocus();

  if (!ready) {
    if (loadError) {
      return (
        <Page width="home" center edges={['top', 'bottom']}>
          <SessionLoadError />
        </Page>
      );
    }
    return <View style={styles.loading} className="bg-bg"><ActivityIndicator colorClassName="text-accent" /><Text className="text-textSecondary text-[15px]">Carregando…</Text></View>;
  }

  if (!session || !membership) return <Redirect href="/" />;

  return <AppDrawer />;
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
});
