import '../global.css';
import { Archivo_500Medium } from '@expo-google-fonts/archivo/500Medium';
import { Archivo_700Bold } from '@expo-google-fonts/archivo/700Bold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { SpaceGrotesk_400Regular } from '@expo-google-fonts/space-grotesk/400Regular';
import { SpaceGrotesk_500Medium } from '@expo-google-fonts/space-grotesk/500Medium';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Redirect, Stack, ThemeProvider as NavigationThemeProvider, usePathname } from 'expo-router';
import type { Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { SessionProvider, useIdentity } from '@/context/session-context';
import { ThemeProvider, useTheme } from '@/context/theme-context';
import { resolveAccess } from '@/domain/permissions';

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { theme } = useTheme();
  const { ready, role } = useIdentity();
  const pathname = usePathname();
  const redirect = ready ? resolveAccess(role, pathname) : null;

  if (redirect) return <Redirect href={redirect as Href} />;

  return (
    <NavigationThemeProvider value={theme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack screenOptions={{ headerShown: false }} />
    </NavigationThemeProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts([
    {
      fontFamily: 'Inter',
      fontDefinitions: [
        { path: Inter_400Regular, weight: 400 },
        { path: Inter_500Medium, weight: 500 },
        { path: Inter_600SemiBold, weight: 600 },
      ],
    },
    {
      fontFamily: 'SpaceGrotesk',
      fontDefinitions: [
        { path: SpaceGrotesk_400Regular, weight: 400 },
        { path: SpaceGrotesk_500Medium, weight: 500 },
      ],
    },
    {
      fontFamily: 'Archivo',
      fontDefinitions: [
        { path: Archivo_500Medium, weight: 500 },
        { path: Archivo_700Bold, weight: 700 },
      ],
    },
  ]);

  useEffect(() => {
    if (fontsLoaded || fontError) void SplashScreen.hideAsync();
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <ThemeProvider>
      <SessionProvider>
        <RootNavigator />
      </SessionProvider>
    </ThemeProvider>
  );
}
