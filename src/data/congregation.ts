import { db, runQuery } from './client';
import type { Result } from './client';

export type CongregationSuggestion = { id: string; name: string; city: string | null; score: number };

/** Fuzzy search used by the entry screen suggestions. */
export function searchCongregations(query: string): Promise<Result<CongregationSuggestion[]>> {
  return runQuery(async () => {
    const { data, error } = await db.rpc('search_congregations', { query_text: query });
    return { data: (data ?? []) as CongregationSuggestion[], error };
  });
}

/** Exact name lookup: the congregation id, or null when none has that name. */
export function findCongregationByName(name: string): Promise<Result<string | null>> {
  return runQuery<string | null>(() => db.rpc('find_exact_congregation', { query_text: name }));
}

/**
 * Atomic switch: leaves the current congregation and joins the target in one
 * transaction. Access to the current congregation is lost on success.
 */
export function switchCongregation(targetCongregation: string, memberName = 'Participante'): Promise<Result<void>> {
  return runQuery<void>(() => db.rpc('switch_congregation', {
    target_congregation: targetCongregation,
    member_name: memberName,
  }));
}
