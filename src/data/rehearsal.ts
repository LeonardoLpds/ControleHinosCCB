import type { SongKind } from '../domain/song';
import type { RehearsalItem } from '../lib/rehearsal';
import { db, runQuery } from './client';
import type { Result } from './client';

export function listRehearsalItems(congregationId: string): Promise<Result<RehearsalItem[]>> {
  return runQuery(async () => {
    const { data, error } = await db
      .from('rehearsal_items')
      .select('*')
      .eq('congregation_id', congregationId)
      .order('created_at', { ascending: false });
    return { data: (data ?? []) as RehearsalItem[], error };
  });
}

export function markForRehearsal(
  kind: SongKind,
  number: number,
  reason: string,
  performanceId: string | null = null,
): Promise<Result<string>> {
  return runQuery<string>(() => db.rpc('mark_for_rehearsal', {
    song_kind: kind,
    song_number: number,
    item_reason: reason,
    target_performance: performanceId,
  }));
}

export function resolveRehearsalItem(id: string): Promise<Result<void>> {
  return runQuery<void>(() => db.rpc('resolve_rehearsal_item', { item_id: id }));
}

export function reopenRehearsalItem(id: string): Promise<Result<void>> {
  return runQuery<void>(() => db.rpc('reopen_rehearsal_item', { item_id: id }));
}
