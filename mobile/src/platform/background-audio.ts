/**
 * TS wrapper for the in-repo `BackgroundAudio` Capacitor plugin (mobile
 * spec §8.8): iOS activates the `.playback` AVAudioSession while Xem is
 * playing (with Info.plist `UIBackgroundModes: audio`), and Android runs
 * a `mediaPlayback` foreground service with an ongoing notification
 * whose "Mở ứng dụng"/"Dừng" actions keep the learner in control.
 *
 * Every call is queued in order so a stop queued from an effect cleanup
 * cannot land before an in-flight start and leave the native session
 * running. Off-native (web dev, unit tests) every call is a harmless
 * no-op; native failures are surfaced to the caller to swallow.
 */
import {
  Capacitor,
  registerPlugin,
  type PluginListenerHandle,
} from '@capacitor/core';

export type BackgroundAudioStopEvent = Record<string, never>;

interface BackgroundAudioPlugin {
  start(options: { title: string }): Promise<void>;
  stop(): Promise<void>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
  hold(options: { on: boolean }): Promise<void>;
  setDeadline(options: { at: number }): Promise<void>;
  clearDeadline(): Promise<void>;
  addListener(
    eventName: 'stopRequested' | 'deadline',
    listener: (event: BackgroundAudioStopEvent) => void,
  ): Promise<PluginListenerHandle>;
}

const nativePlugin = registerPlugin<BackgroundAudioPlugin>('BackgroundAudio');

let queue: Promise<void> = Promise.resolve();

function enqueueNative(op: () => Promise<void>): Promise<void> {
  const run = queue.then(op, op);
  queue = run.catch(() => undefined);
  return run;
}

function isNative(): boolean {
  return Capacitor.isNativePlatform();
}

export function startBackgroundAudio(title = 'RiffEcho'): Promise<void> {
  if (!isNative()) return Promise.resolve();
  return enqueueNative(() => nativePlugin.start({ title }));
}

export function stopBackgroundAudio(): Promise<void> {
  if (!isNative()) return Promise.resolve();
  return enqueueNative(() => nativePlugin.stop());
}

/**
 * Background time over a gap with no sound, between two videos (iOS; the
 * Android service holds the process by itself).
 */
export function setBackgroundAudioHold(on: boolean): Promise<void> {
  if (!isNative()) return Promise.resolve();
  return enqueueNative(() => nativePlugin.hold({ on }));
}

/**
 * **Hẹn giờ tắt** on the app's own clock: a page out of sight can run its
 * timers late. It rings `deadline`; unanswered and out of sight, the app
 * pauses the video itself. `at` is in epoch milliseconds.
 */
export function setBackgroundAudioDeadline(at: number): Promise<void> {
  if (!isNative()) return Promise.resolve();
  return enqueueNative(() => nativePlugin.setDeadline({ at }));
}

export function clearBackgroundAudioDeadline(): Promise<void> {
  if (!isNative()) return Promise.resolve();
  return enqueueNative(() => nativePlugin.clearDeadline());
}

export function addBackgroundAudioDeadlineListener(
  listener: () => void,
): Promise<PluginListenerHandle> {
  if (!isNative()) {
    return Promise.resolve({ remove: async () => undefined });
  }
  return nativePlugin.addListener('deadline', () => listener());
}

/**
 * Android 13+ needs POST_NOTIFICATIONS before the foreground-service
 * notification shows its "Dừng" action. Called when the learner turns
 * the opt-in setting on (a real tap); a denial never blocks playback.
 * Resolves true only when native reports the permission already granted
 * (always true on iOS and Android < 13); resolves false off-native or on
 * a first Android 13+ request while the system prompt is still pending.
 * Callers must not gate playback on this value.
 */
export async function requestBackgroundAudioNotificationPermission(): Promise<boolean> {
  if (!isNative()) return false;
  try {
    const result = await nativePlugin.requestNotificationPermission();
    return result?.granted === true;
  } catch {
    return false;
  }
}

/**
 * Subscribe to the Android notification's "Dừng" action. The native
 * service has already stopped itself before broadcasting; the listener
 * pauses the YouTube adapter so playback cannot keep going unobserved.
 */
export function addBackgroundAudioStopListener(
  listener: () => void,
): Promise<PluginListenerHandle> {
  if (!isNative()) {
    return Promise.resolve({ remove: async () => undefined });
  }
  return nativePlugin.addListener('stopRequested', () => listener());
}
