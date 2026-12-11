import { db, toAppError } from './client';
import type { Result } from './client';

export type AuthRedirect = {
  code?: string;
  accessToken?: string;
  refreshToken?: string;
};

/** Completes the auth redirect, whichever credentials the URL carried. */
export async function completeAuthRedirect({ code, accessToken, refreshToken }: AuthRedirect): Promise<Result<void>> {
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
