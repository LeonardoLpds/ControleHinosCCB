import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
// Both keys are public client keys embedded in the bundle. Prefer the
// publishable key and keep the legacy anon key for existing local setups.
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const clientKey = publishableKey || anonKey;

export const isSupabaseConfigured = Boolean(url && clientKey);
export const supabase = isSupabaseConfigured
  ? createClient(url!, clientKey!, {
      auth: {
        storage: Platform.OS === 'web' ? undefined : AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: Platform.OS === 'web',
      },
    })
  : null;
