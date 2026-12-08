/**
 * Pure helpers for the launch number entry. The display always shows three
 * digits (001, 020, 123); the stored value stays as typed.
 */

/** Splits a value into the three fixed slots: hundreds, tens, units. */
export function toDisplay(value: string): [string, string, string] {
  const padded = value.padStart(3, '0').slice(-3);
  return [padded[0], padded[1], padded[2]];
}

/** Appends a single digit while the value stays under the kind's limit. */
export function appendDigit(value: string, digit: string, max: number): string {
  if (!/^\d$/.test(digit)) return value;
  if (value.length >= max) return value;
  return value + digit;
}

/** Removes the last typed digit; an empty value stays empty. */
export function removeDigit(value: string): string {
  return value.slice(0, -1);
}
