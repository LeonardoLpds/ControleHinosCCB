import { formatSongCode } from '../domain/song';
import type { ServiceType, SongKind } from '../domain/song';
import type { PerformanceRow, ServiceRow } from '../domain/service';

export type RehearsalStatus = 'pending' | 'done';

export type RehearsalService = Pick<ServiceRow, 'id' | 'service_date' | 'service_type'>;

export type RehearsalPerformance = Pick<
  PerformanceRow,
  'id' | 'service_id' | 'kind' | 'number' | 'ordinal'
>;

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
 * Every performance of the selected service context, in liturgical order.
 */
export function getServicePerformances<T extends RehearsalPerformance>(
  services: readonly RehearsalService[],
  performances: readonly T[],
  criteria: { serviceDate: string; serviceType: ServiceType },
): T[] {
  const serviceIds = new Set(
    services
      .filter((service) =>
        service.service_date === criteria.serviceDate
        && service.service_type === criteria.serviceType)
      .map((service) => service.id),
  );
  if (serviceIds.size === 0) return [];

  return performances
    .filter((performance) => serviceIds.has(performance.service_id))
    .sort((left, right) => left.ordinal - right.ordinal);
}

/**
 * Last performance recorded for the selected service context.
 */
export function getLastServicePerformance(
  services: readonly RehearsalService[],
  performances: readonly RehearsalPerformance[],
  criteria: { serviceDate: string; serviceType: ServiceType },
): RehearsalPerformance | null {
  const candidates = getServicePerformances(services, performances, criteria);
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

