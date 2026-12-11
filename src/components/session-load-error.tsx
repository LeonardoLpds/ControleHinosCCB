import { useState } from 'react';
import { Button, Notice } from '@/components/kit';
import { useIdentity } from '@/context/session-context';
import { toUserMessage } from '@/data/client';

/**
 * Recovery UI for a failed session load: the reason plus a retry, shown where
 * a screen would otherwise render empty. It never renders empty collections.
 */
export function SessionLoadError() {
  const { loadError, retryLoad } = useIdentity();
  const [retrying, setRetrying] = useState(false);

  if (!loadError) return null;

  const retry = () => {
    setRetrying(true);
    void retryLoad().finally(() => setRetrying(false));
  };

  return (
    <>
      <Notice variant="danger" testID="session-load-error">{toUserMessage(loadError)}</Notice>
      <Button
        label={retrying ? 'Tentando…' : 'Tentar de novo'}
        variant="secondary"
        onPress={retry}
        disabled={retrying}
        testID="session-load-retry"
      />
    </>
  );
}
