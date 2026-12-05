import { describe, expect, it } from 'vitest';
import { parseSong, positions, serviceTypes } from '../domain';

describe('song input', () => {
  it('accepts hymns and choruses as distinct kinds', () => {
    expect(parseSong('480')).toEqual({ kind: 'hymn', number: 480 });
    expect(parseSong('c6')).toEqual({ kind: 'chorus', number: 6 });
  });

  it('rejects values outside the catalog ranges and malformed input', () => {
    for (const input of ['0', '481', 'C0', 'C7', '12C', '', '1.5', '-1']) expect(parseSong(input)).toBeNull();
  });
});

describe('service domain options', () => {
  it('keeps the three service kinds and nine liturgical positions', () => {
    expect(serviceTypes).toEqual(['official', 'youth', 'communion']);
    expect(positions).toHaveLength(9);
    expect(positions[0]).toBe('silence');
    expect(positions.at(-1)).toBe('extra');
  });
});
