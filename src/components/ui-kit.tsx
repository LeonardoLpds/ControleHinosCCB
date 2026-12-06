import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

export function Page({ children }: { children: ReactNode }) {
  return (
    <ScrollView contentContainerStyle={styles.page} style={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={styles.content}>{children}</View>
    </ScrollView>
  );
}

export function Heading({ children }: { children: ReactNode }) {
  return <Text style={styles.heading}>{children}</Text>;
}

export function Caption({ children }: { children: ReactNode }) {
  return <Text style={styles.caption}>{children}</Text>;
}

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return <View style={styles.card}><Text style={styles.cardTitle}>{title}</Text>{children}</View>;
}

export function Notice({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="alert" style={styles.message}>{children}</Text>;
}

export function Field(props: React.ComponentProps<typeof TextInput> & { label: string }) {
  const { label, ...input } = props;
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput {...input} style={styles.input} placeholderTextColor="#748078" />
    </View>
  );
}

export function Button({ label, onPress, secondary = false, testID }: { label: string; onPress: () => void; secondary?: boolean; testID?: string }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress} style={[styles.button, secondary && styles.buttonSecondary]}>
      <Text style={[styles.buttonText, secondary && styles.buttonSecondaryText]}>{label}</Text>
    </Pressable>
  );
}

export function PickerRow({ values, selected, onSelect, testIDPrefix }: { values: readonly (readonly [string, string])[]; selected: string; onSelect: (value: string) => void; testIDPrefix?: string }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.picker}>
      {values.map(([value, label]) => (
        <Pressable
          key={value}
          testID={testIDPrefix ? `${testIDPrefix}-${value}` : undefined}
          onPress={() => onSelect(value)}
          style={[styles.chip, selected === value && styles.chipSelected]}
        >
          <Text style={[styles.chipText, selected === value && styles.chipTextSelected]}>{label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export const uiStyles = StyleSheet.create({
  row: { gap: 8, borderTopWidth: 1, borderTopColor: '#e8ece7', paddingTop: 10 },
  service: { borderTopWidth: 1, borderTopColor: '#e6ebe5', paddingTop: 10, gap: 8 },
  serviceTitle: { color: '#235a45', fontWeight: '700', fontSize: 16 },
  historyRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  code: { fontSize: 16, letterSpacing: 1, padding: 12, backgroundColor: '#f3f6f2', color: '#183d30' },
  body: { color: '#27352e', fontSize: 15, lineHeight: 22 },
});

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  page: { flexGrow: 1, backgroundColor: '#f7f7f2', padding: 20, paddingTop: 20 },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', gap: 12 },
  heading: { color: '#183d30', fontSize: 30, fontWeight: '800' },
  caption: { color: '#64736a', fontSize: 14, marginBottom: 4 },
  message: { color: '#183d30', padding: 12, backgroundColor: '#e1eee5', borderRadius: 10 },
  card: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: '#e0e5de', padding: 16, gap: 12 },
  cardTitle: { color: '#183d30', fontSize: 18, fontWeight: '700' },
  field: { gap: 6 },
  label: { color: '#55655b', fontSize: 13, fontWeight: '600' },
  input: { backgroundColor: '#f8faf7', borderWidth: 1, borderColor: '#d7dfd6', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, color: '#18231d', fontSize: 16 },
  button: { minHeight: 46, borderRadius: 11, backgroundColor: '#235a45', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10 },
  buttonSecondary: { backgroundColor: '#edf3ee', borderWidth: 1, borderColor: '#d2dfd4' },
  buttonText: { color: '#fff', fontSize: 14, fontWeight: '700', textAlign: 'center' },
  buttonSecondaryText: { color: '#235a45' },
  picker: { flexGrow: 0 },
  chip: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 20, borderWidth: 1, borderColor: '#ccd8ce', marginRight: 7 },
  chipSelected: { backgroundColor: '#235a45', borderColor: '#235a45' },
  chipText: { color: '#30483b', fontSize: 13 },
  chipTextSelected: { color: '#fff' },
});
