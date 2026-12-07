import { describe, expect, it } from 'vitest';
import { isExactCongregationMatch, normalizeCongregationName } from '../congregation-search';

describe('normalizeCongregationName', () => {
  it('lowercases and trims the name', () => {
    expect(normalizeCongregationName('  Comum Jardim  ')).toBe('comum jardim');
  });

  it('strips accents so Brás and bras compare equal', () => {
    expect(normalizeCongregationName('Brás')).toBe('bras');
    expect(normalizeCongregationName('São Paulo')).toBe('sao paulo');
    expect(normalizeCongregationName('Jd. Boa Vista')).toBe('jd. boa vista');
  });

  it('collapses repeated whitespace and tabs', () => {
    expect(normalizeCongregationName('Comum \t  Vila   Nova\n')).toBe('comum vila nova');
  });

  it('normalizes decomposed unicode input to the same value', () => {
    expect(normalizeCongregationName('Bra\u0301s')).toBe(normalizeCongregationName('Brás'));
  });

  it('returns an empty string for empty or whitespace-only input', () => {
    expect(normalizeCongregationName('')).toBe('');
    expect(normalizeCongregationName('   \t\n ')).toBe('');
  });
});

describe('isExactCongregationMatch', () => {
  it('matches names ignoring case, accents and surrounding whitespace', () => {
    expect(isExactCongregationMatch('  BRAS ', 'Brás')).toBe(true);
    expect(isExactCongregationMatch('jd.  boa vista', 'Jd. Boa Vista')).toBe(true);
  });

  it('rejects different names', () => {
    expect(isExactCongregationMatch('Comum Um', 'Comum Dois')).toBe(false);
  });

  it('rejects empty values instead of matching them together', () => {
    expect(isExactCongregationMatch('', '   ')).toBe(false);
  });
});
