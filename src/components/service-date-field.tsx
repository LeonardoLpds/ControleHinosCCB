import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput } from 'react-native';
import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/ui-kit';

type ServiceDateFieldProps = {
  value: string;
  label: string;
  onChange: (value: string) => void;
};

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

export function ServiceDateField({ value, label, onChange }: ServiceDateFieldProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState('');

  function openSheet() {
    setDraft(value);
    setError('');
    setOpen(true);
  }

  function save() {
    if (!isoDate.test(draft)) {
      setError('Use o formato AAAA-MM-DD.');
      return;
    }
    onChange(draft);
    setOpen(false);
  }

  return (
    <>
      <Pressable testID="service-date-trigger" accessibilityRole="button" onPress={openSheet} style={styles.trigger}>
        <Text style={styles.label}>{label} 📅</Text>
      </Pressable>
      <BottomSheet visible={open} onClose={() => setOpen(false)} title="Data do culto">
        <Text style={styles.hint}>Escolha a data do culto, inclusive para lançamentos retroativos.</Text>
        <TextInput
          testID="service-date"
          value={draft}
          onChangeText={(text) => { setDraft(text); setError(''); }}
          placeholder="AAAA-MM-DD"
          keyboardType="numbers-and-punctuation"
          autoCapitalize="none"
          style={styles.input}
        />
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <Button label="Salvar data" testID="service-date-save" onPress={save} />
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
    borderWidth: 1,
    borderColor: '#d2dfd4',
    backgroundColor: '#fff',
  },
  label: { color: '#235a45', fontSize: 15, fontWeight: '600' },
  hint: { color: '#64736a', fontSize: 14 },
  input: {
    backgroundColor: '#f8faf7',
    borderWidth: 1,
    borderColor: '#d7dfd6',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: '#18231d',
    fontSize: 16,
  },
  error: { color: '#8a2f2f', fontSize: 14 },
});
