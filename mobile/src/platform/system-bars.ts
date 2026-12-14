import { Capacitor, SystemBars } from '@capacitor/core';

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
