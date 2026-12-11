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
    void completeAuthRedirect(url).then((result) => {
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
