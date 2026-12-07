import { describe, expect, it } from 'vitest';
import {
  canEditPerformance,
  canManageService,
  canMarkForRehearsal,
  canRemovePerformance,
  canRestorePerformance,
  canViewRemovedPerformances,
  filterPerformances,
  filterServices,
  formatHistoryDate,
  formatPerformanceCode,
  formatPerformanceLabel,
  formatPerformanceRow,
} from '../history';
import type { HistoryPerformance, HistoryService } from '../history';

const service = (overrides: Partial<HistoryService> = {}): HistoryService => ({
  id: 'service-1',
  service_date: '2026-12-06',
  service_type: 'official',
  removed_at: null,
  ...overrides,
});

const performance = (overrides: Partial<HistoryPerformance> = {}): HistoryPerformance => ({
  id: 'performance-1',
  service_id: 'service-1',
  kind: 'hymn',
  number: 157,
  position: 'silence',
  ordinal: 1,
  removed_at: null,
  ...overrides,
});

describe('filterServices', () => {
  const services = [
    service({ id: 'official-06', service_date: '2026-12-06', service_type: 'official' }),
    service({ id: 'youth-06', service_date: '2026-12-06', service_type: 'youth' }),
    service({ id: 'official-03', service_date: '2026-12-03', service_type: 'official' }),
    service({ id: 'removed-06', service_date: '2026-12-06', service_type: 'communion', removed_at: '2026-12-06T12:00:00.000Z' }),
  ];

  it('returns every visible service when the date is empty and the type is all', () => {
    const result = filterServices(services, { date: '', serviceType: 'all' });

    expect(result.map((item) => item.id)).toEqual(['official-06', 'youth-06', 'official-03']);
  });

  it('filters by date and service type together', () => {
    const result = filterServices(services, { date: '2026-12-06', serviceType: 'official' });

    expect(result.map((item) => item.id)).toEqual(['official-06']);
  });

  it('accepts a null date as no date filter', () => {
    const result = filterServices(services, { date: null, serviceType: 'youth' });

    expect(result.map((item) => item.id)).toEqual(['youth-06']);
  });

  it('hides removed services unless asked to include them', () => {
    const visible = filterServices(services, { date: '2026-12-06', serviceType: 'communion' });
    expect(visible).toEqual([]);

    const withRemoved = filterServices(
      services,
      { date: '2026-12-06', serviceType: 'communion' },
      { includeRemoved: true },
    );
    expect(withRemoved.map((item) => item.id)).toEqual(['removed-06']);
  });
});

describe('filterPerformances', () => {
  const performances = [
    performance({ id: 'visible-2', ordinal: 2, number: 434, position: 'hymn_1' }),
    performance({ id: 'removed', ordinal: 3, number: 12, removed_at: '2026-12-06T12:00:00.000Z' }),
    performance({ id: 'visible-1', ordinal: 1, number: 157 }),
    performance({ id: 'other-service', service_id: 'service-2', ordinal: 1 }),
  ];

  it('keeps only visible performances for read and write roles', () => {
    const result = filterPerformances(performances, { serviceId: 'service-1' });

    expect(result.map((item) => item.id)).toEqual(['visible-1', 'visible-2']);
  });

  it('includes removed performances for admins and keeps ordinal order', () => {
    const result = filterPerformances(performances, { serviceId: 'service-1', includeRemoved: true });

    expect(result.map((item) => item.id)).toEqual(['visible-1', 'visible-2', 'removed']);
  });

  it('does not leak performances from another service', () => {
    const result = filterPerformances(performances, { includeRemoved: true });

    expect(result.map((item) => item.service_id)).toEqual(['service-1', 'service-1', 'service-1', 'service-2']);
  });
});

describe('formatPerformanceCode', () => {
  it('uses the plain number for hymns', () => {
    expect(formatPerformanceCode(performance({ kind: 'hymn', number: 123 }))).toBe('123');
  });

  it('prefixes chorus numbers with C', () => {
    expect(formatPerformanceCode(performance({ kind: 'chorus', number: 3 }))).toBe('C3');
  });
});

describe('formatPerformanceLabel and formatPerformanceRow', () => {
  it('adds the liturgical position label', () => {
    expect(formatPerformanceLabel(performance({ kind: 'hymn', number: 123, position: 'hymn_2' }))).toBe('123 · Hino 2');
    expect(formatPerformanceLabel(performance({ kind: 'chorus', number: 3, position: 'closing' }))).toBe('C3 · Encerramento');
  });

  it('prefixes the row with the performance ordinal', () => {
    expect(formatPerformanceRow(performance({ ordinal: 2, kind: 'hymn', number: 434, position: 'hymn_1' }))).toBe('2. 434 · Hino 1');
  });
});

describe('formatHistoryDate', () => {
  it('formats an ISO date as day/month/year', () => {
    expect(formatHistoryDate('2026-12-06')).toBe('06/12/2026');
  });

  it('returns the original value when it is not an ISO date', () => {
    expect(formatHistoryDate('data inválida')).toBe('data inválida');
  });
});

describe('role capabilities', () => {
  it('lets write and admin edit, remove and mark performances for rehearsal', () => {
    for (const role of ['write', 'admin'] as const) {
      expect(canEditPerformance(role)).toBe(true);
      expect(canRemovePerformance(role)).toBe(true);
      expect(canMarkForRehearsal(role)).toBe(true);
    }
  });

  it('keeps read strictly read-only', () => {
    expect(canEditPerformance('read')).toBe(false);
    expect(canRemovePerformance('read')).toBe(false);
    expect(canMarkForRehearsal('read')).toBe(false);
    expect(canRestorePerformance('read')).toBe(false);
    expect(canManageService('read')).toBe(false);
    expect(canViewRemovedPerformances('read')).toBe(false);
  });

  it('reserves restoration and service management to admins', () => {
    expect(canRestorePerformance('write')).toBe(false);
    expect(canManageService('write')).toBe(false);
    expect(canViewRemovedPerformances('write')).toBe(false);

    expect(canRestorePerformance('admin')).toBe(true);
    expect(canManageService('admin')).toBe(true);
    expect(canViewRemovedPerformances('admin')).toBe(true);
  });
});
