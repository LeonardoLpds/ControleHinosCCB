import { useState } from 'react';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import type { TextInputProps } from 'react-native';
import { SymbolView } from 'expo-symbols';
import type { SymbolViewProps } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCSSVariable } from 'uniwind';
import { Text, TextInput } from '@/components/ui/typography';
import { useBreakpoints } from '@/hooks/use-breakpoints';
import { contentWidths, pageGutters } from '@/lib/layout';
import type { ContentWidth } from '@/lib/layout';

/*
 * Thin UI kit built on the "quiet ledger" token classes. The old kit in
 * `ui-kit.tsx` stays untouched until every screen migrates. Every interactive
 * component here keeps a 44/48 point target, a required accessible name and
 * visible pressed, focused and disabled states.
 */

type FocusOutline = {
  outlineColor: string;
  outlineWidth: number;
  outlineStyle: 'solid';
  outlineOffset: number;
};

function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(' ');
}

/** Web and TV focus ring; native touch targets still get the pressed state. */
export function useFocusOutline() {
  const [focused, setFocused] = useState(false);
  const focusColor = useCSSVariable('--color-focus') as string | undefined;
  const outline: FocusOutline | undefined = focused && focusColor
    ? { outlineColor: focusColor, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: 2 }
    : undefined;

  return {
    outline,
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
  };
}

/* -------------------------------------------------------------------------- */
/* Page                                                                       */
/* -------------------------------------------------------------------------- */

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

/**
 * Responsive page shell: token background, breakpoint gutters (16/24/32), a
 * capped content column and keyboard avoidance. Every screen starts here.
 */
export function Page({ children, width = 'page', edges = ['bottom'] }: PageProps) {
  const insets = useSafeAreaInsets();
  const { breakpoint } = useBreakpoints();
  const gutter = pageGutters[breakpoint];
  const paddingTop = gutter + (edges.includes('top') ? insets.top : 0);
  const paddingBottom = gutter + (edges.includes('bottom') ? insets.bottom : 0);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        className="flex-1 bg-bg"
        contentContainerClassName="flex-grow bg-bg"
        contentContainerStyle={{ paddingTop, paddingBottom, paddingHorizontal: gutter }}
        keyboardShouldPersistTaps="handled"
      >
        <View testID="page-content" style={{ width: '100%', maxWidth: contentWidths[width], alignSelf: 'center' }} className="gap-3">
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/* -------------------------------------------------------------------------- */
/* Button                                                                     */
/* -------------------------------------------------------------------------- */

export type ButtonVariant = 'primary' | 'secondary' | 'text' | 'danger';

export type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  testID?: string;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  className?: string;
};

const buttonVariants: Record<ButtonVariant, { container: string; label: string }> = {
  primary: { container: 'bg-accent px-4 active:bg-accentPressed', label: 'text-onAccent' },
  secondary: { container: 'bg-accentSoft border border-borderStrong px-4 active:bg-surfaceMuted', label: 'text-accent' },
  text: { container: 'bg-transparent px-2 active:bg-accentSoft', label: 'text-accent' },
  danger: { container: 'bg-danger px-4 active:opacity-80', label: 'text-onAccent' },
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  testID,
  accessibilityLabel,
  accessibilityHint,
  className,
}: ButtonProps) {
  const focus = useFocusOutline();
  const variantStyles = buttonVariants[variant];

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      style={focus.outline}
      className={cx(
        'min-h-12 flex-row items-center justify-center gap-2 rounded-field py-3',
        variantStyles.container,
        disabled && 'opacity-50',
        className,
      )}
    >
      <Text className={cx('text-[15px] font-semibold text-center', variantStyles.label)}>{label}</Text>
    </Pressable>
  );
}

/* -------------------------------------------------------------------------- */
/* IconButton                                                                 */
/* -------------------------------------------------------------------------- */

export type IconButtonProps = {
  /** Platform icon map from `expo-symbols`; the only icon source in the app. */
  icon: SymbolViewProps['name'];
  /** Required: the icon is never the only accessible name. */
  accessibilityLabel: string;
  onPress: () => void;
  fallback?: ReactNode;
  variant?: 'plain' | 'soft';
  disabled?: boolean;
  testID?: string;
};

export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  fallback,
  variant = 'plain',
  disabled = false,
  testID,
}: IconButtonProps) {
  const focus = useFocusOutline();
  const accent = useCSSVariable('--color-accent') as string | undefined;
  const text = useCSSVariable('--color-text') as string | undefined;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      style={focus.outline}
      className={cx(
        'h-11 w-11 items-center justify-center rounded-control',
        variant === 'soft' ? 'bg-accentSoft active:bg-surfaceMuted' : 'bg-transparent active:bg-surfaceMuted',
        disabled && 'opacity-50',
      )}
    >
      <SymbolView
        name={icon}
        size={22}
        tintColor={variant === 'soft' ? accent : text}
        fallback={fallback}
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        aria-hidden
      />
    </Pressable>
  );
}

/* -------------------------------------------------------------------------- */
/* TextField                                                                  */
/* -------------------------------------------------------------------------- */

