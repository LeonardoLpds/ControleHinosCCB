import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Uniwind } from 'uniwind';

export type AppTheme = 'light' | 'dark';

/** Own key: the theme preference is not auth or Supabase state. */
const THEME_STORAGE_KEY = 'hinos.theme';

type ThemeContextValue = {
  theme: AppTheme;
  setTheme: (theme: AppTheme) => void;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

/**
 * Persisted app theme. Uniwind owns the actual appearance: `setTheme` swaps
 * the CSS variants and the native color scheme, so every screen follows.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<AppTheme>('light');

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((stored) => {
        if (!active) return;
        const next: AppTheme = stored === 'dark' ? 'dark' : 'light';
        setThemeState(next);
        Uniwind.setTheme(next);
      })
      .catch(() => {
        if (active) Uniwind.setTheme('light');
      });
    return () => { active = false; };
  }, []);

  const setTheme = useCallback((next: AppTheme) => {
    setThemeState(next);
    Uniwind.setTheme(next);
    void AsyncStorage.setItem(THEME_STORAGE_KEY, next);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'light' ? 'dark' : 'light');
  }, [setTheme, theme]);

  const value = useMemo(() => ({ theme, setTheme, toggleTheme }), [theme, setTheme, toggleTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside ThemeProvider');
  return value;
}
