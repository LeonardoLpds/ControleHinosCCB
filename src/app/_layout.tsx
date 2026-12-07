import '../global.css';
import { DarkTheme, DefaultTheme, Redirect, Stack, ThemeProvider, usePathname } from 'expo-router';
import type { Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';
import { SessionProvider, useSession } from '@/context/session-context';
import { resolveAccess } from '@/lib/rbac';

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const colorScheme = useColorScheme();
  const { ready, role } = useSession();
  const pathname = usePathname();
  const redirect = ready ? resolveAccess(role, pathname) : null;

  if (redirect) return <Redirect href={redirect as Href} />;

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack screenOptions={{ headerShown: false }} />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  useEffect(() => { void SplashScreen.hideAsync(); }, []);
  return (
    <SessionProvider>
      <RootNavigator />
    </SessionProvider>
  );
}
