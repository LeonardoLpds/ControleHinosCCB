import { Redirect, Stack } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { AppDrawer } from '@/components/app-drawer';
import { useSession } from '@/context/session-context';

export default function AppLayout() {
  const { ready, session, membership } = useSession();

  if (!ready) {
    return <View style={styles.loading}><ActivityIndicator color="#235a45" /><Text style={styles.loadingText}>Carregando…</Text></View>;
  }

  if (!session || !membership) return <Redirect href="/" />;

  return (
    <AppDrawer>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#f7f7f2' } }} />
    </AppDrawer>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: '#f7f7f2' },
  loadingText: { color: '#64736a', fontSize: 15 },
});
