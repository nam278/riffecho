/**
 * Opt-in background audio for Xem (mobile spec §8.8). While the learner
 * is in Xem with `Settings.backgroundAudio` on and the YouTube player is
 * playing (or buffering a play), keep the native audio session (iOS)
 * or media-playback foreground service (Android) alive. Stop it on
 * pause/end, mode change, setting off, leaving the Player or unmount.
 * Nothing auto-resumes on foreground return; returning just re-reads the
 * player's real state. The Android notification's "Dừng" action pauses
 * the current adapter and stops the native session.
 *
 * Android WebView also pauses an HTML `<video>` (the YouTube IFrame's
 * media element) and fires visibilitychange as soon as the page becomes
 * hidden, even while the foreground service keeps the process alive; with
 * real YouTube the player pauses too. The Android app prevents that state
 * while the service is active (`BackgroundAudioWebView`: page stays
 * visible). This hook keeps a fallback for any WebView that still hides
 * during a transition (race before the service starts, other platform):
 * when the hidden transition starts from PLAYING/BUFFERING it keeps the
 * native session up and calls `play()` again to undo that platform pause
 * (once per background transition). If the resume never reaches an active
 * state the session stops; a later pause while backgrounded is a normal
 * stop, never another resume.
 *
 * `holding` keeps the session over the gap between one video and the next
 * (**Tự chuyển video**, a step still loading): it is never stopped and
 * started again there, which Android refuses from the background. Over that
 * gap background time is asked for too, which iOS needs with no sound.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { App } from '@capacitor/app';
import type { PluginListenerHandle } from '@capacitor/core';

import {
  addBackgroundAudioStopListener,
  setBackgroundAudioHold,
  startBackgroundAudio,
  stopBackgroundAudio,
} from '@/platform/background-audio';
import type { PlayerAdapter } from '@/platform/player';
import { isBackgroundAudioPlaybackState } from '@/state/background-audio';

/** Fallback check when a platform pause does not emit a state event. */
const RESUME_CHECK_MS = 250;
/** How long a hidden transition can wait for the platform pause. */
const HIDDEN_PAUSE_WINDOW_MS = 1_500;
/** Stop the session if the resume never reaches PLAYING/BUFFERING. */
const RESUME_TIMEOUT_MS = 2_000;

