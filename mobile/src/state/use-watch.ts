/**
 * Xem (watch) playback state over the mounted player: a 100ms clock poll
 * yields the active sentence, play/pause and the ad heuristic; taps seek;
 * the active segment is saved for resume. Inert unless `enabled` (watch
 * mode) so dictation/practice modes do not poll or overwrite progress.
 * The ad notice compares the reported duration with the stored one; only a
 * video whose length is unknown falls back to the clock-jump heuristic.
 * `AD_WAIT_LIMIT_MS` of the ad playing, here or in a practice pass, stops the
 * stored length being believed on that player (see `stored-duration`).
 * While an ad is suspected no sentence is active: nothing is lit, scrolled to
 * or saved off the ad's clock. The resume point is saved only once this visit
 * has seen the video itself playing, not the 0 read before the resume seek.
 * A tap on play shows `starting` until the video runs, and `slow` after
 * `START_LIMIT_MS` without it (spec §8.2); not while an ad is up, or while
 * the player is unstarted right after one.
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
import {
  AD_WAIT_LIMIT_MS,
  countAdPlaying,
  doubtDuration,
  trustedDurationMs,
} from '@/state/stored-duration';
import type { PlayerState } from '@/state/use-player';
import {
  activeSegmentIndexAt,
  isAdJump,
  isForeignDuration,
  seekTargetMs,
  spokenSegmentIndexAt,
  type ClockSample,
} from '@/state/watch';

const POLL_MS = 100;
const REPOLL_MS = 150;
const START_LIMIT_MS = 12_000;
const UNSTARTED = -1;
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
  /** The last sentence that started, in a gap too; -1 before the first. */
  spokenIndex: number;
  adSuspected: boolean;
  /** The video itself (not an ad) has played since Xem was entered. */
  videoSeen: boolean;
  /** A tapped play has not started yet. */
  starting: boolean;
  /** A tapped play never started. */
  slow: boolean;
  play: () => void;
  /** Give up on the play being started. */
  cancelPlay: () => void;
  /**
   * A video on its way in is not to start by itself: stop asking it to play,
   * and pause it, whether the player has it yet or not.
   */
  halt: () => void;
  /** The next entry into Xem leaves the video as it is. */
  holdEntry: () => void;
  /** Lets a halted player start again. */
  releaseHalt: () => void;
  seekToSegment: (index: number) => void;
};

