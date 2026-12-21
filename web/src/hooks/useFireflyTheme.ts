import { useCallback, useEffect, useRef, useState } from 'react';
import { defaultThemeConfig } from '../config/firefly';
import type { ThemeConfig, ThemeMode } from '../types';

const STORAGE_KEY = 'firefly-theme-mode';

function readStoredMode(fallback: ThemeMode): ThemeMode {
  if (typeof window === 'undefined') return fallback;
  const stored = window.localStorage.getItem(STORAGE_KEY);
  return stored === 'light' || stored === 'dark' || stored === 'system' ? stored : fallback;
}

function systemDark() {
  return typeof window !== 'undefined'
    && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/**
 * Firefly 的亮暗模式：light / dark / system。
 * 管理员在后台设置的默认模式只在读者尚未手动切换时生效；
 * 读者选择会写入 localStorage，不会被后台改动覆盖。
 */
export function useFireflyTheme(theme: ThemeConfig = defaultThemeConfig) {
  const storedRef = useRef(
    typeof window !== 'undefined' && window.localStorage.getItem(STORAGE_KEY) !== null,
  );
  const [mode, setModeState] = useState<ThemeMode>(() => readStoredMode(theme.default_mode));
  const [prefersDark, setPrefersDark] = useState(systemDark);

  useEffect(() => {
    if (!storedRef.current) setModeState(theme.default_mode);
  }, [theme.default_mode]);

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
    storedRef.current = true;
    setModeState(next);
  }, []);

  const toggle = useCallback(() => {
    setMode(resolved === 'dark' ? 'light' : 'dark');
  }, [resolved, setMode]);

  return { mode, resolved, setMode, toggle };
}
