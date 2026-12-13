/**
 * Appearance (theme + skin) application: loads the stored preference,
 * follows the OS when theme is `system`, and stamps `dark` class +
 * `data-skin` + `color-scheme` on the document element so Tailwind dark
 * variants and the comic-press skin CSS apply app-wide. Reloads when
 * `reloadKey` changes (tab return), like the shell's game-flag load.
 */
import { useEffect, useState } from 'react';

import type { RiffStorage, ThemeMode, ThemeStyle } from '@riff/lib/storage';

import { effectiveSkin, resolveDark } from '@/state/settings-view';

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
  const [theme, setTheme] = useState<ThemeMode>('system');
  const [skin, setSkin] = useState<ThemeStyle>('notebook');
  const [mediaDark, setMediaDark] = useState<boolean>(systemPrefersDark);

  useEffect(() => {
    let cancelled = false;
    void storage
      .getIndex()
      .then((index) => {
        if (cancelled) return;
        setTheme(index.settings.theme);
        setSkin(index.settings.themeStyle);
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
    root.dataset.skin = effectiveSkin(skin);
    root.style.colorScheme = dark ? 'dark' : 'light';
  }, [mediaDark, skin, theme]);

  return { theme, skin, setTheme, setSkin };
}
