import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Appearance, useColorScheme } from 'react-native';

import {
  getThemeColors,
  lightColors,
  type ResolvedTheme,
  resolveThemeMode,
  type ThemeColors,
  type ThemeMode,
} from './theme';

const THEME_STORAGE_KEY = 'studysync.theme_mode';

interface ThemeContextValue {
  themeMode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  isDark: boolean;
  colors: ThemeColors;
  setThemeMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  themeMode: 'system',
  resolvedTheme: 'light',
  isDark: false,
  colors: lightColors,
  setThemeMode: () => undefined,
});

function isThemeMode(value: string | null): value is ThemeMode {
  return value === 'system' || value === 'light' || value === 'dark';
}

function applyNativeColorScheme(mode: ThemeMode): void {
  try {
    Appearance.setColorScheme?.(mode === 'system' ? null : mode);
  } catch {
    // Some native/test runtimes do not support programmatic Appearance overrides
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [themeMode, setThemeModeState] = useState<ThemeMode>('system');
  const userOverrodeRef = useRef(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((stored) => {
        if (!active || userOverrodeRef.current) {
          return;
        }
        if (isThemeMode(stored)) {
          setThemeModeState(stored);
          applyNativeColorScheme(stored);
        }
      })
      .catch(() => {
        // Non-fatal: fall back to system color scheme
      });

    return () => {
      active = false;
    };
  }, []);

  const setThemeMode = useCallback((nextMode: ThemeMode) => {
    userOverrodeRef.current = true;
    setThemeModeState(nextMode);
    applyNativeColorScheme(nextMode);
    void AsyncStorage.setItem(THEME_STORAGE_KEY, nextMode).catch(() => {
      // Non-fatal persistence failure
    });
  }, []);

  const resolvedTheme = resolveThemeMode(themeMode, systemScheme);
  const isDark = resolvedTheme === 'dark';
  const palette = getThemeColors(resolvedTheme);

  const value = useMemo<ThemeContextValue>(
    () => ({
      themeMode,
      resolvedTheme,
      isDark,
      colors: palette,
      setThemeMode,
    }),
    [themeMode, resolvedTheme, isDark, palette, setThemeMode],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

/**
 * Memoizes a StyleSheet factory against the active Light/Dark ThemeColors.
 */
export function useThemeStyles<T>(
  factory: (themeColors: ThemeColors) => T,
): T {
  const { colors } = useTheme();
  return useMemo(() => factory(colors), [colors, factory]);
}
