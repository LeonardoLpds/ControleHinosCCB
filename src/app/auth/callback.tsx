import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router } from 'expo-router';
import * as Linking from 'expo-linking';
import { Text } from '@/components/ui/typography';
import { Notice, Page } from '@/components/kit';
import { isSupabaseConfigured } from '@/data/client';
import { completeAuthRedirect } from '@/data/auth';

export default function AuthCallback() {
  const url = Linking.useURL();
  const [error, setError] = useState('');

  useEffect(() => {
    if (!url || !isSupabaseConfigured) return;
    const parsed = Linking.parse(url);
    const params = new URLSearchParams(parsed.path?.includes('#') ? parsed.path.split('#')[1] : '');
    const fragment = url.includes('#') ? url.slice(url.indexOf('#') + 1) : '';
    const tokens = new URLSearchParams(fragment);
    const accessToken = tokens.get('access_token') ?? params.get('access_token') ?? parsed.queryParams?.access_token;
    const refreshToken = tokens.get('refresh_token') ?? params.get('refresh_token') ?? parsed.queryParams?.refresh_token;
    const code = parsed.queryParams?.code;
    void completeAuthRedirect({
      code: typeof code === 'string' ? code : undefined,
      accessToken: typeof accessToken === 'string' ? accessToken : undefined,
      refreshToken: typeof refreshToken === 'string' ? refreshToken : undefined,
    }).then((result) => {
      if (!result.ok) setError(result.error.message);
      else router.replace('/');
    });
  }, [url]);

  return <Page width="form" edges={['top', 'bottom']}>
    <View className="flex-grow items-center justify-center gap-3">
      {error
        ? <Notice variant="danger" testID="auth-callback-error">{error}</Notice>
        : <>
          <ActivityIndicator colorClassName="text-accent" />
          <Text className="text-[16px] text-center text-text">Confirmando acesso…</Text>
        </>}
    </View>
  </Page>;
}
