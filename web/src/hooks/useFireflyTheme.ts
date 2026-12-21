import { useCallback, useEffect, useState } from 'react';
import { siteConfig, type ThemeMode } from '../config/firefly';

const STORAGE_KEY = 'firefly-theme-mode';

function readStoredMode(): ThemeMode {
  if (typeof window === 'undefined') return siteConfig.themeColor.defaultMode;
  const stored = window.localStorage.getItem(STORAGE_KEY);
  return stored === 'light' || stored === 'dark' || stored === 'system'
    ? stored
    : siteConfig.themeColor.defaultMode;
}

function systemDark() {
  return typeof window !== 'undefined'
    && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/**
 * Firefly 的亮暗模式：light / dark / system。
 * 与主题变量（.firefly-app）配合，把 dark 类挂在 <html> 上，
 * 这样 CSS 变量与原生 color-scheme 都能同步切换。
 */
export function useFireflyTheme() {
  const [mode, setModeState] = useState<ThemeMode>(readStoredMode);
  const [prefersDark, setPrefersDark] = useState(systemDark);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event: MediaQueryListEvent) => setPrefersDark(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const resolved = mode === 'system' ? (prefersDark ? 'dark' : 'light') : mode;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', resolved === 'dark');
    root.style.colorScheme = resolved;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', resolved === 'dark' ? '#101a17' : '#eef4f2');
  }, [resolved]);

  const setMode = useCallback((next: ThemeMode) => {
    window.localStorage.setItem(STORAGE_KEY, next);
    setModeState(next);
  }, []);

  const toggle = useCallback(() => {
    setMode(resolved === 'dark' ? 'light' : 'dark');
  }, [resolved, setMode]);

  return { mode, resolved, setMode, toggle };
}
