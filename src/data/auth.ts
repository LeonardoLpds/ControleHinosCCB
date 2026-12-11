import { db, isSupabaseConfigured, toAppError } from './client';
import type { Result } from './client';

export type AuthRedirect = {
  code?: string;
  accessToken?: string;
  refreshToken?: string;
};

/**
 * Reads the credentials out of the URL returned by the auth flow. Pure: no
 * network, no Supabase client. The query carries the PKCE `code`; the
 * fragment carries the implicit-flow tokens. Tokens are also accepted in the
 * query because some providers return them there. A URL with nothing to read
 * (including a malformed one) yields an empty object.
 */
export function parseAuthRedirect(url: string): AuthRedirect {
  const hashIndex = url.indexOf('#');
  const queryIndex = url.indexOf('?');
  const fragment = hashIndex >= 0 ? url.slice(hashIndex + 1) : '';
  const queryEnd = hashIndex >= 0 ? hashIndex : url.length;
  const query = queryIndex >= 0 && queryIndex < queryEnd ? url.slice(queryIndex + 1, queryEnd) : '';
  const fragmentParams = new URLSearchParams(fragment);
  const queryParams = new URLSearchParams(query);

  const code = queryParams.get('code') ?? undefined;
  const accessToken = fragmentParams.get('access_token') ?? queryParams.get('access_token') ?? undefined;
  const refreshToken = fragmentParams.get('refresh_token') ?? queryParams.get('refresh_token') ?? undefined;

  return {
    ...(code ? { code } : {}),
    ...(accessToken ? { accessToken } : {}),
    ...(refreshToken ? { refreshToken } : {}),
  };
}

/**
 * Completes the auth redirect, whichever credentials the URL carried.
 * `code` wins over tokens, matching the flow Supabase starts.
 */
export async function completeAuthRedirect(url: string): Promise<Result<void>> {
  if (!isSupabaseConfigured) {
    return { ok: false, error: { code: 'not_configured', message: 'Supabase não configurado.' } };
  }
  const { code, accessToken, refreshToken } = parseAuthRedirect(url);
  try {
    if (code) {
      const { error } = await db.auth.exchangeCodeForSession(code);
      if (error) return { ok: false, error: toAppError(error) };
      return { ok: true, value: undefined };
    }
    if (accessToken && refreshToken) {
      const { error } = await db.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
      if (error) return { ok: false, error: toAppError(error) };
      return { ok: true, value: undefined };
    }
    return { ok: false, error: { code: 'auth', message: 'O link de confirmação não contém uma sessão válida.' } };
  } catch (error) {
    return { ok: false, error: toAppError(error) };
  }
}
