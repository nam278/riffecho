/**
 * Nghe chép one-pass playback over the shared player adapter: drives the
 * pure `lib/loop` state machine via `loop-runner` with requestAnimationFrame
 * (measuring frameMs for the dynamic stop safety). One pass only
 * (`repeats: 1`, `gapMs: 0`); replay is the learner pressing play again.
 * Inert unless `enabled` (practice modes).
 *
 * The IFrame `getCurrentTime()` is a cache that keeps the old position for a
 * while after a seek, so the runner is not fed until the clock lands near the
 * sentence start; otherwise a jump backwards reads as a finished pass. That
 * wait outlasts an ad (the start seek is sent again when it ends) but not
 * `AD_WAIT_LIMIT_MS`. A pass that cannot start, or whose clock leaves the
 * sentence, stops and is marked interrupted (spec §8.2).
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { LOOP_LEAD_MS } from '@riff/lib/loop';
import type { Segment } from '@riff/lib/messages';

import {
  createLoopRunner,
  type LoopRunner,
} from '@/platform/loop-runner';
import type { PlayerAdapter } from '@/platform/player';

const START_GRACE_MS = 1_000;
const PAUSED_STOP_MS = 2_000;
const BUFFERING = 3;
const UNSTARTED = -1;
/** Clock window around the sentence start that counts as a landed seek. */
const LANDED_BEFORE_MS = 650;
const LANDED_AFTER_MS = 1_000;
const LANDING_TIMEOUT_MS = 3_000;
/** A playing clock unchanged this long is an ad or a stall, not a bad seek. */
const FROZEN_MS = 1_000;
/** A duration this far short of the video's means an ad. */
const AD_DURATION_DELTA_MS = 1_500;
/** The longest one pass waits on an ad. */
const AD_WAIT_LIMIT_MS = 90_000;
/** Clock window around the sentence that a landed pass must stay in. */
const DRIFT_BEFORE_MS = 500;
const DRIFT_AFTER_MS = 1_500;

/**
 * The pending start seek; `since` is null until the runner has sent it.
 * `clockMs`/`movedAt` track when the reported clock last changed.
 */
type Landing = {
  startMs: number;
  endMs: number;
  since: number | null;
  clockMs: number;
  movedAt: number;
  adSeen: boolean;
  resent: boolean;
};

/** The longest duration one player has reported, which is the video's own. */
type VideoDuration = { adapter: PlayerAdapter | null; ms: number };

/**
 * Learn the video's duration and say whether the reported one is an ad's:
 * too short to hold the sentence, or short of what this video has shown.
 */
function adDuration(
  video: VideoDuration,
  adapter: PlayerAdapter,
  endMs: number,
): boolean {
  if (video.adapter !== adapter) {
    video.adapter = adapter;
    video.ms = 0;
  }
  const reportedMs = adapter.getDurationMs();
  if (reportedMs <= 0) return false;
  if (reportedMs + AD_DURATION_DELTA_MS < endMs) return true;
  video.ms = Math.max(video.ms, reportedMs);
  return video.ms - reportedMs > AD_DURATION_DELTA_MS;
}

export type DictationPlayer = {
  playing: boolean;
  playSegment: (segment: Segment, rate: number) => void;
  stop: () => void;
  /** The last pass was cut because the clock left its sentence. */
  interrupted: boolean;
  /** Play that sentence again from its start (**Tiếp tục câu**). */
  resume: (rate: number) => void;
  /** Whether a pass is still running (read at call time, never stale). */
  isActive: () => boolean;
};