export type TextFieldProps = TextInputProps & {
  label: string;
  hint?: string;
  error?: string;
  containerClassName?: string;
  inputClassName?: string;
};

export function TextField({
  label,
  hint,
  error,
  containerClassName,
  inputClassName,
  accessibilityLabel,
  editable = true,
  onFocus,
  onBlur,
  style,
  ...input
}: TextFieldProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View className={cx('gap-1.5', containerClassName)}>
      <Text className="text-[13px] font-semibold text-textSecondary">{label}</Text>
      <TextInput
        {...input}
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled: !editable, ...input.accessibilityState }}
        editable={editable}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        placeholderTextColorClassName="text-textTertiary"
        className={cx(
          'min-h-12 rounded-field border px-3 py-[11px] text-[16px] text-text',
          editable ? 'bg-surface' : 'bg-surfaceMuted opacity-60',
          error ? 'border-danger' : focused ? 'border-focus' : 'border-borderStrong',
          inputClassName,
        )}
        style={style}
      />
      {error
        ? <Text accessibilityRole="alert" className="text-[13px] text-danger">{error}</Text>
        : hint
          ? <Text className="text-[13px] text-textTertiary">{hint}</Text>
          : null}
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Card                                                                       */
/* -------------------------------------------------------------------------- */

export type CardProps = {
  children: ReactNode;
  title?: string;
  testID?: string;
  className?: string;
};

export function Card({ children, title, testID, className }: CardProps) {
  return (
    <View testID={testID} className={cx('gap-3 rounded-card border border-border bg-surface p-4', className)}>
      {title ? <Text accessibilityRole="header" className="text-[17px] font-semibold text-text">{title}</Text> : null}
      {children}
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* ListRow                                                                    */
/* -------------------------------------------------------------------------- */

export type ListRowProps = {
  title: string;
  subtitle?: string;
  onPress?: () => void;
  disabled?: boolean;
  /** Draws the separator above the row; the first row usually omits it. */
  divider?: boolean;
  trailing?: ReactNode;
  testID?: string;
  accessibilityLabel?: string;
};

export function ListRow({
  title,
  subtitle,
  onPress,
  disabled = false,
  divider = false,
  trailing,
  testID,
  accessibilityLabel,
}: ListRowProps) {
  const focus = useFocusOutline();
  const content = (
    <>
      <View className="flex-1 gap-0.5">
        <Text numberOfLines={1} className={cx('text-[15px] font-medium leading-5', disabled ? 'text-textTertiary' : 'text-text')}>{title}</Text>
        {subtitle ? <Text numberOfLines={1} className="text-[13px] leading-4 text-textSecondary">{subtitle}</Text> : null}
      </View>
      {trailing}
    </>
  );
  const rowClassName = cx(
    'min-h-12 flex-row items-center gap-2 px-3 py-1',
    divider && 'border-t border-border',
    disabled && 'opacity-60',
  );

  if (!onPress) {
    return <View testID={testID} className={rowClassName}>{content}</View>;
  }

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? `${title}${subtitle ? `, ${subtitle}` : ''}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      style={focus.outline}
      className={cx(rowClassName, 'active:bg-surfaceMuted')}
    >
      {content}
    </Pressable>
  );
}

/* -------------------------------------------------------------------------- */
/* Chip                                                                       */
/* -------------------------------------------------------------------------- */

export type ChipProps = {
  label: string;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
  testID?: string;
  accessibilityLabel?: string;
};

export function Chip({
  label,
  onPress,
  selected = false,
  disabled = false,
  testID,
  accessibilityLabel,
}: ChipProps) {
  const focus = useFocusOutline();

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      style={focus.outline}
      className={cx(
        'min-h-11 flex-row items-center justify-center rounded-pill border px-3 py-1.5',
        selected ? 'border-accent bg-accent' : 'border-borderStrong bg-surface active:bg-accentSoft',
        disabled && 'opacity-50',
      )}
    >
      <Text className={cx('text-[13px] font-semibold', selected ? 'text-onAccent' : 'text-text')}>{label}</Text>
    </Pressable>
  );
}

/* -------------------------------------------------------------------------- */
/* Notice                                                                     */
/* -------------------------------------------------------------------------- */

export type NoticeProps = {
  children: ReactNode;
  variant?: 'info' | 'danger';
  testID?: string;
  className?: string;
};

export function Notice({ children, variant = 'info', testID, className }: NoticeProps) {
  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      className={cx('rounded-field p-3', variant === 'danger' ? 'bg-dangerSoft' : 'bg-accentSoft', className)}
    >
      <Text className={cx('text-[14px] leading-5', variant === 'danger' ? 'text-danger' : 'text-text')}>{children}</Text>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* SectionLabel                                                               */
/* -------------------------------------------------------------------------- */

export type SectionLabelProps = {
  children: ReactNode;
  className?: string;
};

export function SectionLabel({ children, className }: SectionLabelProps) {
  return (
    <Text
      accessibilityRole="header"
      className={cx('text-[12px] font-semibold uppercase tracking-wide text-textSecondary', className)}
    >
      {children}
    </Text>
  );
}
