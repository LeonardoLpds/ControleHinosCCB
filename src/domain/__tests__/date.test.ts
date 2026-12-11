import { describe, expect, it } from 'vitest';
import { dateToIso, formatDateBR, isoToDate, todayIso } from '../date';

describe('isoToDate', () => {
  it('parses an ISO day at local noon', () => {
    const date = isoToDate('2026-12-04');
    expect(date).not.toBeNull();
    expect(date?.getFullYear()).toBe(2026);
    expect(date?.getMonth()).toBe(11);
    expect(date?.getDate()).toBe(4);
    expect(date?.getHours()).toBe(12);
  });

  it('rejects empty, malformed and impossible dates', () => {
    for (const value of ['', '2026-12', '04/12/2026', '2026-13-01', '2026-00-10', '2026-02-31', '2026-1-4']) {
      expect(isoToDate(value)).toBeNull();
    }
  });

  it('round-trips with dateToIso for every day of a leap year', () => {
    const start = new Date(2024, 0, 1, 12);
    for (let offset = 0; offset < 366; offset += 1) {
      const date = new Date(start);
      date.setDate(start.getDate() + offset);
      expect(isoToDate(dateToIso(date))?.getTime()).toBe(date.getTime());
    }
  });
});

describe('dateToIso', () => {
  it('uses local getters, so the day never shifts to the previous one', () => {
    expect(dateToIso(new Date(2026, 11, 4, 23, 30))).toBe('2026-12-04');
    expect(dateToIso(new Date(2026, 0, 1, 0, 0))).toBe('2026-01-01');
  });

  it('pads month and day', () => {
    expect(dateToIso(new Date(2026, 0, 5, 12))).toBe('2026-01-05');
  });
});

describe('formatDateBR', () => {
  it('formats an ISO date as day/month/year', () => {
    expect(formatDateBR('2026-12-06')).toBe('06/12/2026');
  });

  it('returns the original value when it is not an ISO date', () => {
    expect(formatDateBR('data inválida')).toBe('data inválida');
    expect(formatDateBR('')).toBe('');
  });
});

describe('todayIso', () => {
  it('returns the current local day in ISO format', () => {
    expect(todayIso()).toBe(dateToIso(new Date()));
    expect(todayIso()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