export function useDictationPlayer(
  adapter: PlayerAdapter | null,
  enabled: boolean,
): DictationPlayer {
  const adapterRef = useRef<PlayerAdapter | null>(null);
  adapterRef.current = adapter;

  const runnerRef = useRef<LoopRunner | null>(null);
  if (runnerRef.current === null) {
    runnerRef.current = createLoopRunner((action) => {
      const current = adapterRef.current;
      if (current === null) return;
      switch (action.type) {
        case 'play':
          void current.play().catch(() => undefined);
          break;
        case 'pause':
          current.pause();
          break;
        case 'seek':
          current.seekTo(action.toMs);
          break;
        default:
          break;
      }
    });
  }

  const rafRef = useRef<number | null>(null);
  const lastNowRef = useRef<number | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const pausedSinceRef = useRef<number | null>(null);
  const landingRef = useRef<Landing | null>(null);
  const boundsRef = useRef<{ minMs: number; maxMs: number } | null>(null);
  const videoDurationRef = useRef<VideoDuration>({ adapter: null, ms: 0 });
  const adWaitRef = useRef(0);
  const segmentRef = useRef<Segment | null>(null);
  const [playing, setPlaying] = useState(false);
  const [interrupted, setInterrupted] = useState(false);

  const stop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    // Always pause the adapter (#210): with no loop pass running the
    // runner stop emits nothing, so continuous Xem playback would
    // otherwise keep rolling into Luyện/Nghe chép on first entry.
    adapterRef.current?.pause();
    runnerRef.current?.stop('user');
    setPlaying(false);
    setInterrupted(false);
  }, []);

  /** Stop, and say the sentence was not played through. */
  const cut = useCallback(() => {
    stop();
    setInterrupted(true);
  }, [stop]);

  const tick = useCallback(
    (now: number) => {
      const current = adapterRef.current;
      const runner = runnerRef.current;
      if (current === null || runner === null) {
        rafRef.current = null;
        setPlaying(false);
        return;
      }
      const frameMs =
        lastNowRef.current === null ? undefined : now - lastNowRef.current;
      lastNowRef.current = now;
      const timeMs = current.getTimeMs();
      const rawState = current.getState();
      const adSuspected = adDuration(
        videoDurationRef.current,
        current,
        segmentRef.current?.endMs ?? 0,
      );
      // A frozen clock before the landing is an ad too.
      let onAd = adSuspected;
      const landing = landingRef.current;
      if (landing === null) {
        const bounds = boundsRef.current;
        if (
          bounds !== null &&
          rawState !== BUFFERING &&
          runner.getState()?.phase === 'playing' &&
          (timeMs < bounds.minMs || timeMs > bounds.maxMs)
        ) {
          cut();
          return;
        }
        runner.tick(now, timeMs, frameMs);
      } else if (landing.since === null) {
        // The first tick only sends the start seek and play.
        runner.tick(now, timeMs, frameMs);
        landing.since = now;
        landing.clockMs = timeMs;
        landing.movedAt = now;
      } else if (
        !adSuspected &&
        timeMs >= landing.startMs - LANDED_BEFORE_MS &&
        timeMs <= landing.startMs + LANDED_AFTER_MS &&
        timeMs < landing.endMs
      ) {
        landingRef.current = null;
        boundsRef.current = {
          // A landing slightly early still plays forward into the sentence.
          minMs: Math.min(landing.startMs - DRIFT_BEFORE_MS, timeMs),
          maxMs: landing.endMs + DRIFT_AFTER_MS,
        };
        runner.tick(now, timeMs, frameMs);
      } else {
        if (timeMs !== landing.clockMs) {
          landing.clockMs = timeMs;
          landing.movedAt = now;
        }
        onAd ||= rawState === 1 && now - landing.movedAt >= FROZEN_MS;
        if (onAd) {
          landing.adSeen = true;
        } else if (
          landing.adSeen &&
          !landing.resent &&
          rawState !== BUFFERING
        ) {
          // The ad took the start seek; send it again, once.
          current.seekTo(Math.max(0, landing.startMs - LOOP_LEAD_MS));
          void current.play().catch(() => undefined);
          landing.resent = true;
          landing.since = now;
          landing.movedAt = now;
        }
        if (onAd || rawState === BUFFERING) {
          landing.since = now;
        } else if (now - landing.since > LANDING_TIMEOUT_MS) {
          cut();
          return;
        }
      }
      if (onAd) {
        adWaitRef.current += frameMs ?? 0;
        if (adWaitRef.current > AD_WAIT_LIMIT_MS) {
          // Also covers an ad longer than the video: learn the duration anew.
          videoDurationRef.current.ms = 0;
          cut();
          return;
        }
      }
      const state = runner.getState();
      if (state === null || state.phase === 'done' || state.phase === 'idle') {
        rafRef.current = null;
        setPlaying(false);
        return;
      }
      // A native pause (any non-playing, non-buffering state) that persists
      // past the start grace ends the pass instead of spinning rAF against a
      // frozen clock. Buffering (state 3) is not a user pause and never ends
      // the pass; unstarted/cued (5/-1) count as stuck like paused does.
      if (rawState !== 1 && rawState !== BUFFERING && !adSuspected) {
        pausedSinceRef.current ??= now;
        const startedAt = startedAtRef.current;
        if (
          startedAt !== null &&
          now - startedAt > START_GRACE_MS &&
          now - pausedSinceRef.current > PAUSED_STOP_MS
        ) {
          // An ad can report itself as unstarted; a paused player is the
          // learner's own doing.
          if (rawState === UNSTARTED) cut();
          else stop();
          return;
        }
      } else {
        pausedSinceRef.current = null;
      }
      rafRef.current = requestAnimationFrame(tick);
    },
    [cut, stop],
  );

  const playSegment = useCallback(
    (segment: Segment, rate: number) => {
      const current = adapterRef.current;
      if (current === null) return;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      current.setRate(rate);
      runnerRef.current?.start({
        startMs: segment.startMs,
        endMs: segment.endMs,
        rate,
        repeats: 1,
        gapMs: 0,
      });
      startedAtRef.current = performance.now();
      lastNowRef.current = null;
      pausedSinceRef.current = null;
      landingRef.current = {
        startMs: segment.startMs,
        endMs: segment.endMs,
        since: null,
        clockMs: 0,
        movedAt: 0,
        adSeen: false,
        resent: false,
      };
      boundsRef.current = null;
      adWaitRef.current = 0;
      segmentRef.current = segment;
      adDuration(videoDurationRef.current, current, segment.endMs);
      setPlaying(true);
      setInterrupted(false);
      rafRef.current = requestAnimationFrame(tick);
    },
    [tick],
  );

  const resume = useCallback(
    (rate: number) => {
      const segment = segmentRef.current;
      if (segment !== null) playSegment(segment, rate);
    },
    [playSegment],
  );

  // Entering a practice mode pauses whatever Xem was playing and leaving it
  // (or losing the adapter) ends the running pass. A plain Xem mount is
  // neither, so it must not touch the player (autoplay).
  const wasActiveRef = useRef(false);
  useEffect(() => {
    const active = enabled && adapter !== null;
    if (active === wasActiveRef.current) return;
    wasActiveRef.current = active;
    stop();
  }, [adapter, enabled, stop]);

  useEffect(
    () => () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  const isActive = useCallback(() => rafRef.current !== null, []);

  return { playing, playSegment, stop, interrupted, resume, isActive };
}
