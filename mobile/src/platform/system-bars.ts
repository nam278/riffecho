import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';

import type { ThemeMode } from '@riff/lib/storage';

/**
 * Hide/show the native system bars (status bar + navigation/gesture bar)
 * for the app-owned fullscreen stage. Best-effort: no-op on the web/test
 * environment and swallows native errors so bars never break fullscreen.
 */
export async function setSystemBarsHidden(hidden: boolean): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    return;
  }
  try {
    if (hidden) {
      await SystemBars.hide();
    } else {
      await SystemBars.show();
    }
  } catch {
    // Best-effort; the fullscreen stage still works without immersive bars.
  }
}

/**
 * Style the system bar text after the APP theme, not the device one
 * (app light on a dark device otherwise gets white status text on a
 * light page). `system` leaves it to the device. Best-effort.
 */
export async function setSystemBarsStyle(
  theme: ThemeMode,
  dark: boolean,
): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    return;
  }
  const style =
    theme === 'system'
      ? SystemBarsStyle.Default
      : dark
        ? SystemBarsStyle.Dark
        : SystemBarsStyle.Light;
  try {
    await SystemBars.setStyle({ style });
  } catch {
    // Best-effort; the bars keep the device style.
  }
}
