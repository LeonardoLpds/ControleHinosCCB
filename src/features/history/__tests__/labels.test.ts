import { describe, expect, it } from 'vitest';
import { formatHistoryCounts, shortDate } from '../labels';

describe('shortDate', () => {
  it('shortens a full Brazilian date to day and month', () => {
    expect(shortDate('2026-12-04')).toBe('04/12');
  });

  it('returns anything that is not a full date unchanged', () => {
    expect(shortDate('')).toBe('');
    expect(shortDate('04/12')).toBe('04/12');
    expect(shortDate('2026-12-04T10:00')).toBe('2026-12-04T10:00');
  });
});

describe('formatHistoryCounts', () => {
  it('uses the singular for one service and one execution', () => {
    expect(formatHistoryCounts(1, 1)).toEqual({
      executionLabel: '1 execução',
      serviceCountLabel: '1 culto',
    });
  });

  it('uses the plural otherwise, including zero', () => {
    expect(formatHistoryCounts(0, 0)).toEqual({
      executionLabel: '0 execuções',
      serviceCountLabel: '0 cultos',
    });
    expect(formatHistoryCounts(2, 3)).toEqual({
      executionLabel: '3 execuções',
      serviceCountLabel: '2 cultos',
    });
  });
});
