import { describe, expect, it } from 'vitest';
import {
  canEditPerformance,
  canManageService,
  canMarkForRehearsal,
  canRemovePerformance,
  filterPerformances,
  filterServices,
  formatPerformanceCode,
  formatPerformanceLabel,
  formatPerformancePosition,
  formatPerformanceTitle,
  formatServiceHeading,
  groupHistory,
} from '../history';
import type { HistoryPerformance, HistoryService } from '../history';

const service = (overrides: Partial<HistoryService> = {}): HistoryService => ({
  id: 'service-1',
  service_date: '2026-12-06',
  service_type: 'official',
  ...overrides,
});

const performance = (overrides: Partial<HistoryPerformance> = {}): HistoryPerformance => ({
  id: 'performance-1',
  service_id: 'service-1',
  kind: 'hymn',
  number: 157,
  position: 'silence',
  ordinal: 1,
  ...overrides,
});

describe('filterServices', () => {
  const services = [
    service({ id: 'official-06', service_date: '2026-12-06', service_type: 'official' }),
    service({ id: 'youth-06', service_date: '2026-12-06', service_type: 'youth' }),
    service({ id: 'official-03', service_date: '2026-12-03', service_type: 'official' }),
  ];

  it('returns every service when the date is empty and the type is all', () => {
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
});

describe('filterPerformances', () => {
  const performances = [
    performance({ id: 'visible-2', ordinal: 2, number: 434, position: 'hymn_1' }),
    performance({ id: 'visible-1', ordinal: 1, number: 157 }),
    performance({ id: 'other-service', service_id: 'service-2', ordinal: 1 }),
  ];

  it('keeps the performances of one service in ordinal order', () => {
    const result = filterPerformances(performances, { serviceId: 'service-1' });

    expect(result.map((item) => item.id)).toEqual(['visible-1', 'visible-2']);
  });

  it('groups every performance per service and keeps ordinal order', () => {
    const result = filterPerformances(performances);

    expect(result.map((item) => item.id)).toEqual(['visible-1', 'visible-2', 'other-service']);
  });
});

describe('groupHistory', () => {
  const services = [
    service({ id: 'old', service_date: '2026-12-03', service_type: 'official' }),
    service({ id: 'new-youth', service_date: '2026-12-06', service_type: 'youth' }),
    service({ id: 'new-official', service_date: '2026-12-06', service_type: 'official' }),
  ];
  const performances = [
    performance({ id: 'second', service_id: 'new-official', ordinal: 2 }),
    performance({ id: 'first', service_id: 'new-official', ordinal: 1 }),
    performance({ id: 'old-one', service_id: 'old', ordinal: 1 }),
    performance({ id: 'unrelated', service_id: 'other-service', ordinal: 1 }),
  ];

  it('orders groups by date, newest first, and keeps performances ordinal-sorted', () => {
    const result = groupHistory(services, performances, { serviceType: 'all' });

    expect(result.map((group) => group.service.id)).toEqual(['new-official', 'new-youth', 'old']);
    expect(result[0].performances.map((item) => item.id)).toEqual(['first', 'second']);
    expect(result[1].performances).toEqual([]);
    expect(result[2].performances.map((item) => item.id)).toEqual(['old-one']);
  });

  it('applies the exact ISO date and type filters', () => {
    const result = groupHistory(services, performances, { date: '2026-12-06', serviceType: 'youth' });

    expect(result.map((group) => group.service.id)).toEqual(['new-youth']);
  });
});

describe('formatServiceHeading', () => {
  it('shows day/month and the type label', () => {
    expect(formatServiceHeading(service({ service_date: '2026-12-04', service_type: 'official' }))).toBe('04/12 · Culto Oficial');
    expect(formatServiceHeading(service({ service_date: '2026-12-11', service_type: 'youth' }))).toBe('11/12 · Reunião de Jovens e Menores');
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

describe('formatPerformanceLabel, formatPerformanceTitle and formatPerformancePosition', () => {
  it('adds the liturgical position label', () => {
    expect(formatPerformanceLabel(performance({ kind: 'hymn', number: 123, position: 'hymn_2' }))).toBe('123 · Hino 2');
    expect(formatPerformanceLabel(performance({ kind: 'chorus', number: 3, position: 'closing' }))).toBe('C3 · Encerramento');
  });

  it('builds the two row lines: song title and short position', () => {
    expect(formatPerformanceTitle(performance({ kind: 'hymn', number: 434 }))).toBe('Hino 434');
    expect(formatPerformanceTitle(performance({ kind: 'chorus', number: 3 }))).toBe('Coro 3');
    expect(formatPerformancePosition(performance({ position: 'hymn_1' }))).toBe('Posição 1');
    expect(formatPerformancePosition(performance({ position: 'closing' }))).toBe('Posição E');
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
    expect(canManageService('read')).toBe(false);
  });

  it('reserves service removal to admins', () => {
    expect(canManageService('write')).toBe(false);
    expect(canManageService('admin')).toBe(true);
  });
});