export function useWatchPlayer(
  storage: RiffStorage,
  videoId: string,
  player: PlayerState,
  enabled: boolean,
): WatchState {
  const [trackedIndex, setTrackedIndex] = useState(-1);
  const [spokenIndex, setSpokenIndex] = useState(-1);
  const spokenIndexRef = useRef(-1);
  const commitSpoken = (next: number): void => {
    if (spokenIndexRef.current === next) return;
    spokenIndexRef.current = next;
    setSpokenIndex(next);
  };
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [adSuspected, setAdSuspected] = useState(false);
  const [seenAdapter, setSeenAdapter] = useState<PlayerAdapter | null>(null);
  // Same-value setState is allowed to render once more to confirm the
  // bailout, which at 10 polls/s is exactly the churn this hook avoids.
  // Each value is mirrored in a ref and only written to state when it
  // actually changes, so an idle tick never reaches the scheduler.
  const trackedIndexRef = useRef(-1);
  const playingRef = useRef(false);
  const pausedRef = useRef(false);
  const adSuspectedRef = useRef(false);
  const seenAdapterRef = useRef<PlayerAdapter | null>(null);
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
  const commitSeen = (next: PlayerAdapter | null): void => {
    if (seenAdapterRef.current === next) return;
    seenAdapterRef.current = next;
    setSeenAdapter(next);
  };
  const commitAd = (next: boolean): void => {
    if (adSuspectedRef.current === next) return;
    adSuspectedRef.current = next;
    setAdSuspected(next);
  };
  const previousSample = useRef<ClockSample | null>(null);
  /** The player that showed an ad and has not played the video since. */
  const adSeenRef = useRef<PlayerAdapter | null>(null);
  const autoStartedAdapterRef = useRef<PlayerAdapter | null>(null);
  /** Stops the autoplay retries of the current adapter. */
  const endAttemptsRef = useRef<() => void>(() => undefined);
  /** `halt` came before the player did. */
  const haltNextRef = useRef(false);
  const holdEntryRef = useRef(false);
  const holdEntry = useCallback(() => {
    holdEntryRef.current = true;
  }, []);
  /** Lets the halted player start again. */
  const releaseHaltRef = useRef<() => void>(() => undefined);
  const releaseHalt = useCallback(() => releaseHaltRef.current(), []);
  const savedIndexRef = useRef(-1);
  const repollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollRef = useRef<() => void>(() => undefined);
  // While opt-in background audio plays in Xem, Android keeps the WebView
  // page visible (so YouTube does not pause), so document.hidden cannot
  // gate background work. Track Capacitor's Activity lifecycle instead.
  const appActiveRef = useRef(true);

  const [starting, setStartingState] = useState(false);
  const [slow, setSlowState] = useState(false);
  // Mirrored like the values above: a same-value write would still render.
  const startRef = useRef({ starting: false, slow: false });
  const setStarting = useCallback((next: boolean) => {
    if (startRef.current.starting === next) return;
    startRef.current.starting = next;
    setStartingState(next);
  }, []);
  const setSlow = useCallback((next: boolean) => {
    if (startRef.current.slow === next) return;
    startRef.current.slow = next;
    setSlowState(next);
  }, []);
  const startTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const adapter = player.status === 'ready' ? player.adapter : null;
  const storedDurationMs =
    player.status === 'ready' ? (player.video.durationMs ?? 0) : 0;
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
    const storedMs = trustedDurationMs(adapter, storedDurationMs);
    let jumped =
      storedMs > 0
        ? isForeignDuration(storedMs, sample.durationMs)
        : isAdJump(previous, sample);
    const playingNow = adapter.getState() === PLAYING;
    const onAd = jumped && storedMs > 0;
    if (onAd) {
      adSeenRef.current = adapter;
    } else if (!jumped && playingNow) {
      adSeenRef.current = null;
    }
    if (countAdPlaying(adapter, onAd, playingNow)) {
      doubtDuration(adapter);
      jumped = false;
    }
    previousSample.current = sample;
    // A clock read before the length is known may not be the video's.
    if (!jumped && playingNow && (storedMs <= 0 || sample.durationMs > 0)) {
      commitSeen(adapter);
    }
    const wasAd = adSuspectedRef.current;
    // Apply the ad signal BEFORE the paused-skip below, so a settled poll
    // can clear it — otherwise the overlay latches hidden until play.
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
      !jumped &&
      !wasAd &&
      previous !== null &&
      sample.timeMs === previous.timeMs &&
      sample.durationMs === previous.durationMs
    ) {
      return;
    }
    // The highlight is the only rendered product of the clock: write
    // state solely when the active sentence changes (React bails out on
    // an equal boolean too), never on every 100ms tick.
    commitIndex(jumped ? -1 : activeSegmentIndexAt(segments, sample.timeMs));
    // An ad's clock says nothing about the video: keep what was spoken.
    if (!jumped) {
      commitSpoken(spokenSegmentIndexAt(segments, sample.timeMs));
    }
    commitPlaying(!paused);
  }, [adapter, segments, storedDurationMs]);
  // Latest poll for the one-shot re-poll timer (stable identity per adapter).
  pollRef.current = poll;

  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  useEffect(
    () =>
      onAppStateChange((isActive) => {
        appActiveRef.current = isActive;
        // Back in Xem, the learner's own taps count again. Practice keeps
        // the halt: the phone's microphone prompt leaves and returns too.
        if (isActive && enabledRef.current) releaseHaltRef.current();
      }),
    [],
  );

  const keepPaused = useCallback((target: PlayerAdapter) => {
    releaseHaltRef.current();
    target.pause();
    // A video still loading can start in spite of that: once more, then.
    const stop = target.onStateChange((state) => {
      if (state !== PLAYING && state !== PAUSED) return;
      releaseHaltRef.current();
      if (state === PLAYING) target.pause();
    });
    releaseHaltRef.current = () => {
      releaseHaltRef.current = () => undefined;
      stop();
    };
  }, []);
  const adapterRef = useRef(adapter);
  adapterRef.current = adapter;
  const halt = useCallback(() => {
    endAttemptsRef.current();
    const current = adapterRef.current;
    if (current === null) haltNextRef.current = true;
    else keepPaused(current);
  }, [keepPaused]);

  // A halt set in a practice mode does not reach into Xem. Ahead of the
  // entry below, which may halt anew.
  useEffect(() => {
    if (!enabled) return;
    haltNextRef.current = false;
    releaseHaltRef.current();
  }, [enabled]);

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
    if (!enabled) haltNextRef.current = false;
    if (!enabled || adapter === null) return;
    if (holdEntryRef.current) {
      holdEntryRef.current = false;
      autoStartedAdapterRef.current = adapter;
      return;
    }
    if (autoStartedAdapterRef.current === adapter) return;
    autoStartedAdapterRef.current = adapter;
    if (haltNextRef.current) {
      haltNextRef.current = false;
      keepPaused(adapter);
      return;
    }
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
    endAttemptsRef.current = unsubscribe;
    return unsubscribe;
  }, [adapter, enabled, keepPaused]);

  useEffect(() => {
    if (!enabled) {
      // The next visit starts where the video is then, not at this sentence.
      commitIndex(-1);
      commitSeen(null);
      return;
    }
    if (adapter === null) return;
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
  // paused or backgrounded); play resumes it via onStateChange above. It
  // also runs while the ad notice is up: the cached player state can lag the
  // event, and the notice must leave when the video is back.
  useEffect(() => {
    if (!enabled || adapter === null || !(playing || adSuspected)) return;
    const timer = setInterval(poll, POLL_MS);
    return () => clearInterval(timer);
  }, [adapter, adSuspected, enabled, playing, poll]);

  const endStarting = useCallback(() => {
    if (startTimerRef.current !== null) {
      clearTimeout(startTimerRef.current);
      startTimerRef.current = null;
    }
    setStarting(false);
  }, [setStarting]);
  const awaitPlaying = useCallback(() => {
    if (adapter === null) return;
    endStarting();
    setSlow(false);
    if (adapter.getState() === PLAYING) return;
    setStarting(true);
    const arm = (moreWaits: number) => {
      startTimerRef.current = setTimeout(() => {
        startTimerRef.current = null;
        const state = adapter.getState();
        if (state === PLAYING) {
          setStarting(false);
          return;
        }
        const onAd =
          adSuspectedRef.current ||
          isForeignDuration(
            trustedDurationMs(adapter, storedDurationMs),
            adapter.getDurationMs(),
          );
        if (onAd) adSeenRef.current = adapter;
        const waitingOnAd =
          onAd || (state === UNSTARTED && adSeenRef.current === adapter);
        if (waitingOnAd && moreWaits > 0) {
          arm(moreWaits - 1);
          return;
        }
        setStarting(false);
        setSlow(true);
      }, START_LIMIT_MS);
    };
    arm(Math.ceil(AD_WAIT_LIMIT_MS / START_LIMIT_MS));
  }, [adapter, endStarting, setSlow, setStarting, storedDurationMs]);
  useEffect(() => {
    if (!enabled || adapter === null) return;
    const unsubscribe = adapter.onStateChange((state) => {
      if (state !== PLAYING) return;
      endStarting();
      setSlow(false);
    });
    return () => {
      unsubscribe();
      endStarting();
      setSlow(false);
    };
  }, [adapter, enabled, endStarting, setSlow]);
  const play = useCallback(() => {
    if (adapter === null) return;
    releaseHaltRef.current();
    void adapter.play().catch(() => undefined);
    awaitPlaying();
  }, [adapter, awaitPlaying]);
  const cancelPlay = useCallback(() => {
    adapter?.pause();
    endStarting();
  }, [adapter, endStarting]);

  // Another video in the same player starts with nothing lit or saved.
  const shownVideoRef = useRef(videoId);
  useEffect(() => {
    if (shownVideoRef.current === videoId) return;
    shownVideoRef.current = videoId;
    commitIndex(-1);
    commitSpoken(-1);
    savedIndexRef.current = -1;
  }, [videoId]);

  const activeIndex = enabled ? trackedIndex : -1;
  const videoSeen = enabled && adapter !== null && seenAdapter === adapter;

  useEffect(() => {
    if (
      !videoSeen ||
      activeIndex < 0 ||
      savedIndexRef.current === activeIndex
    ) {
      return;
    }
    savedIndexRef.current = activeIndex;
    const segment = segments[activeIndex];
    if (segment) {
      void saveActiveSegment(storage, videoId, segment.id).catch(() => undefined);
    }
  }, [activeIndex, segments, storage, videoId, videoSeen]);

  const seekToSegment = useCallback(
    (index: number) => {
      const segment = segments[index];
      if (adapter === null || segment === undefined) return;
      // The save above does not run for a sentence already lit, and the
      // background may have saved another since.
      if (index === trackedIndexRef.current) {
        void saveActiveSegment(storage, videoId, segment.id).catch(
          () => undefined,
        );
      }
      previousSample.current = null;
      commitAd(false);
      adapter.seekTo(seekTargetMs(segment));
      play();
    },
    [adapter, play, segments, storage, videoId],
  );

  return {
    player,
    segments,
    playing,
    paused,
    activeIndex,
    spokenIndex: enabled ? spokenIndex : -1,
    adSuspected: enabled && adSuspected,
    videoSeen,
    starting,
    slow,
    play,
    cancelPlay,
    halt,
    holdEntry,
    releaseHalt,
    seekToSegment,
  };
}
