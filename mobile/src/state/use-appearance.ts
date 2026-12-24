/**
 * Appearance (theme + skin) application, extension parity: the `.dark`
 * class is the single light/dark switch and `[data-theme-style]` on
 * `<html>` picks the skin token block (see `src/styles.css`, mirrored from
 * `app/sidepanel/style.css`). Loads the stored preference, follows the OS
 * when theme is `system`, and reloads when `reloadKey` changes (tab
 * return), like the shell's game-flag load. A load that resolves after a
 * local edit never clobbers the newer value (generation guard).
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import type { RiffStorage, ThemeMode, ThemeStyle } from '@riff/lib/storage';

import { afterLaunch } from '@/app/launch-screen';
import { setSystemBarsStyle } from '@/platform/system-bars';
import { resolveDark } from '@/state/settings-view';

export type Appearance = {
  theme: ThemeMode;
  skin: ThemeStyle;
  setTheme: (theme: ThemeMode) => void;
  setSkin: (skin: ThemeStyle) => void;
};

function systemPrefersDark(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  );
}

export function useAppearance(
  storage: RiffStorage,
  reloadKey: unknown,
): Appearance {
  const [theme, setThemeState] = useState<ThemeMode>('system');
  const [skin, setSkinState] = useState<ThemeStyle>('notebook');
  const [mediaDark, setMediaDark] = useState<boolean>(systemPrefersDark);
  const editGenerationRef = useRef(0);

  const setTheme = useCallback((next: ThemeMode) => {
    editGenerationRef.current += 1;
    setThemeState(next);
  }, []);
  const setSkin = useCallback((next: ThemeStyle) => {
    editGenerationRef.current += 1;
    setSkinState(next);
  }, []);

  useEffect(() => {
    const generationAtLoad = editGenerationRef.current;
    let cancelled = false;
    void storage
      .getIndex()
      .then((index) => {
        if (cancelled) return;
        // A slower load must not overwrite a toggle made in the meantime.
        if (editGenerationRef.current !== generationAtLoad) return;
        setThemeState(index.settings.theme);
        setSkinState(index.settings.themeStyle);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [reloadKey, storage]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event: MediaQueryListEvent) => setMediaDark(event.matches);
    setMediaDark(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const dark = resolveDark(theme, mediaDark);
    const root = document.documentElement;
    root.classList.toggle('dark', dark);
    root.dataset.themeStyle = skin;
    root.style.colorScheme = dark ? 'dark' : 'light';
    // The launch screen follows the device, and so do the bars over it.
    afterLaunch(() => void setSystemBarsStyle(theme, dark));
  }, [mediaDark, skin, theme]);

  return { theme, skin, setTheme, setSkin };
}
