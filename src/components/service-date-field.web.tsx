import type { ChangeEvent } from 'react';

type ServiceDateFieldProps = {
  value: string;
  label: string;
  onChange: (value: string) => void;
};

export function ServiceDateField({ value, label, onChange }: ServiceDateFieldProps) {
  return (
    <label data-testid="service-date-trigger" style={styles.trigger}>
      <span style={styles.label}>{label} 📅</span>
      <input
        data-testid="service-date"
        aria-label="Data do culto"
        type="date"
        value={value}
        onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value)}
        style={styles.input}
      />
    </label>
  );
}

const styles = {
  trigger: {
    position: 'relative',
    display: 'inline-flex',
    alignItems: 'center',
    minHeight: 40,
    padding: '8px 14px',
    borderRadius: 12,
    border: '1px solid var(--color-borderStrong)',
    backgroundColor: 'var(--color-surface)',
    cursor: 'pointer',
  },
  label: { color: 'var(--color-accent)', fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap' },
  input: {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    opacity: 0,
    cursor: 'pointer',
    border: 'none',
    padding: 0,
    margin: 0,
  },
} as const;
