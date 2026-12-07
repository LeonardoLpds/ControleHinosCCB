const isoDatePattern = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parses `yyyy-MM-dd` into a Date at local noon. Noon keeps the calendar day
 * stable across time zones and daylight-saving offsets. Returns null for
 * malformed or impossible dates (`2026-02-31`, `2026-13-01`, ...).
 */
export function isoToDate(iso: string): Date | null {
  const match = isoDatePattern.exec(iso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day, 12);
  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) return null;
  return date;
}

/** Formats a Date as `yyyy-MM-dd` using its local getters, never UTC. */
export function dateToIso(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** `2026-12-04` becomes `04/12/2026`; anything else is returned unchanged. */
export function formatDateBR(iso: string): string {
  const match = isoDatePattern.exec(iso);
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/** Today's calendar day in the device's local time zone, as `yyyy-MM-dd`. */
export function todayIso(): string {
  return dateToIso(new Date());
}
