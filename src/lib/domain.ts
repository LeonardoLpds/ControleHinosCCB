export const serviceTypes = ['official', 'youth', 'communion'] as const;
export type ServiceType = (typeof serviceTypes)[number];
export const positions = ['silence', 'hymn_1', 'hymn_2', 'hymn_3', 'hymn_4', 'hymn_5', 'hymn_6', 'closing', 'extra'] as const;
export type Position = (typeof positions)[number];
export type SongKind = 'hymn' | 'chorus';

export function validateSongRange(kind: SongKind, number: number): boolean {
  if (!Number.isInteger(number)) return false;
  const max = kind === 'chorus' ? 6 : 480;
  return number >= 1 && number <= max;
}

export function formatSongCode(kind: SongKind, number: number): string {
  return kind === 'chorus' ? `C${number}` : String(number);
}

export function parseSong(value: string): { kind: SongKind; number: number } | null {
  const input = value.trim().toUpperCase();
  const chorus = input.startsWith('C');
  const numberText = chorus ? input.slice(1) : input;
  if (!/^\d+$/.test(numberText)) return null;
  const number = Number(numberText);
  const kind: SongKind = chorus ? 'chorus' : 'hymn';
  return validateSongRange(kind, number) ? { kind, number } : null;
}

export function getNextPosition(current: Position): Position {
  const index = positions.indexOf(current);
  return positions[Math.min(index + 1, positions.length - 1)];
}

const isoDate = /^(\d{4})-(\d{2})-(\d{2})$/;

/** `2026-12-06` becomes `06/12/2026`; anything else is returned unchanged. */
export function formatIsoDate(value: string): string {
  const match = isoDate.exec(value);
  if (!match) return value;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export const serviceLabels: Record<ServiceType, string> = {
  official: 'Culto Oficial', youth: 'Reunião de Jovens e Menores', communion: 'Santa Ceia',
};
export const positionLabels: Record<Position, string> = {
  silence: 'Silêncio', hymn_1: 'Hino 1', hymn_2: 'Hino 2', hymn_3: 'Hino 3',
  hymn_4: 'Hino 4', hymn_5: 'Hino 5', hymn_6: 'Hino 6', closing: 'Encerramento', extra: 'Extra',
};
export const positionShortLabels: Record<Position, string> = {
  silence: 'S', hymn_1: '1', hymn_2: '2', hymn_3: '3', hymn_4: '4',
  hymn_5: '5', hymn_6: '6', closing: 'E', extra: 'Extra',
};
