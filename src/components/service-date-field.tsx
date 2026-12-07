import { useState } from 'react';
import { Platform, Pressable, StyleSheet } from 'react-native';
import { useCSSVariable } from 'uniwind';
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/ui-kit';
import { Text } from '@/components/ui/typography';

type ServiceDateFieldProps = {
  value: string;
  label: string;
  onChange: (value: string) => void;
};

const isoDate = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseIsoDate(value: string): Date {
  const match = isoDate.exec(value);
  if (!match) return new Date();
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
}

function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function ServiceDateField({ value, label, onChange }: ServiceDateFieldProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => parseIsoDate(value));
  const accentColor = useCSSVariable('--color-accent') as string | undefined;

  function openPicker() {
    setDraft(parseIsoDate(value));
    setOpen(true);
  }

  function commit(date: Date) {
    onChange(toIsoDate(date));
    setOpen(false);
  }

  return (
    <>
      <Pressable
        testID="service-date-trigger"
        accessibilityRole="button"
        onPress={openPicker}
        style={styles.trigger}
        className="border border-borderStrong bg-surface"
      >
        <Text className="text-accent text-[15px] font-semibold">{label} 📅</Text>
      </Pressable>
      <BottomSheet visible={open} onClose={() => setOpen(false)} title="Data do culto">
        <Text className="text-textSecondary text-[14px]">Escolha a data do culto, inclusive para lançamentos retroativos.</Text>
        {open ? <DateTimePicker
          testID="service-date"
          value={draft}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          presentation={Platform.OS === 'android' ? 'dialog' : undefined}
          accentColor={accentColor}
          positiveButton={{ label: 'Confirmar' }}
          negativeButton={{ label: 'Cancelar' }}
          onValueChange={(_event, date) => {
            // Android opens a dialog: confirming closes both it and the sheet.
            if (Platform.OS === 'android') commit(date);
            else setDraft(date);
          }}
          onDismiss={() => setOpen(false)}
        /> : null}
        {Platform.OS === 'ios' ? <>
          <Button label="Salvar data" testID="service-date-save" onPress={() => commit(draft)} />
          <Button label="Cancelar" secondary onPress={() => setOpen(false)} />
        </> : null}
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },
});
