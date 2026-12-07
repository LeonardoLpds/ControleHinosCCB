import { Platform } from 'react-native';

/**
 * Semantic color tokens, also declared in `src/global.css` for Tailwind and
 * Uniwind. This module only names them; it never holds a second palette.
 */
export const themeColorNames = [
  'bg',
  'surface',
  'surfaceMuted',
  'text',
  'textSecondary',
  'textTertiary',
  'border',
  'borderStrong',
  'accent',
  'accentPressed',
  'accentSoft',
  'onAccent',
  'danger',
  'dangerSoft',
  'focus',
] as const;

export type ThemeColor = (typeof themeColorNames)[number];

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'Inter',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'Inter',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'Inter, ui-sans-serif, system-ui, sans-serif',
    serif: 'ui-serif, Georgia, serif',
    rounded: 'ui-rounded, system-ui, sans-serif',
    mono: 'ui-monospace, SFMono-Regular, Menlo, monospace',
  },
});

/** Space scale, base 4. */
export const Spacing = {
  one: 4,
  two: 8,
  three: 12,
  four: 16,
  five: 24,
  six: 32,
  eight: 64,
} as const;

/** Tabular figures for numbers: `fontVariant` everywhere, `tnum` on web. */
export const TabularNumbers = Platform.select({
  web: { fontVariant: ['tabular-nums'] as const, fontFeatureSettings: '"tnum"' },
  default: { fontVariant: ['tabular-nums'] as const },
});

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
