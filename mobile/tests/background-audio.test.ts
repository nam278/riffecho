import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const plugin = {
    start: vi.fn(async (_options: { title: string }): Promise<void> => {}),
    stop: vi.fn(async (): Promise<void> => {}),
    requestNotificationPermission: vi.fn(async () => ({ granted: true })),
    hold: vi.fn(async (_options: { on: boolean }): Promise<void> => {}),
    setDeadline: vi.fn(async (_options: { at: number }): Promise<void> => {}),
    clearDeadline: vi.fn(async (): Promise<void> => {}),
    addListener: vi.fn(
      async (_event: string, _listener: () => void) => ({
        remove: async () => undefined,
      }),
    ),
  };
  return {
    plugin,
    registeredName: { value: '' },
    native: { value: true },
  };
});

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => mocks.native.value },
  registerPlugin: (name: string) => {
    mocks.registeredName.value = name;
    return mocks.plugin;
  },
}));

import {
  addBackgroundAudioDeadlineListener,
  addBackgroundAudioStopListener,
  clearBackgroundAudioDeadline,
  requestBackgroundAudioNotificationPermission,
  setBackgroundAudioDeadline,
  setBackgroundAudioHold,
  startBackgroundAudio,
  stopBackgroundAudio,
} from '@/platform/background-audio';
import {
  isBackgroundAudioPlaybackState,
  shouldKeepVideoPlayingInBackground,
} from '@/state/background-audio';

beforeEach(() => {
  mocks.native.value = true;
  mocks.plugin.start.mockReset().mockResolvedValue(undefined);
  mocks.plugin.stop.mockReset().mockResolvedValue(undefined);
  mocks.plugin.requestNotificationPermission
    .mockReset()
    .mockResolvedValue({ granted: true });
  mocks.plugin.addListener.mockReset().mockResolvedValue({
    remove: async () => undefined,
  });
});

describe('background audio rules', () => {
  it('treats only PLAYING and BUFFERING as active playback states', () => {
    expect(isBackgroundAudioPlaybackState(1)).toBe(true);
    expect(isBackgroundAudioPlaybackState(3)).toBe(true);
    for (const state of [-1, 0, 2, 5]) {
      expect(isBackgroundAudioPlaybackState(state)).toBe(false);
    }
  });

  it('keeps video playing in background only in Xem with the toggle on', () => {
    expect(
      shouldKeepVideoPlayingInBackground({
        watching: true,
        backgroundAudioEnabled: true,
        playerState: 1,
      }),
    ).toBe(true);
    expect(
      shouldKeepVideoPlayingInBackground({
        watching: true,
        backgroundAudioEnabled: true,
        playerState: 3,
      }),
    ).toBe(true);
    expect(
      shouldKeepVideoPlayingInBackground({
        watching: false,
        backgroundAudioEnabled: true,
        playerState: 1,
      }),
    ).toBe(false);
    expect(
      shouldKeepVideoPlayingInBackground({
        watching: true,
        backgroundAudioEnabled: false,
        playerState: 1,
      }),
    ).toBe(false);
    expect(
      shouldKeepVideoPlayingInBackground({
        watching: true,
        backgroundAudioEnabled: true,
        playerState: 2,
      }),
    ).toBe(false);
    expect(
      shouldKeepVideoPlayingInBackground({
        watching: true,
        backgroundAudioEnabled: true,
        playerState: 0,
      }),
    ).toBe(false);
  });

  it('keeps the video alive while a hidden platform pause is being undone', () => {
    expect(
      shouldKeepVideoPlayingInBackground({
        watching: true,
        backgroundAudioEnabled: true,
        playerState: 2,
        hiddenResumePending: true,
      }),
    ).toBe(true);
    expect(
      shouldKeepVideoPlayingInBackground({
        watching: true,
        backgroundAudioEnabled: true,
        playerState: 1,
        hiddenResumePending: true,
      }),
    ).toBe(true);
    expect(
      shouldKeepVideoPlayingInBackground({
        watching: false,
        backgroundAudioEnabled: true,
        playerState: 2,
        hiddenResumePending: true,
      }),
    ).toBe(false);
    expect(
      shouldKeepVideoPlayingInBackground({
        watching: true,
        backgroundAudioEnabled: false,
        playerState: 2,
        hiddenResumePending: true,
      }),
    ).toBe(false);
    expect(
      shouldKeepVideoPlayingInBackground({
        watching: true,
        backgroundAudioEnabled: true,
        playerState: 2,
        hiddenResumePending: false,
      }),
    ).toBe(false);
  });
});