export function useBackgroundAudio(input: {
  adapter: PlayerAdapter | null;
  title: string;
  watching: boolean;
  enabled: boolean;
  /** The next video is coming: keep a running session. */
  holding?: boolean;
  /** The notification's "Dừng", for whatever else would play on. */
  onStopRequested?: () => void;
}): {
  /** A platform hidden-pause is being undone. */
  isResumingAfterHiddenPause: () => boolean;
  /** A pause on its way is meant: true when a resume was to undo it. */
  stayPaused: () => boolean;
} {
  const { adapter, title, watching, enabled, holding = false } = input;
  const stopRequestedRef = useRef(input.onStopRequested);
  stopRequestedRef.current = input.onStopRequested;
  const [playbackActive, setPlaybackActive] = useState(false);
  const adapterRef = useRef<PlayerAdapter | null>(adapter);
  const watchingRef = useRef(watching);
  const enabledRef = useRef(enabled);
  const playbackActiveRef = useRef(false);
  /** True from the first hidden/background event until returning visible/active. */
  const backgroundedRef = useRef(false);
  /** A hidden transition from playing is being kept alive / resumed. */
  const hiddenResumeRef = useRef(false);
  const resumeAttemptedRef = useRef(false);
  const hiddenPauseSeenRef = useRef(false);
  const checkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const windowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  adapterRef.current = adapter;
  watchingRef.current = watching;
  enabledRef.current = enabled;

  const setActive = (next: boolean) => {
    playbackActiveRef.current = next;
    setPlaybackActive(next);
  };

  const clearTimer = (ref: { current: ReturnType<typeof setTimeout> | null }) => {
    if (ref.current !== null) {
      clearTimeout(ref.current);
      ref.current = null;
    }
  };

  const endHiddenResume = () => {
    hiddenResumeRef.current = false;
    resumeAttemptedRef.current = false;
    hiddenPauseSeenRef.current = false;
    clearTimer(checkTimerRef);
    clearTimer(windowTimerRef);
    clearTimer(failTimerRef);
  };

  const attemptResume = () => {
    if (!hiddenResumeRef.current || resumeAttemptedRef.current) return;
    const current = adapterRef.current;
    if (current === null) return;
    resumeAttemptedRef.current = true;
    try {
      void current.play().catch(() => undefined);
    } catch {
      // The fail timer below stops the session if state never becomes active.
    }
    if (failTimerRef.current === null) {
      failTimerRef.current = setTimeout(() => {
        failTimerRef.current = null;
        if (!hiddenResumeRef.current) return;
        const state = adapterRef.current?.getState() ?? -1;
        if (isBackgroundAudioPlaybackState(state)) {
          endHiddenResume();
          return;
        }
        endHiddenResume();
        setActive(false);
      }, RESUME_TIMEOUT_MS);
    }
  };

  const armHiddenResume = () => {
    if (hiddenResumeRef.current) return;
    hiddenResumeRef.current = true;
    resumeAttemptedRef.current = false;
    hiddenPauseSeenRef.current = false;
    if (checkTimerRef.current === null) {
      checkTimerRef.current = setTimeout(() => {
        checkTimerRef.current = null;
        if (!hiddenResumeRef.current || resumeAttemptedRef.current) return;
        const state = adapterRef.current?.getState() ?? -1;
        if (!isBackgroundAudioPlaybackState(state)) attemptResume();
      }, RESUME_CHECK_MS);
    }
    if (windowTimerRef.current === null) {
      windowTimerRef.current = setTimeout(() => {
        windowTimerRef.current = null;
        if (!hiddenResumeRef.current || resumeAttemptedRef.current) return;
        // The platform never paused the player for this hidden transition.
        endHiddenResume();
      }, HIDDEN_PAUSE_WINDOW_MS);
    }
  };

  const noteBackgroundIntent = () => {
    if (backgroundedRef.current) return;
    backgroundedRef.current = true;
    if (!watchingRef.current || !enabledRef.current) return;
    const current = adapterRef.current;
    if (current === null) return;
    const state = current.getState();
    const activeNow = isBackgroundAudioPlaybackState(state);
    if (!activeNow && !(document.hidden && playbackActiveRef.current)) return;
    armHiddenResume();
  };

  const handleForeground = () => {
    backgroundedRef.current = false;
    endHiddenResume();
    const current = adapterRef.current;
    setActive(
      current !== null && isBackgroundAudioPlaybackState(current.getState()),
    );
  };

  const handleAdapterState = (state: number) => {
    if (isBackgroundAudioPlaybackState(state)) {
      // A post-pause state is the successful resume; without a pause (or
      // attempt) keep any hidden window open for a delayed platform pause.
      if (
        hiddenResumeRef.current &&
        (resumeAttemptedRef.current || hiddenPauseSeenRef.current)
      ) {
        endHiddenResume();
      }
      setActive(true);
      return;
    }
    if (state === 2 && hiddenResumeRef.current) {
      // Keep the session alive while the platform hidden-pause is undone.
      hiddenPauseSeenRef.current = true;
      if (!resumeAttemptedRef.current) attemptResume();
      return;
    }
    if (
      state === 2 &&
      document.hidden &&
      watchingRef.current &&
      enabledRef.current &&
      playbackActiveRef.current &&
      !backgroundedRef.current
    ) {
      // Hidden pause arrived without the visibility/app-intent path.
      backgroundedRef.current = true;
      armHiddenResume();
      hiddenPauseSeenRef.current = true;
      attemptResume();
      return;
    }
    endHiddenResume();
    setActive(false);
  };

  // Track raw player state independently of the 100ms Xem poll, which
  // skips ticks while document.hidden. PLAYING/BUFFERING stay one active
  // session so a mid-playback buffer never stops/restarts native audio.
  useEffect(() => {
    if (adapter === null) {
      endHiddenResume();
      setActive(false);
      return;
    }
    handleAdapterState(adapter.getState());
    const unsubscribe = adapter.onStateChange(handleAdapterState);
    return () => {
      unsubscribe();
      endHiddenResume();
    };
    // Hooks read live values through refs; the adapter subscription is
    // the only identity that should resubscribe here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adapter]);

  // Hidden transition + foreground resync. The capture listener sets the
  // resume intent before the WebView pauses its media element; state
  // events can be missed while hidden, so App/visibility foreground
  // return re-reads the player without ever playing it.
  useEffect(() => {
    if (adapter === null) return;
    let cancelled = false;
    let handle: PluginListenerHandle | undefined;
    const onVisibility = () => {
      if (document.hidden) noteBackgroundIntent();
      else handleForeground();
    };
    document.addEventListener('visibilitychange', onVisibility, true);
    void App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        handleForeground();
        return;
      }
      noteBackgroundIntent();
      if (!hiddenResumeRef.current || resumeAttemptedRef.current) return;
      const current = adapterRef.current;
      if (
        current !== null &&
        !isBackgroundAudioPlaybackState(current.getState())
      ) {
        attemptResume();
      }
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
      document.removeEventListener('visibilitychange', onVisibility, true);
      void handle?.remove().catch(() => undefined);
    };
    // Same refs-only handlers as the adapter subscription.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adapter]);

  // Android notification "Dừng": the native service already stopped
  // itself before broadcasting. Pause the YouTube adapter and drop the
  // active flag immediately so a missed state event cannot keep the
  // native session alive; a pending hidden-pause resume is cancelled so
  // the stop action cannot restart playback.
  useEffect(() => {
    let cancelled = false;
    let handle: PluginListenerHandle | undefined;
    void addBackgroundAudioStopListener(() => {
      endHiddenResume();
      stopRequestedRef.current?.();
      adapterRef.current?.pause();
      setActive(false);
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
    // Refs + setState only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Exposed to the Player's background handler: while a hidden-pause
  // resume is in flight the player may momentarily report PAUSED, but the
  // background handler must not pause it (or stop the dictation pass).
  const isResumingAfterHiddenPause = useCallback(
    () => hiddenResumeRef.current,
    [],
  );

  // Refs and setState only, so the first render's closure stays right.
  const stayPaused = useCallback(() => {
    const resuming = hiddenResumeRef.current;
    endHiddenResume();
    setActive(false);
    return resuming;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Holding only keeps a session that playback started.
  const startedRef = useRef(false);
  const active =
    watching &&
    enabled &&
    (playbackActive || (holding && startedRef.current));

  // Ahead of the session's effect: given back before the session is stopped.
  const changing = active && holding;
  useEffect(() => {
    if (!changing) return;
    void setBackgroundAudioHold(true).catch(() => undefined);
    return () => {
      void setBackgroundAudioHold(false).catch(() => undefined);
    };
  }, [changing]);
  useEffect(() => {
    if (!active) return;
    startedRef.current = true;
    return () => {
      startedRef.current = false;
      void stopBackgroundAudio().catch(() => undefined);
    };
  }, [active]);
  // A new title renames the running session.
  useEffect(() => {
    if (!active) return;
    void startBackgroundAudio(title || 'RiffEcho').catch(() => undefined);
  }, [active, title]);

  return { isResumingAfterHiddenPause, stayPaused };
}
