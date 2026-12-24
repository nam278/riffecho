/**
 * Xem (watch) playback state over the mounted player: a 100ms clock poll
 * yields the active sentence, play/pause and the ad heuristic; taps seek;
 * the active segment is saved for resume. Inert unless `enabled` (watch
 * mode) so dictation/practice modes do not poll or overwrite progress.
 * The clock poll is skipped while the app is backgrounded (document hidden
 * or Capacitor appStateChange inactive, since background audio keeps the
 * Android WebView page visible). The 100ms clock lives in a ref: state is
 * written only when the active sentence (or play/pause) actually changes,
 * because a 10x/s setState
 * re-rendered the whole 158-row transcript and made taps sluggish on
 * Android while Xem played (Luyện, where the clock is inert, stayed
 * responsive — owner report 2026-12-13).
 * Entering Xem autoplays once per mounted adapter (owner 2026-12-13):
 * the first time the hook is enabled with a ready adapter it plays
 * and marks that adapter attempted immediately — so a play the
 * autoplay policy refuses (PLAYING never arrives) is not retried on
 * later returns to Xem, and mode round-trips never replay.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { Segment } from '@riff/lib/messages';
import type { RiffStorage } from '@riff/lib/storage';

import type { PlayerAdapter } from '@/platform/player';
import { onAppStateChange } from '@/platform/app-lifecycle';
import { saveActiveSegment } from '@/state/library';
import type { PlayerState } from '@/state/use-player';
import {
  activeSegmentIndexAt,
  isAdJump,
  seekTargetMs,
  type ClockSample,
} from '@/state/watch';

const POLL_MS = 100;
const REPOLL_MS = 150;
const PLAYING = 1;
const PAUSED = 2;
const BUFFERING = 3;
const CUED = 5;
const NO_SEGMENTS: Segment[] = [];

export type WatchState = {
  player: PlayerState;
  segments: Segment[];
  playing: boolean;
  paused: boolean;
  activeIndex: number;
  adSuspected: boolean;
  seekToSegment: (index: number) => void;
};

export function useWatchPlayer(
  storage: RiffStorage,
  videoId: string,
  player: PlayerState,
  enabled: boolean,
): WatchState {
  const [trackedIndex, setTrackedIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [adSuspected, setAdSuspected] = useState(false);
  // Same-value setState is allowed to render once more to confirm the
  // bailout, which at 10 polls/s is exactly the churn this hook avoids.
  // Each value is mirrored in a ref and only written to state when it
  // actually changes, so an idle tick never reaches the scheduler.
  const trackedIndexRef = useRef(-1);
  const playingRef = useRef(false);
  const pausedRef = useRef(false);
  const adSuspectedRef = useRef(false);
  const commitIndex = (next: number): void => {
    if (trackedIndexRef.current === next) return;
    trackedIndexRef.current = next;
    setTrackedIndex(next);
  };
  const commitPlaying = (next: boolean): void => {
    if (playingRef.current === next) return;
    playingRef.current = next;
    setPlaying(next);
  };
  const commitPaused = (next: boolean): void => {
    if (pausedRef.current === next) return;
    pausedRef.current = next;
    setPaused(next);
  };
  const commitAd = (next: boolean): void => {
    if (adSuspectedRef.current === next) return;
    adSuspectedRef.current = next;
    setAdSuspected(next);
  };
  const previousSample = useRef<ClockSample | null>(null);
  const autoStartedAdapterRef = useRef<PlayerAdapter | null>(null);
  const savedIndexRef = useRef(-1);
  const repollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollRef = useRef<() => void>(() => undefined);
  // While opt-in background audio plays in Xem, Android keeps the WebView
  // page visible (so YouTube does not pause), so document.hidden cannot
  // gate background work. Track Capacitor's Activity lifecycle instead.
  const appActiveRef = useRef(true);

  const adapter = player.status === 'ready' ? player.adapter : null;
  const segments = useMemo<Segment[]>(() => {
    const video =
      player.status === 'ready'
        ? player.video
        : player.status === 'loading'
          ? player.opened?.video
          : undefined;
    // The same array while loading and ready, so nothing restarts over it.
    return video?.transcript.segments ?? NO_SEGMENTS;
  }, [player]);

  const poll = useCallback(() => {
    if (adapter === null) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (!appActiveRef.current) return;
    const sample: ClockSample = {
      timeMs: adapter.getTimeMs(),
      durationMs: adapter.getDurationMs(),
    };
    const previous = previousSample.current;
    const jumped = isAdJump(previous, sample);
    previousSample.current = sample;
    // Apply the ad signal BEFORE the paused-skip below: a native-control
    // seek/duration change while paused flags once, and a settled re-poll
    // must be able to clear it — otherwise the overlay latches hidden until
    // play. Only between-poll signals (§8.2) count, so the stored transcript
    // duration can never latch an ad on its own.
    commitAd(jumped);
    const paused = adapter.isPaused();
    commitPaused(paused);
    // While paused the interval does not run, so a jump caught on the last
    // settle event would never clear: schedule ONE re-poll shortly after;
    // the settled sample (unchanged clock) evaluates false and clears it.
    if (paused && jumped && repollTimerRef.current === null) {
      repollTimerRef.current = setTimeout(() => {
        repollTimerRef.current = null;
        pollRef.current();
      }, REPOLL_MS);
    }
    // While paused with an unchanged clock there is nothing new to show;
    // skipping the work also keeps a paused Xem render-free.
    if (
      paused &&
      previous !== null &&
      sample.timeMs === previous.timeMs &&
      sample.durationMs === previous.durationMs
    ) {
      return;
    }
    // The highlight is the only rendered product of the clock: write
    // state solely when the active sentence changes (React bails out on
    // an equal boolean too), never on every 100ms tick.
    commitIndex(activeSegmentIndexAt(segments, sample.timeMs));
    commitPlaying(!paused);
  }, [adapter, segments]);
  // Latest poll for the one-shot re-poll timer (stable identity per adapter).
  pollRef.current = poll;

  useEffect(
    () =>
      onAppStateChange((isActive) => {
        appActiveRef.current = isActive;
      }),
    [],
  );

  // Autoplay once per adapter on entering Xem (see header). The
  // adapter is marked attempted up front — not when PLAYING is seen —
  // because on the refused-autoplay path PLAYING never arrives and a
  // PLAYING-armed guard would re-attempt on every return to Xem. A
  // play issued the moment the adapter becomes ready can land before
  // the YouTube player has cued (verified on the iOS simulator:
  // silently ignored), so within this first Xem entry playback is
  // retried on the buffering/cued states — still inside the opening
  // tap's activation window — and the retries stop once PLAYING is
  // seen. Attempts are capped; a play the WebView policy rejects
  // leaves the native controls (and the overlay Play) in charge.
  useEffect(() => {
    if (!enabled || adapter === null) return;
    if (autoStartedAdapterRef.current === adapter) return;
    autoStartedAdapterRef.current = adapter;
    // `autoplay: 1` may already be PLAYING before this subscription
    // exists (state changes are not replayed to new listeners).
    if (adapter.getState() === PLAYING) return;
    let attempts = 0;
    const attempt = (): void => {
      if (attempts >= 5) return;
      attempts += 1;
      void adapter.play().catch(() => undefined);
    };
    attempt();
    const unsubscribe = adapter.onStateChange((state) => {
      if (state === PLAYING) {
        unsubscribe();
        return;
      }
      if (state === BUFFERING || state === CUED) {
        attempt();
      }
    });
    return unsubscribe;
  }, [adapter, enabled]);

  useEffect(() => {
    if (!enabled || adapter === null) return;
    previousSample.current = null;
    poll();
    const unsubscribe = adapter.onStateChange((state) => {
      commitPlaying(state === PLAYING);
      commitPaused(state === PAUSED);
      poll();
    });
    return () => {
      if (repollTimerRef.current !== null) {
        clearTimeout(repollTimerRef.current);
        repollTimerRef.current = null;
      }
      unsubscribe();
    };
  }, [adapter, enabled, poll]);

  // Clock poll runs only while playing (spec §8.2/§10: no polling when
  // paused or backgrounded); play resumes it via onStateChange above.
  useEffect(() => {
    if (!enabled || adapter === null || !playing) return;
    const timer = setInterval(poll, POLL_MS);
    return () => clearInterval(timer);
  }, [adapter, enabled, playing, poll]);

  const activeIndex = enabled ? trackedIndex : -1;

  useEffect(() => {
    if (!enabled || activeIndex < 0 || savedIndexRef.current === activeIndex) {
      return;
    }
    savedIndexRef.current = activeIndex;
    const segment = segments[activeIndex];
    if (segment) {
      void saveActiveSegment(storage, videoId, segment.id).catch(() => undefined);
    }
  }, [activeIndex, enabled, segments, storage, videoId]);

  const seekToSegment = useCallback(
    (index: number) => {
      const segment = segments[index];
      if (adapter === null || segment === undefined) return;
      previousSample.current = null;
      commitAd(false);
      adapter.seekTo(seekTargetMs(segment));
      void adapter.play().catch(() => undefined);
    },
    [adapter, segments],
  );

  return {
    player,
    segments,
    playing,
    paused,
    activeIndex,
    adSuspected: enabled && adSuspected,
    seekToSegment,
  };
}
