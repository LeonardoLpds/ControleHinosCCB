import { describe, expect, it } from 'vitest';
import {
  formatIsoDate,
  formatSongCode,
  getNextPosition,
  parseSong,
  positionShortLabels,
  positions,
  serviceLabels,
  serviceTypes,
  validateSongRange,
} from '../domain';

describe('song input', () => {
  it('accepts hymns and choruses as distinct kinds', () => {
    expect(parseSong('480')).toEqual({ kind: 'hymn', number: 480 });
    expect(parseSong('c6')).toEqual({ kind: 'chorus', number: 6 });
  });

  it('rejects values outside the catalog ranges and malformed input', () => {
    for (const input of ['0', '481', 'C0', 'C7', '12C', '', '1.5', '-1']) expect(parseSong(input)).toBeNull();
  });
});

describe('song range validation', () => {
  it('accepts hymns from 1 to 480', () => {
    expect(validateSongRange('hymn', 1)).toBe(true);
    expect(validateSongRange('hymn', 480)).toBe(true);
  });

  it('rejects hymns outside 1 to 480 and non-integers', () => {
    for (const number of [0, 481, -1, 1.5, Number.NaN]) expect(validateSongRange('hymn', number)).toBe(false);
  });

  it('accepts choruses from 1 to 6', () => {
    expect(validateSongRange('chorus', 1)).toBe(true);
    expect(validateSongRange('chorus', 6)).toBe(true);
  });

  it('rejects choruses outside 1 to 6 and non-integers', () => {
    for (const number of [0, 7, -1, 2.5, Number.NaN]) expect(validateSongRange('chorus', number)).toBe(false);
  });
});

describe('song code formatting', () => {
  it('formats codes that parseSong reads back', () => {
    expect(formatSongCode('hymn', 123)).toBe('123');
    expect(formatSongCode('chorus', 3)).toBe('C3');
    expect(parseSong(formatSongCode('hymn', 480))).toEqual({ kind: 'hymn', number: 480 });
    expect(parseSong(formatSongCode('chorus', 6))).toEqual({ kind: 'chorus', number: 6 });
  });
});

describe('date formatting', () => {
  it('formats an ISO date as day/month/year', () => {
    expect(formatIsoDate('2026-12-06')).toBe('06/12/2026');
  });

  it('returns the original value when it is not an ISO date', () => {
    expect(formatIsoDate('data inválida')).toBe('data inválida');
  });
});

describe('liturgical position flow', () => {
  it('advances through every slot and stops on extra', () => {
    expect(positions.map((position) => getNextPosition(position))).toEqual([
      'hymn_1', 'hymn_2', 'hymn_3', 'hymn_4', 'hymn_5', 'hymn_6', 'closing', 'extra', 'extra',
    ]);
  });

  it('uses short labels for the quick picker', () => {
    expect(positionShortLabels).toEqual({
      silence: 'S',
      hymn_1: '1',
      hymn_2: '2',
      hymn_3: '3',
      hymn_4: '4',
      hymn_5: '5',
      hymn_6: '6',
      closing: 'E',
      extra: 'Extra',
    });
  });
});

describe('service domain options', () => {
  it('keeps the three service kinds and nine liturgical positions', () => {
    expect(serviceTypes).toEqual(['official', 'youth', 'communion']);
    expect(positions).toHaveLength(9);
    expect(positions[0]).toBe('silence');
    expect(positions.at(-1)).toBe('extra');
  });

  it('labels the three official service types', () => {
    expect(serviceLabels).toEqual({
      official: 'Culto Oficial',
      youth: 'Reunião de Jovens e Menores',
      communion: 'Santa Ceia',
    });
  });
});
