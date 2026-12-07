import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, TextInput } from '@/components/ui/typography';
import { useBreakpoints } from '@/hooks/use-breakpoints';
import { contentWidths, pageGutters } from '@/lib/layout';
import type { ContentWidth } from '@/lib/layout';

export type PageEdge = 'top' | 'bottom';

export type PageProps = {
  children: ReactNode;
  /** Content column: pages and lists (720), forms (480) or quick entry (520). */
  width?: ContentWidth;
  /**
   * Safe-area edges owned by this page. Screens under the drawer header only
   * pass `bottom`; the header already owns the top edge.
   */
  edges?: readonly PageEdge[];
};

export function Page({ children, width = 'page', edges = ['bottom'] }: PageProps) {
  const insets = useSafeAreaInsets();
  const { breakpoint } = useBreakpoints();
  const gutter = pageGutters[breakpoint];
  const paddingTop = gutter + (edges.includes('top') ? insets.top : 0);
  const paddingBottom = gutter + (edges.includes('bottom') ? insets.bottom : 0);

  return (
    <KeyboardAvoidingView
      style={uiStyles.fill}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        className="flex-1 bg-bg"
        contentContainerClassName="flex-grow bg-bg"
        contentContainerStyle={{ paddingTop, paddingBottom, paddingHorizontal: gutter }}
        keyboardShouldPersistTaps="handled"
      >
        <View testID="page-content" style={[uiStyles.pageContent, { maxWidth: contentWidths[width] }]} className="gap-3">
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Heading({ children }: { children: ReactNode }) {
  return <Text className="text-text text-[30px] font-extrabold">{children}</Text>;
}

export function Caption({ children }: { children: ReactNode }) {
  return <Text className="text-textSecondary text-[14px] mb-1">{children}</Text>;
}

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="bg-surface rounded-card border border-border p-4 gap-3">
      <Text className="text-text text-[18px] font-bold">{title}</Text>
      {children}
    </View>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityRole="alert" className="text-text bg-accentSoft p-3 rounded-field text-[14px]">
      {children}
    </Text>
  );
}

export function Field(props: React.ComponentProps<typeof TextInput> & { label: string }) {
  const { label, className, ...input } = props;
  return (
    <View className="gap-1.5">
      <Text className="text-textSecondary text-[13px] font-semibold">{label}</Text>
      <TextInput
        {...input}
        className={`bg-surface border border-borderStrong rounded-field px-3 py-[11px] text-text text-[16px] focus:border-focus ${className ?? ''}`}
        placeholderTextColorClassName="text-textTertiary"
      />
    </View>
  );
}

export function Button({ label, onPress, secondary = false, testID }: { label: string; onPress: () => void; secondary?: boolean; testID?: string }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      className={`min-h-[46px] justify-center items-center rounded-field px-[14px] py-2.5 ${secondary ? 'bg-accentSoft border border-borderStrong' : 'bg-accent active:bg-accentPressed'}`}
    >
      <Text className={`text-[14px] font-bold text-center ${secondary ? 'text-accent' : 'text-onAccent'}`}>{label}</Text>
    </Pressable>
  );
}

export function PickerRow({ values, selected, onSelect, testIDPrefix }: { values: readonly (readonly [string, string])[]; selected: string; onSelect: (value: string) => void; testIDPrefix?: string }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" className="grow-0">
      {values.map(([value, label]) => (
        <Pressable
          key={value}
          testID={testIDPrefix ? `${testIDPrefix}-${value}` : undefined}
          onPress={() => onSelect(value)}
          className={`px-3 py-[9px] rounded-pill border mr-[7px] ${selected === value ? 'bg-accent border-accent' : 'border-borderStrong'}`}
        >
          <Text className={`text-[13px] ${selected === value ? 'text-onAccent' : 'text-text'}`}>{label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

/** Layout-only shared styles: colors and borders come from token classNames. */
export const uiStyles = StyleSheet.create({
  fill: { flex: 1 },
  pageContent: { width: '100%', alignSelf: 'center' },
  row: { gap: 8, borderTopWidth: 1, paddingTop: 10 },
  service: { borderTopWidth: 1, paddingTop: 10, gap: 8 },
  serviceTitle: { fontWeight: '700', fontSize: 16 },
  historyRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  code: { fontSize: 16, letterSpacing: 1, padding: 12 },
  body: { fontSize: 15, lineHeight: 22 },
});
