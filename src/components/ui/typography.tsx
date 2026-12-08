import type { Ref } from 'react';
import { StyleSheet, Text as RNText, TextInput as RNTextInput } from 'react-native';
import type { TextInputInstance, TextInputProps, TextProps } from 'react-native';

/**
 * Inter is loaded once in the root layout (`src/app/_layout.tsx`). Every Text
 * and TextInput goes through this wrapper so the family applies app-wide, and
 * tabular figures keep numbers from jumping as they change.
 */
export const appFontFamily = 'Inter';

export function Text({ style, ...props }: TextProps) {
  return <RNText {...props} style={[styles.base, style]} />;
}

export function TextInput({ style, ...props }: TextInputProps & { ref?: Ref<TextInputInstance> }) {
  return <RNTextInput {...props} style={[styles.base, style]} />;
}

const styles = StyleSheet.create({
  base: {
    fontFamily: appFontFamily,
    fontVariant: ['tabular-nums'],
    ...(process.env.EXPO_OS === 'web' ? { fontFeatureSettings: '"tnum"' } : null),
  },
});
