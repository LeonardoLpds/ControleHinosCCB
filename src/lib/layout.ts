/**
 * Responsive layout scale shared by the `Page` container and its tests.
 * Compact is below 600, medium covers 600-839 and expanded starts at 840.
 */

export const breakpointWidths = {
  medium: 600,
  expanded: 840,
} as const;

export type Breakpoint = 'compact' | 'medium' | 'expanded';

export function getBreakpoint(width: number): Breakpoint {
  if (width >= breakpointWidths.expanded) return 'expanded';
  if (width >= breakpointWidths.medium) return 'medium';
  return 'compact';
}

/** Horizontal page gutter per breakpoint. */
export const pageGutters: Record<Breakpoint, number> = {
  compact: 16,
  medium: 24,
  expanded: 32,
};

/** Maximum content column widths: pages and lists, forms, quick entry, home. */
export const contentWidths = {
  page: 720,
  form: 480,
  quickEntry: 520,
  home: 400,
} as const;

export type ContentWidth = keyof typeof contentWidths;