describe('background audio plugin wrapper', () => {
  it('registers the BackgroundAudio plugin and passes the notification title', async () => {
    expect(mocks.registeredName.value).toBe('BackgroundAudio');
    await startBackgroundAudio('Daily English');
    expect(mocks.plugin.start).toHaveBeenCalledWith({ title: 'Daily English' });
    await stopBackgroundAudio();
    expect(mocks.plugin.stop).toHaveBeenCalledTimes(1);
  });

  it('defaults the title to RiffEcho', async () => {
    await startBackgroundAudio();
    expect(mocks.plugin.start).toHaveBeenCalledWith({ title: 'RiffEcho' });
  });

  it('serializes stop behind an in-flight start so the session cannot leak', async () => {
    let resolveStart!: () => void;
    mocks.plugin.start.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveStart = resolve;
        }),
    );

    const start = startBackgroundAudio('A');
    const stop = stopBackgroundAudio();
    await Promise.resolve();
    expect(mocks.plugin.start).toHaveBeenCalledTimes(1);
    expect(mocks.plugin.stop).not.toHaveBeenCalled();

    resolveStart();
    await Promise.all([start, stop]);
    expect(mocks.plugin.stop).toHaveBeenCalledTimes(1);
  });

  it('does not wedge the queue when a native call rejects', async () => {
    mocks.plugin.start.mockRejectedValueOnce(new Error('not allowed'));
    await expect(startBackgroundAudio('A')).rejects.toThrow('not allowed');
    await expect(stopBackgroundAudio()).resolves.toBeUndefined();
    expect(mocks.plugin.stop).toHaveBeenCalledTimes(1);
  });

  it('is a harmless no-op outside native', async () => {
    mocks.native.value = false;
    await expect(startBackgroundAudio('A')).resolves.toBeUndefined();
    await expect(stopBackgroundAudio()).resolves.toBeUndefined();
    await expect(
      requestBackgroundAudioNotificationPermission(),
    ).resolves.toBe(false);
    const handle = await addBackgroundAudioStopListener(() => undefined);
    await expect(handle.remove()).resolves.toBeUndefined();
    expect(mocks.plugin.start).not.toHaveBeenCalled();
    expect(mocks.plugin.stop).not.toHaveBeenCalled();
    expect(mocks.plugin.requestNotificationPermission).not.toHaveBeenCalled();
    expect(mocks.plugin.addListener).not.toHaveBeenCalled();
  });

  it('requests notification permission and reports denials/errors as false', async () => {
    await expect(
      requestBackgroundAudioNotificationPermission(),
    ).resolves.toBe(true);
    mocks.plugin.requestNotificationPermission.mockResolvedValueOnce({
      granted: false,
    });
    await expect(
      requestBackgroundAudioNotificationPermission(),
    ).resolves.toBe(false);
    mocks.plugin.requestNotificationPermission.mockRejectedValueOnce(
      new Error('denied'),
    );
    await expect(
      requestBackgroundAudioNotificationPermission(),
    ).resolves.toBe(false);
  });

  it('forwards the native stopRequested event and returns its handle', async () => {
    const stop = vi.fn();
    const handle = await addBackgroundAudioStopListener(stop);
    expect(mocks.plugin.addListener).toHaveBeenCalledWith(
      'stopRequested',
      expect.any(Function),
    );
    const listener = mocks.plugin.addListener.mock.calls[0]?.[1];
    listener?.();
    expect(stop).toHaveBeenCalledTimes(1);
    await expect(handle.remove()).resolves.toBeUndefined();
  });
});

describe('background audio over a video change and a sleep timer', () => {
  it('passes the hold and the deadline to the app, in order', async () => {
    mocks.plugin.hold.mockClear();
    mocks.plugin.setDeadline.mockClear();
    mocks.plugin.clearDeadline.mockClear();

    await setBackgroundAudioHold(true);
    await setBackgroundAudioDeadline(123);
    await clearBackgroundAudioDeadline();
    await addBackgroundAudioDeadlineListener(() => undefined);

    expect(mocks.plugin.hold).toHaveBeenCalledWith({ on: true });
    expect(mocks.plugin.setDeadline).toHaveBeenCalledWith({ at: 123 });
    expect(mocks.plugin.clearDeadline).toHaveBeenCalledTimes(1);
    expect(mocks.plugin.addListener).toHaveBeenCalledWith(
      'deadline',
      expect.any(Function),
    );
  });

  it('does nothing off the native app', async () => {
    mocks.native.value = false;
    mocks.plugin.hold.mockClear();
    mocks.plugin.setDeadline.mockClear();

    await setBackgroundAudioHold(true);
    await setBackgroundAudioDeadline(123);
    const handle = await addBackgroundAudioDeadlineListener(() => undefined);
    await handle.remove();

    expect(mocks.plugin.hold).not.toHaveBeenCalled();
    expect(mocks.plugin.setDeadline).not.toHaveBeenCalled();
  });
});
