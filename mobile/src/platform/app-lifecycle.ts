/**
 * Native app lifecycle (ticket #167): fires the handler when Capacitor
 * reports the app going to the background, before the OS suspends the
 * WebView and freezes JS. Returning to the foreground fires nothing —
 * playback never auto-resumes (spec §4.10). Returns an unsubscribe that
 * removes the listener even if called before registration settles.
 */
import { App } from '@capacitor/app';

export function onAppBackground(onBackground: () => void): () => void {
  const listener = App.addListener('appStateChange', ({ isActive }) => {
    if (!isActive) onBackground();
  }).catch(() => null);
  return () => {
    void listener.then((handle) => handle?.remove()).catch(() => undefined);
  };
}
