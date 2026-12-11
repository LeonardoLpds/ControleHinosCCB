import { formatDateBR } from '../../domain/date';
import { serviceTypes } from '../../domain/song';
import type { ServiceType } from '../../domain/song';

export const serviceTypeFilters = ['all', ...serviceTypes] as const;

export const serviceTypeShortLabels: Record<ServiceType | 'all', string> = {
  all: 'Todos',
  official: 'Oficial',
  youth: 'Jovens',
  communion: 'Santa Ceia',
};

/** `04/12/2026` becomes `04/12`; anything else is returned unchanged. */
export function shortDate(iso: string): string {
  const date = formatDateBR(iso);
  return date.length === 10 ? date.slice(0, 5) : date;
}

export type HistoryCounts = {
  /** `3 execuções` */
  executionLabel: string;
  /** `2 cultos` */
  serviceCountLabel: string;
};

/** Header labels for the filtered history, with Portuguese plurals. */
export function formatHistoryCounts(serviceCount: number, executionCount: number): HistoryCounts {
  return {
    executionLabel: `${executionCount} ${executionCount === 1 ? 'execução' : 'execuções'}`,
    serviceCountLabel: `${serviceCount} ${serviceCount === 1 ? 'culto' : 'cultos'}`,
  };
}
