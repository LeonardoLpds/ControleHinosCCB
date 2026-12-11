import { Redirect } from 'expo-router';
import type { Href } from 'expo-router';
import { useIdentity } from '@/context/session-context';
import { capabilities } from '@/domain/permissions';
import { LaunchScreen } from '@/features/service/LaunchScreen';

export default function LaunchRoute() {
  const { role } = useIdentity();
  if (!capabilities.canWrite(role)) return <Redirect href={'/(app)/history' as Href} />;
  return <LaunchScreen />;
}
