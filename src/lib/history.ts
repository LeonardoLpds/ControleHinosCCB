import { formatSongCode, positionLabels } from './domain';
import type { Position, ServiceType, SongKind } from './domain';
import { canWrite, isAdmin } from './rbac';
import type { Role } from './rbac';

/** Shape of a service row needed by the Histórico screen. */
export type HistoryService = {
  id: string;
  service_date: string;
  service_type: ServiceType;
  removed_at: string | null;
};

/** Shape of a performance row needed by the Histórico screen. */
export type HistoryPerformance = {
  id: string;
  service_id: string;
  kind: SongKind;
  number: number;
  position: Position;
  ordinal: number;
  removed_at: string | null;
};

export type HistoryServiceFilters = {
  /** `YYYY-MM-DD`; empty, null or undefined means every date. */
  date?: string | null;
  serviceType: ServiceType | 'all';
};

export type HistoryPerformanceFilters = {
  serviceId?: string;
  includeRemoved?: boolean;
};

/**
 * Keeps the services matching the date/type filters, in the given order.
 * Removed services stay hidden unless `includeRemoved` is set (admins only).
 */
export function filterServices(
  services: readonly HistoryService[],
  filters: HistoryServiceFilters,
  options: { includeRemoved?: boolean } = {},
): HistoryService[] {
  const date = filters.date ?? '';
  return services.filter((service) => (
    (options.includeRemoved || service.removed_at === null)
    && (date === '' || service.service_date === date)
    && (filters.serviceType === 'all' || service.service_type === filters.serviceType)
  ));
}

/**
 * Keeps the performances of one service, ordered by ordinal. Removed rows stay
 * hidden unless `includeRemoved` is set (admins restoring them). Without a
 * `serviceId` the result stays grouped per service, each group ordinal-sorted.
 */
export function filterPerformances(
  performances: readonly HistoryPerformance[],
  filters: HistoryPerformanceFilters = {},
): HistoryPerformance[] {
  return performances
    .filter((performance) => (
      (filters.serviceId === undefined || performance.service_id === filters.serviceId)
      && (filters.includeRemoved || performance.removed_at === null)
    ))
    .sort((left, right) => left.service_id.localeCompare(right.service_id) || left.ordinal - right.ordinal);
}

/** `123` for a hymn, `C3` for a chorus. */
export function formatPerformanceCode(performance: Pick<HistoryPerformance, 'kind' | 'number'>): string {
  return formatSongCode(performance.kind, performance.number);
}

/** `123 · Hino 2`. */
export function formatPerformanceLabel(
  performance: Pick<HistoryPerformance, 'kind' | 'number' | 'position'>,
): string {
  return `${formatPerformanceCode(performance)} · ${positionLabels[performance.position]}`;
}

/** `2. 123 · Hino 2`. */
export function formatPerformanceRow(
  performance: Pick<HistoryPerformance, 'kind' | 'number' | 'position' | 'ordinal'>,
): string {
  return `${performance.ordinal}. ${formatPerformanceLabel(performance)}`;
}

function hasWriteAccess(role: Role | null | undefined): boolean {
  return canWrite(role);
}

export function canEditPerformance(role: Role | null | undefined): boolean {
  return hasWriteAccess(role);
}

export function canRemovePerformance(role: Role | null | undefined): boolean {
  return hasWriteAccess(role);
}

export function canMarkForRehearsal(role: Role | null | undefined): boolean {
  return hasWriteAccess(role);
}

export function canRestorePerformance(role: Role | null | undefined): boolean {
  return isAdmin(role);
}

export function canManageService(role: Role | null | undefined): boolean {
  return isAdmin(role);
}

export function canViewRemovedPerformances(role: Role | null | undefined): boolean {
  return isAdmin(role);
}
