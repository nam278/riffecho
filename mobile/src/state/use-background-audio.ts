/**
 * Opt-in background audio for Xem (mobile spec §8.8). While the learner
 * is in Xem with `Settings.backgroundAudio` on and the YouTube player is
 * playing (or buffering a play), keep the native audio session (iOS)
 * or media-playback foreground service (Android) alive. Stop it on
 * pause/end, mode change, setting off, leaving the Player or unmount.
 * Nothing auto-resumes on foreground return; returning just re-reads the
 * player's real state. The Android notification's "Dừng" action pauses
 * the current adapter and stops the native session.
 */
import { useEffect, useRef, useState } from 'react';

import { App } from '@capacitor/app';
import type { PluginListenerHandle } from '@capacitor/core';

import {
  addBackgroundAudioStopListener,
  startBackgroundAudio,
  stopBackgroundAudio,
} from '@/platform/background-audio';
import type { PlayerAdapter } from '@/platform/player';
import { isBackgroundAudioPlaybackState } from '@/state/background-audio';

export function useBackgroundAudio(input: {
  adapter: PlayerAdapter | null;
  title: string;
  watching: boolean;
  enabled: boolean;
}): void {
  const { adapter, title, watching, enabled } = input;
  const [playbackActive, setPlaybackActive] = useState(false);
  const adapterRef = useRef<PlayerAdapter | null>(adapter);
  adapterRef.current = adapter;

  // Track raw player state independently of the 100ms Xem poll, which
  // skips ticks while document.hidden. PLAYING/BUFFERING stay one active
  // session so a mid-playback buffer never stops/restarts native audio.
  useEffect(() => {
    if (adapter === null) {
      setPlaybackActive(false);
      return;
    }
    const sync = (state: number) => {
      setPlaybackActive(isBackgroundAudioPlaybackState(state));
    };
    sync(adapter.getState());
    const unsubscribe = adapter.onStateChange(sync);
    return unsubscribe;
  }, [adapter]);

  // Foreground resync: state events can be missed while the WebView is
  // hidden/suspended, so re-read the player when the app returns. This
  // never plays the video — only reconciles the native session.
  useEffect(() => {
    if (adapter === null) return;
    let cancelled = false;
    let handle: PluginListenerHandle | undefined;
    void App.addListener('appStateChange', ({ isActive }) => {
      if (!isActive || cancelled) return;
      setPlaybackActive(isBackgroundAudioPlaybackState(adapter.getState()));
    })
      .then((next) => {
        if (cancelled) {
          void next.remove().catch(() => undefined);
        } else {
          handle = next;
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      void handle?.remove().catch(() => undefined);
    };
  }, [adapter]);

  // Android notification "Dừng": the native service already stopped
  // itself before broadcasting. Pause the YouTube adapter and drop the
  // active flag immediately so a missed state event cannot keep the
  // native session alive.
  useEffect(() => {
    let cancelled = false;
    let handle: PluginListenerHandle | undefined;
    void addBackgroundAudioStopListener(() => {
      adapterRef.current?.pause();
      setPlaybackActive(false);
    })
      .then((next) => {
        if (cancelled) {
          void next.remove().catch(() => undefined);
        } else {
          handle = next;
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      void handle?.remove().catch(() => undefined);
    };
  }, []);

  const active = watching && enabled && playbackActive;

  useEffect(() => {
    if (!active) return;
    void startBackgroundAudio(title || 'RiffEcho').catch(() => undefined);
    return () => {
      void stopBackgroundAudio().catch(() => undefined);
    };
  }, [active, title]);
}
