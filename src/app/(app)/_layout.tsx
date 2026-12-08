import { Redirect } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AppDrawer } from '@/components/app-drawer';
import { Text } from '@/components/ui/typography';
import { useSession } from '@/context/session-context';

export default function AppLayout() {
  const { ready, session, membership } = useSession();

  if (!ready) {
    return <View style={styles.loading} className="bg-bg"><ActivityIndicator colorClassName="text-accent" /><Text className="text-textSecondary text-[15px]">Carregando…</Text></View>;
  }

  if (!session || !membership) return <Redirect href="/" />;

  return <AppDrawer />;
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
});
