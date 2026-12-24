import {
  Capacitor,
  registerPlugin,
  SystemBars,
  SystemBarsStyle,
} from '@capacitor/core';

import type { ThemeMode } from '@riff/lib/storage';

/**
 * App-local plugin (`ios/App/App/CapacitorView.swift`, Android's
 * `AppAppearancePlugin.java`). `setStyle` (iOS only) overrides the window's
 * interface style; `system` clears the override.
 */
interface AppAppearancePlugin {
  setStyle(options: { style: ThemeMode }): Promise<void>;
  /** Answers once nothing native covers the page. */
  whenUncovered(): Promise<void>;
}

const appAppearance = registerPlugin<AppAppearancePlugin>('AppAppearance');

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
 * Style the native chrome after the APP theme, not the device one (app
 * light on a dark device otherwise gets white status text on a light
 * page). The system bar text is styled on both platforms; iOS also
 * overrides the window, which is what the scroll-edge effect, the keyboard
 * and the area behind it follow. `system` hands both back to the device.
 * Best-effort.
 */
export async function setSystemBarsStyle(
  theme: ThemeMode,
  dark: boolean,
): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    return;
  }
  const appearance: ThemeMode =
    theme === 'system' ? 'system' : dark ? 'dark' : 'light';
  const style = {
    system: SystemBarsStyle.Default,
    dark: SystemBarsStyle.Dark,
    light: SystemBarsStyle.Light,
  }[appearance];
  // Both calls leave in this tick, so later theme changes cannot overtake.
  const calls = [SystemBars.setStyle({ style })];
  if (Capacitor.getPlatform() === 'ios') {
    calls.push(appAppearance.setStyle({ style: appearance }));
  }
  // A failure leaves that part on the device style.
  await Promise.allSettled(calls);
}

/** Resolves once the native launch screen is off the page; at once on web. */
export async function whenUncovered(): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    return;
  }
  try {
    await appAppearance.whenUncovered();
  } catch {
    // No native cover to wait for.
  }
}
