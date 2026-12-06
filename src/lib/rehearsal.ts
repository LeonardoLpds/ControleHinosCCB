import { formatSongCode } from './domain';
import type { ServiceType, SongKind } from './domain';

export type RehearsalStatus = 'pending' | 'done';

export type RehearsalService = {
  id: string;
  service_date: string;
  service_type: ServiceType;
  removed_at: string | null;
};

export type RehearsalPerformance = {
  id: string;
  service_id: string;
  kind: SongKind;
  number: number;
  ordinal: number;
  removed_at: string | null;
};

export type RehearsalItem = {
  id: string;
  congregation_id: string;
  performance_id: string | null;
  kind: SongKind;
  number: number;
  reason: string;
  status: RehearsalStatus;
  created_by: string;
  done_by: string | null;
  done_at: string | null;
  created_at: string;
};

export function formatRehearsalBadge(kind: SongKind, number: number): string {
  return formatSongCode(kind, number);
}

/**
 * Last performance still visible for the selected service context. Removed
 * performances and removed services never surface in the rehearsal shortcut.
 */
export function getLastServicePerformance(
  services: readonly RehearsalService[],
  performances: readonly RehearsalPerformance[],
  criteria: { serviceDate: string; serviceType: ServiceType },
): RehearsalPerformance | null {
  const serviceIds = new Set(
    services
      .filter((service) =>
        service.removed_at === null
        && service.service_date === criteria.serviceDate
        && service.service_type === criteria.serviceType)
      .map((service) => service.id),
  );
  if (serviceIds.size === 0) return null;

  const candidates = performances
    .filter((performance) => performance.removed_at === null && serviceIds.has(performance.service_id))
    .sort((left, right) => left.ordinal - right.ordinal);
  return candidates.length > 0 ? candidates[candidates.length - 1] : null;
}

/** Splits the list into the two screen sections, newest first. */
export function splitRehearsalItems(items: readonly RehearsalItem[]): {
  pending: RehearsalItem[];
  done: RehearsalItem[];
} {
  const pending = items
    .filter((item) => item.status === 'pending')
    .sort((left, right) => right.created_at.localeCompare(left.created_at));
  const done = items
    .filter((item) => item.status === 'done')
    .sort((left, right) => (right.done_at ?? right.created_at).localeCompare(left.done_at ?? left.created_at));
  return { pending, done };
}

async function client() {
  const { supabase } = await import('./supabase');
  if (!supabase) throw new Error('Supabase não configurado.');
  return supabase;
}

export async function fetchRehearsalItems(congregationId: string): Promise<RehearsalItem[]> {
  const { data, error } = await (await client())
    .from('rehearsal_items')
    .select('*')
    .eq('congregation_id', congregationId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as RehearsalItem[];
}

export async function markForRehearsal(
  kind: SongKind,
  number: number,
  reason: string,
  performanceId: string | null = null,
): Promise<string> {
  const { data, error } = await (await client()).rpc('mark_for_rehearsal', {
    song_kind: kind,
    song_number: number,
    item_reason: reason,
    target_performance: performanceId,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function resolveRehearsalItem(id: string): Promise<void> {
  const { error } = await (await client()).rpc('resolve_rehearsal_item', { item_id: id });
  if (error) throw new Error(error.message);
}

export async function reopenRehearsalItem(id: string): Promise<void> {
  const { error } = await (await client()).rpc('reopen_rehearsal_item', { item_id: id });
  if (error) throw new Error(error.message);
}
