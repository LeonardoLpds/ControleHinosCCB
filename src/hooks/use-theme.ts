/**
 * Reads the semantic color tokens from the active Uniwind theme. The values
 * live in `src/global.css`; this hook only resolves them.
 */

import { useCSSVariable } from 'uniwind';

import { themeColorNames } from '@/constants/theme';
import type { ThemeColor } from '@/constants/theme';

const tokenNames = themeColorNames.map((name) => `--color-${name}`);

export function useTheme() {
  const values = useCSSVariable(tokenNames) as (string | undefined)[];

  return Object.fromEntries(
    themeColorNames.map((name, index) => [name, values[index] ?? '']),
  ) as Record<ThemeColor, string>;
}
