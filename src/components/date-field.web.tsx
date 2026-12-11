import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { DayPicker } from '@daypicker/react';
import type { ClassNames } from '@daypicker/react';
import { ptBR } from '@daypicker/react/locale/pt-BR';
import { dateToIso, isoToDate } from '@/domain/date';
import styles from './date-field.module.css';
import { dateFieldAccessibleName, dateFieldDisplay } from './date-field.types';
import type { DateFieldProps } from './date-field.types';

export type { DateFieldProps } from './date-field.types';

const coarsePointer = '(pointer: coarse)';

const dayPickerClassNames = {
  root: styles.root,
  months: styles.months,
  month: styles.month,
  month_caption: styles.monthCaption,
  caption_label: styles.captionLabel,
  nav: styles.nav,
  button_previous: styles.navButton,
  button_next: styles.navButton,
  chevron: styles.chevron,
  month_grid: styles.monthGrid,
  weekdays: styles.weekdays,
  weekday: styles.weekday,
  weeks: styles.weeks,
  week: styles.week,
  day: styles.day,
  day_button: styles.dayButton,
  selected: styles.selected,
  today: styles.today,
  outside: styles.outside,
  disabled: styles.disabled,
  focused: styles.focused,
} satisfies Partial<ClassNames>;

export function DateField({ value, onChange, label, min, max, testID, variant = 'default' }: DateFieldProps) {
  // Static render (web export) defaults to the desktop calendar; the device
  // check only runs in the browser.
  const [usesDevicePicker, setUsesDevicePicker] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(coarsePointer);
    const update = () => setUsesDevicePicker(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  const display = dateFieldDisplay(value, label);
  const accessibleName = dateFieldAccessibleName(value, label);
  const triggerClass = variant === 'plain'
    ? `${styles.trigger} ${styles.triggerPlain}`
    : `${styles.trigger} ${styles.triggerDefault}`;

  if (usesDevicePicker) {
    return (
      <label className={triggerClass} data-testid={testID}>
        <span>{display}</span>
        <input
          className={styles.nativeInput}
          type="date"
          value={value}
          min={min}
          max={max}
          aria-label={accessibleName}
          onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value)}
        />
      </label>
    );
  }

  function isDisabled(date: Date): boolean {
    const iso = dateToIso(date);
    return (Boolean(min) && iso < min!) || (Boolean(max) && iso > max!);
  }

  function openDialog() {
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
  }

  function closeDialog() {
    dialogRef.current?.close();
  }

  return (
    <>
      <button
        type="button"
        className={triggerClass}
        data-testid={testID}
        aria-label={accessibleName}
        aria-haspopup="dialog"
        onClick={openDialog}
      >
        {display}
      </button>
      <dialog ref={dialogRef} className={styles.dialog} aria-label={label ?? 'Selecionar data'}>
        <DayPicker
          mode="single"
          required
          selected={isoToDate(value) ?? undefined}
          onSelect={(date) => {
            if (!date) return;
            onChange(dateToIso(date));
            closeDialog();
          }}
          locale={ptBR}
          weekStartsOn={0}
          disabled={isDisabled}
          startMonth={isoToDate(min ?? '') ?? undefined}
          endMonth={isoToDate(max ?? '') ?? undefined}
          navLayout="around"
          autoFocus
          classNames={dayPickerClassNames}
        />
        <button type="button" className={styles.close} onClick={closeDialog}>
          Fechar
        </button>
      </dialog>
    </>
  );
}
