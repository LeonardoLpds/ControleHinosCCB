import { describe, expect, it } from 'vitest';
import {
  formatRehearsalBadge,
  getLastServicePerformance,
  getServicePerformances,
  splitRehearsalItems,
} from '../rehearsal';
import type { RehearsalItem, RehearsalPerformance, RehearsalService } from '../rehearsal';

const service = (overrides: Partial<RehearsalService> = {}): RehearsalService => ({
  id: 'service-1',
  service_date: '2026-12-06',
  service_type: 'official',
  ...overrides,
});

const performance = (overrides: Partial<RehearsalPerformance> = {}): RehearsalPerformance => ({
  id: 'performance-1',
  service_id: 'service-1',
  kind: 'hymn',
  number: 157,
  ordinal: 1,
  ...overrides,
});

const item = (overrides: Partial<RehearsalItem> = {}): RehearsalItem => ({
  id: 'item-1',
  congregation_id: 'congregation-1',
  performance_id: null,
  kind: 'hymn',
  number: 157,
  reason: 'Andamento lento',
  status: 'pending',
  created_by: 'user-1',
  done_by: null,
  done_at: null,
  created_at: '2026-12-06T10:00:00.000Z',
  ...overrides,
});

describe('formatRehearsalBadge', () => {
  it('uses the plain number for hymns', () => {
    expect(formatRehearsalBadge('hymn', 157)).toBe('157');
    expect(formatRehearsalBadge('hymn', 12)).toBe('12');
  });

  it('prefixes chorus numbers with C', () => {
    expect(formatRehearsalBadge('chorus', 3)).toBe('C3');
    expect(formatRehearsalBadge('chorus', 6)).toBe('C6');
  });
});

describe('getLastServicePerformance', () => {
  it('returns the highest ordinal from the selected service date and type', () => {
    const result = getLastServicePerformance(
      [service()],
      [
        performance({ id: 'first', ordinal: 1, number: 157 }),
        performance({ id: 'last', ordinal: 2, number: 434 }),
      ],
      { serviceDate: '2026-12-06', serviceType: 'official' },
    );

    expect(result?.id).toBe('last');
  });

  it('ignores another date or service type', () => {
    const result = getLastServicePerformance(
      [service({ service_type: 'youth' })],
      [performance()],
      { serviceDate: '2026-12-06', serviceType: 'official' },
    );

    expect(result).toBeNull();
  });

  it('returns null when the selected service has no performance', () => {
    expect(getLastServicePerformance([], [], { serviceDate: '2026-12-06', serviceType: 'official' })).toBeNull();
  });
});

describe('getServicePerformances', () => {
  it('returns every performance of the selected service in ordinal order', () => {
    const result = getServicePerformances(
      [service()],
      [
        performance({ id: 'second', ordinal: 2 }),
        performance({ id: 'first', ordinal: 1 }),
      ],
      { serviceDate: '2026-12-06', serviceType: 'official' },
    );

    expect(result.map((entry) => entry.id)).toEqual(['first', 'second']);
  });

  it('keeps extra fields from the caller performance type', () => {
    const result = getServicePerformances(
      [service()],
      [{ ...performance(), position: 'hymn_1' }],
      { serviceDate: '2026-12-06', serviceType: 'official' },
    );

    expect(result[0].position).toBe('hymn_1');
  });

  it('ignores another date or service type', () => {
    expect(getServicePerformances(
      [service({ service_type: 'youth' })],
      [performance()],
      { serviceDate: '2026-12-06', serviceType: 'official' },
    )).toEqual([]);
  });
});

describe('splitRehearsalItems', () => {
  it('separates pending and done items', () => {
    const result = splitRehearsalItems([
      item({ id: 'pending', status: 'pending' }),
      item({ id: 'done', status: 'done', done_at: '2026-12-06T12:00:00.000Z' }),
    ]);

    expect(result.pending.map((entry) => entry.id)).toEqual(['pending']);
    expect(result.done.map((entry) => entry.id)).toEqual(['done']);
  });

  it('sorts pending by newest creation and done by newest completion', () => {
    const result = splitRehearsalItems([
      item({ id: 'old', status: 'pending', created_at: '2026-12-01T10:00:00.000Z' }),
      item({ id: 'new', status: 'pending', created_at: '2026-12-06T10:00:00.000Z' }),
      item({ id: 'done-old', status: 'done', done_at: '2026-12-02T10:00:00.000Z' }),
      item({ id: 'done-new', status: 'done', done_at: '2026-12-05T10:00:00.000Z' }),
    ]);

    expect(result.pending.map((entry) => entry.id)).toEqual(['new', 'old']);
    expect(result.done.map((entry) => entry.id)).toEqual(['done-new', 'done-old']);
  });

  it('falls back to creation time when a done item has no completion timestamp', () => {
    const result = splitRehearsalItems([
      item({ id: 'done-with-date', status: 'done', done_at: '2026-12-02T10:00:00.000Z' }),
      item({ id: 'done-without-date', status: 'done', done_at: null, created_at: '2026-12-05T10:00:00.000Z' }),
    ]);

    expect(result.done.map((entry) => entry.id)).toEqual(['done-without-date', 'done-with-date']);
  });
});
