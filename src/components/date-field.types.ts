import { formatDateBR } from '@/domain/date';

export type DateFieldProps = {
  /** yyyy-MM-dd, or '' when empty. */
  value: string;
  /** Receives yyyy-MM-dd. */
  onChange: (iso: string) => void;
  label?: string;
  min?: string;
  max?: string;
  testID?: string;
  /** `plain` drops the accent color and padding for a custom header. */
  variant?: 'default' | 'plain';
};

/** Visible trigger text: the chosen date, or the label/placeholder when empty. */
export function dateFieldDisplay(value: string, label?: string): string {
  return value ? formatDateBR(value) : label ?? 'dd/MM/yyyy';
}

/** Accessible name: the explicit label wins, then the chosen date, then the action. */
export function dateFieldAccessibleName(value: string, label?: string): string {
  return label ?? (value ? `Data: ${formatDateBR(value)}` : 'Selecionar data');
}
