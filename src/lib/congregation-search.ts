/**
 * Canonical form used to compare Comum Congregação names on the client.
 * Mirrors public.normalize_congregation_name in the database: strip accents,
 * lowercase, trim and collapse whitespace.
 */
export function normalizeCongregationName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

/** True when both names are the same after normalization. Empty values never match. */
export function isExactCongregationMatch(a: string, b: string): boolean {
  const normalizedA = normalizeCongregationName(a);
  const normalizedB = normalizeCongregationName(b);
  return normalizedA !== '' && normalizedA === normalizedB;
}
