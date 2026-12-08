import { useState } from 'react';
import { Platform, Pressable } from 'react-native';
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useCSSVariable } from 'uniwind';
import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/kit';
import { Text } from '@/components/ui/typography';
import { dateToIso, isoToDate } from '@/lib/date';
import { dateFieldAccessibleName, dateFieldDisplay } from './date-field.types';
import type { DateFieldProps } from './date-field.types';

export type { DateFieldProps } from './date-field.types';

/** A picker bound clamps to the whole day, not to the bound's noon. */
function pickerBound(iso: string | undefined, edge: 'start' | 'end'): Date | undefined {
  const date = isoToDate(iso ?? '');
  if (!date) return undefined;
  if (edge === 'start') date.setHours(0, 0, 0, 0);
  else date.setHours(23, 59, 59, 999);
  return date;
}

export function DateField({ value, onChange, label, min, max, testID, variant = 'default' }: DateFieldProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Date>(() => isoToDate(value) ?? new Date());
  const accentColor = useCSSVariable('--color-accent') as string | undefined;

  const display = dateFieldDisplay(value, label);
  const accessibleName = dateFieldAccessibleName(value, label);
  const minimumDate = pickerBound(min, 'start');
  const maximumDate = pickerBound(max, 'end');

  function openPicker() {
    setDraft(isoToDate(value) ?? new Date());
    setOpen(true);
  }

  function commit(date: Date) {
    onChange(dateToIso(date));
    setOpen(false);
  }

  const trigger = (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibleName}
      onPress={openPicker}
      className={
        variant === 'plain'
          ? 'min-h-11 flex-row items-center px-1 py-1 active:opacity-60'
          : 'min-h-11 flex-row items-center rounded-field px-2 py-1 active:bg-accentSoft'
      }
    >
      {variant === 'plain' ? (
        <Text
          className="text-[10px] text-inkMuted"
          style={{ fontFamily: 'Archivo', fontWeight: '500', letterSpacing: 1 }}
        >
          {display}
        </Text>
      ) : (
        <Text className="text-accent text-[15px] font-semibold">{display}</Text>
      )}
    </Pressable>
  );

  // Android's date picker is already a modal dialog: mount it on demand and
  // let the native window own focus, Escape and the dimmed background.
  if (Platform.OS === 'android') {
    return (
      <>
        {trigger}
        {open ? (
          <DateTimePicker
            value={draft}
            mode="date"
            presentation="dialog"
            minimumDate={minimumDate}
            maximumDate={maximumDate}
            accentColor={accentColor}
            positiveButton={{ label: 'Confirmar' }}
            negativeButton={{ label: 'Cancelar' }}
            onValueChange={(_event, date) => commit(date)}
            onDismiss={() => setOpen(false)}
          />
        ) : null}
      </>
    );
  }

  // iOS renders the picker inline, so it stays inside the app's sheet with an
  // explicit save.
  return (
    <>
      {trigger}
      <BottomSheet visible={open} onClose={() => setOpen(false)} title={label ?? 'Selecionar data'}>
        {open ? (
          <DateTimePicker
            value={draft}
            mode="date"
            display="inline"
            minimumDate={minimumDate}
            maximumDate={maximumDate}
            accentColor={accentColor}
            locale="pt_BR"
            onValueChange={(_event, date) => setDraft(date)}
          />
        ) : null}
        <Button label="Salvar data" testID={testID ? `${testID}-save` : undefined} onPress={() => commit(draft)} />
        <Button label="Cancelar" variant="secondary" onPress={() => setOpen(false)} />
      </BottomSheet>
    </>
  );
}
