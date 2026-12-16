/**
 * Native app lifecycle (ticket #167): fires handlers when Capacitor
 * reports the app going to the background, before the OS suspends the
 * WebView and freezes JS, and when it returns to the foreground. Nothing
 * auto-resumes playback on foreground return (spec §4.10). Each function
 * returns an unsubscribe that removes the listener even if called before
 * registration settles.
 */
import { App } from '@capacitor/app';

export function onAppStateChange(
  onChange: (isActive: boolean) => void,
): () => void {
  const listener = App.addListener('appStateChange', ({ isActive }) => {
    onChange(isActive);
  }).catch(() => null);
  return () => {
    void listener.then((handle) => handle?.remove()).catch(() => undefined);
  };
}

export function onAppBackground(onBackground: () => void): () => void {
  return onAppStateChange((isActive) => {
    if (!isActive) onBackground();
  });
}
