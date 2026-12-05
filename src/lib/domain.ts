export const serviceTypes = ['official', 'youth', 'communion'] as const;
export type ServiceType = (typeof serviceTypes)[number];
export const positions = ['silence', 'hymn_1', 'hymn_2', 'hymn_3', 'hymn_4', 'hymn_5', 'hymn_6', 'closing', 'extra'] as const;
export type Position = (typeof positions)[number];

export function parseSong(value: string): { kind: 'hymn' | 'chorus'; number: number } | null {
  const input = value.trim().toUpperCase();
  const chorus = input.startsWith('C');
  const numberText = chorus ? input.slice(1) : input;
  if (!/^\d+$/.test(numberText)) return null;
  const number = Number(numberText);
  if (chorus ? number < 1 || number > 6 : number < 1 || number > 480) return null;
  return { kind: chorus ? 'chorus' : 'hymn', number };
}

export const serviceLabels: Record<ServiceType, string> = {
  official: 'Oficial', youth: 'Reunião de Jovens e Menores', communion: 'Santa Ceia',
};
export const positionLabels: Record<Position, string> = {
  silence: 'Silêncio', hymn_1: 'Hino 1', hymn_2: 'Hino 2', hymn_3: 'Hino 3',
  hymn_4: 'Hino 4', hymn_5: 'Hino 5', hymn_6: 'Hino 6', closing: 'Encerramento', extra: 'Extra',
};
