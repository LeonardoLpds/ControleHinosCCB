import { formatSongCode, positionLabels, positionShortLabels, serviceLabels } from '../domain/song';
import type { ServiceType } from '../domain/song';
import { formatDateBR } from '../domain/date';
import { canWrite, isAdmin } from '../domain/permissions';
import type { Role } from '../domain/permissions';
import type { PerformanceRow, ServiceRow, ServiceWithPerformances } from '../domain/service';

/** Shape of a service row needed by the Histórico screen. */
export type HistoryService = Pick<ServiceRow, 'id' | 'service_date' | 'service_type'>;

/** Shape of a performance row needed by the Histórico screen. */
export type HistoryPerformance = Pick<
  PerformanceRow,
  'id' | 'service_id' | 'kind' | 'number' | 'position' | 'ordinal'
>;

export type HistoryServiceFilters = {
  /** `YYYY-MM-DD`; empty, null or undefined means every date. */
  date?: string | null;
  serviceType: ServiceType | 'all';
};

export type HistoryPerformanceFilters = {
  serviceId?: string;
};

/**
 * Keeps the services matching the date/type filters, in the given order.
 */
export function filterServices(
  services: readonly HistoryService[],
  filters: HistoryServiceFilters,
): HistoryService[] {
  const date = filters.date ?? '';
  return services.filter((service) => (
    (date === '' || service.service_date === date)
    && (filters.serviceType === 'all' || service.service_type === filters.serviceType)
  ));
}

/**
 * Keeps the performances of one service, ordered by ordinal. Without a
 * `serviceId` the result stays grouped per service, each group ordinal-sorted.
 */
export function filterPerformances(
  performances: readonly HistoryPerformance[],
  filters: HistoryPerformanceFilters = {},
): HistoryPerformance[] {
  return performances
    .filter((performance) => filters.serviceId === undefined || performance.service_id === filters.serviceId)
    .sort((left, right) => left.service_id.localeCompare(right.service_id) || left.ordinal - right.ordinal);
}

export type HistoryGroup = ServiceWithPerformances<HistoryService, HistoryPerformance>;

/** `04/12 · Culto Oficial` for a group header. */
export function formatServiceHeading(
  service: Pick<HistoryService, 'service_date' | 'service_type'>,
): string {
  const date = formatDateBR(service.service_date);
  const shortDate = date.length === 10 ? date.slice(0, 5) : date;
  return `${shortDate} · ${serviceLabels[service.service_type]}`;
}

/**
 * Filters the services, attaches their performances and orders the groups by
 * date, newest first. Performances stay ordinal-sorted inside each group.
 */
export function groupHistory(
  services: readonly HistoryService[],
  performances: readonly HistoryPerformance[],
  filters: HistoryServiceFilters,
): HistoryGroup[] {
  const groups = new Map<string, HistoryGroup>();
  for (const service of filterServices(services, filters)) {
    groups.set(service.id, { service, performances: [] });
  }
  if (groups.size === 0) return [];
  for (const performance of filterPerformances(performances)) {
    groups.get(performance.service_id)?.performances.push(performance);
  }
  return [...groups.values()].sort((left, right) => (
    right.service.service_date.localeCompare(left.service.service_date)
    || left.service.service_type.localeCompare(right.service.service_type)
    || left.service.id.localeCompare(right.service.id)
  ));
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

/** `Hino 123` / `Coro 3`: the first line of a history row, in tabular figures. */
export function formatPerformanceTitle(
  performance: Pick<HistoryPerformance, 'kind' | 'number'>,
): string {
  return `${performance.kind === 'hymn' ? 'Hino' : 'Coro'} ${performance.number}`;
}

/** `Posição S`: the second line of a history row. */
export function formatPerformancePosition(
  performance: Pick<HistoryPerformance, 'position'>,
): string {
  return `Posição ${positionShortLabels[performance.position]}`;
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

export function canManageService(role: Role | null | undefined): boolean {
  return isAdmin(role);
}
