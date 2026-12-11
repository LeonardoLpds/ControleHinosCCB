import type { AppError } from './client';
import { toAppError } from './client';

/** The `{ data, error }` shape every Supabase query resolves to. */
export type QueryOutcome<T> = { data: T | null; error?: unknown };

export type LoadOutcome<T extends readonly unknown[]> =
  | { data: { [K in keyof T]: T[K] | null } }
  | { error: AppError };

/**
 * Turns the queries a session load depends on into one decision.
 *
 * Any failed query wins over the data: a partial response must never be
 * mistaken for an empty one, so the caller shows the error instead of
 * replacing its collections with empty lists. The data branch only exists
 * when every query resolved without an error.
 */
export function decideLoadOutcome<T extends readonly unknown[]>(
  results: { [K in keyof T]: QueryOutcome<T[K]> },
): LoadOutcome<T> {
  for (const result of results) {
    if (result.error) return { error: toAppError(result.error) };
  }
  return { data: results.map((result) => result.data) as { [K in keyof T]: T[K] | null } };
}
