import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
// Both keys are public client keys embedded in the bundle. Prefer the
// publishable key and keep the legacy anon key for existing local setups.
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const clientKey = publishableKey || anonKey;

/** Single source of truth for whether the Supabase client can be created. */
export const isSupabaseConfigured = Boolean(url && clientKey);

export type AppError = { code: string; message: string; cause?: unknown };

export type Result<T> = { ok: true; value: T } | { ok: false; error: AppError };

function makeAppError(code: string, message: string, cause?: unknown): AppError {
  return Object.assign(new Error(message), { code, ...(cause === undefined ? {} : { cause }) });
}

let client: SupabaseClient | null = null;

/**
 * The Supabase client, created on first use. Never throws at import time:
 * an unconfigured environment only fails when a caller actually needs it.
 */
export function getDb(): SupabaseClient {
  if (!url || !clientKey) {
    throw makeAppError(
      'not_configured',
      'Supabase não configurado. Defina EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (ou a chave anon legada EXPO_PUBLIC_SUPABASE_ANON_KEY).',
    );
  }
  client ??= createClient(url, clientKey, {
    auth: {
      storage: Platform.OS === 'web' ? undefined : AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: Platform.OS === 'web',
    },
  });
  return client;
}

/**
 * Non-nullable client facade. Every property access resolves through
 * `getDb()`, so callers never branch on a null client.
 */
export const db: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, property) {
    const resolved = getDb();
    const value = Reflect.get(resolved, property);
    return typeof value === 'function' ? value.bind(resolved) : value;
  },
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isAppError(value: unknown): value is AppError {
  return isRecord(value) && typeof value.code === 'string' && typeof value.message === 'string';
}

function isPostgrestError(value: unknown): value is { code: string; message: string; details: string; hint: string } {
  return isRecord(value)
    && typeof value.message === 'string'
    && typeof value.details === 'string'
    && typeof value.hint === 'string';
}

/** The `{ data, error }` shape every Supabase query resolves to. */
export type QueryResponse = { data: unknown; error: unknown };

/**
 * Runs a Supabase query lazily and normalizes the outcome into a `Result`.
 * The query runs inside the boundary, so a synchronous client failure (for
 * example an unconfigured environment) also becomes an `AppError`.
 */
export async function runQuery<T>(query: () => PromiseLike<QueryResponse>): Promise<Result<T>> {
  try {
    const { data, error } = await query();
    if (error) return { ok: false, error: toAppError(error) };
    return { ok: true, value: data as T };
  } catch (error) {
    return { ok: false, error: toAppError(error) };
  }
}

/** Normalizes anything thrown by the data layer into an `AppError`. */
export function toAppError(error: unknown): AppError {
  if (isPostgrestError(error)) {
    return { code: 'database', message: error.message, cause: error };
  }
  if (isAppError(error)) return error;
  if (error instanceof Error) {
    const network = /network request failed|failed to fetch|network error/i.test(error.message);
    return { code: network ? 'network' : 'unknown', message: error.message, cause: error };
  }
  if (typeof error === 'string') {
    return { code: 'unknown', message: error, cause: error };
  }
  return { code: 'unknown', message: 'Não foi possível concluir. Tente novamente.', cause: error };
}

const userMessages: Record<string, string> = {
  not_configured: 'Supabase não configurado. Verifique as variáveis EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY.',
  network: 'Sem conexão. Verifique sua internet e tente novamente.',
};

/** Human-readable message for an `AppError`. */
export function toUserMessage(error: AppError): string {
  return userMessages[error.code] ?? error.message ?? 'Não foi possível concluir. Tente novamente.';
}
