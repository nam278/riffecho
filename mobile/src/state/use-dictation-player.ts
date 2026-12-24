/**
 * Nghe chép one-pass playback over the shared player adapter: drives the
 * pure `lib/loop` state machine via `loop-runner` with requestAnimationFrame
 * (measuring frameMs for the dynamic stop safety). One pass only
 * (`repeats: 1`, `gapMs: 0`); replay is the learner pressing play again.
 * Inert unless `enabled` (practice modes).
 *
 * The IFrame `getCurrentTime()` is a cache that keeps the old position for a
 * while after a seek, so the runner is not fed until the clock lands near the
 * sentence start and the player is playing (a cued or unstarted one already
 * shows the seek target); otherwise a jump backwards reads as a finished pass.
 *
 * What the player reports is read two ways (spec §8.2). Something else on the
 * screen (a duration that is not the stored one, or a running clock away from
 * the sentence) is an ad or a jump: an ad, with the unstarted moment after it,
 * is waited out for at most `AD_WAIT_LIMIT_MS` (loading once the ad is gone),
 * the rest is cut and marked `interrupted`. Only that long of the ad playing
 * stops the stored length being believed (see `stored-duration`). Nothing
 * moving (buffering, unstarted, a frozen clock, no duration yet) is a slow
 * load: `loading`, then cut and marked `slow` after `STALL_LIMIT_MS`.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { LOOP_LEAD_MS } from '@riff/lib/loop';
import type { Segment } from '@riff/lib/messages';

import {
  createLoopRunner,
  type LoopRunner,
} from '@/platform/loop-runner';
import type { PlayerAdapter } from '@/platform/player';
import {
  AD_WAIT_LIMIT_MS,
  countAdPlaying,
  doubtDuration,
  proveDuration,
  trustedDurationMs,
} from '@/state/stored-duration';
import { isForeignDuration } from '@/state/watch';

const START_GRACE_MS = 1_000;
const PAUSED_STOP_MS = 2_000;
const BUFFERING = 3;
const UNSTARTED = -1;
const PLAYING = 1;
const ENDED = 0;
const PAUSED = 2;
const CUED = 5;
/** Clock window around the sentence start that counts as a landed seek. */
const LANDED_BEFORE_MS = 650;
const LANDED_AFTER_MS = 1_000;
const LANDING_TIMEOUT_MS = 3_000;
/** A playing clock unchanged this long is not moving. */
const FROZEN_MS = 1_000;
/** A duration this far short of the video's means an ad. */
export const AD_DURATION_DELTA_MS = 1_500;
/** No progress for this long shows the loading state. */
const LOADING_AFTER_MS = 700;
/** No progress for this long ends the pass as a slow load. */
const STALL_LIMIT_MS = 12_000;
/** Clock window around the sentence that a landed pass must stay in. */
const DRIFT_BEFORE_MS = 500;
const DRIFT_AFTER_MS = 1_500;

/** The pending start seek; `since` is null until the runner has sent it. */
type Landing = {
  startMs: number;
  endMs: number;
  since: number | null;
  /** An ad or a load may have swallowed the seek. */
  lost: boolean;
  resent: boolean;
};

/** Learned only when the video's length is not stored: the longest reported. */
type VideoDuration = { adapter: PlayerAdapter | null; ms: number };

/**
 * Whether the reported duration is an ad's. With the stored length the two
 * must agree; without it, too short to hold the sentence, or short of what
 * this video has shown.
 */
function adDuration(
  video: VideoDuration,
  adapter: PlayerAdapter,
  reportedMs: number,
  storedMs: number,
  endMs: number,
): boolean {
  if (reportedMs <= 0) return false;
  if (storedMs > 0) return isForeignDuration(storedMs, reportedMs);
  if (video.adapter !== adapter) {
    video.adapter = adapter;
    video.ms = 0;
  }
  if (reportedMs + AD_DURATION_DELTA_MS < endMs) return true;
  video.ms = Math.max(video.ms, reportedMs);
  return video.ms - reportedMs > AD_DURATION_DELTA_MS;
}

/** Why the last pass was cut. */
type Cut = 'jumped' | 'slow';

export type DictationPlayer = {
  playing: boolean;
  /** The pass is running but nothing is moving yet. */
  loading: boolean;
  playSegment: (segment: Segment, rate: number) => void;
  stop: () => void;
  /** The last pass was cut because something else was on the screen. */
  interrupted: boolean;
  /** The last pass was cut because nothing played for too long. */
  slow: boolean;
  /** Play that sentence again from its start (**Tiếp tục câu**, **Thử lại**). */
  resume: (rate: number) => void;
  /** Whether a pass is still running (read at call time, never stale). */
  isActive: () => boolean;
};

export function useDictationPlayer(
  adapter: PlayerAdapter | null,
  enabled: boolean,
  /** The stored video length; 0 when unknown. */
  videoDurationMs = 0,
  /** The player showed the stored length is wrong: save this one. */
  onDurationProven?: (durationMs: number) => void,
  /** A sentence pass is about to play. */
  onPass?: () => void,
): DictationPlayer {
  const passRef = useRef(onPass);
  passRef.current = onPass;
  const storedDurationRef = useRef(0);
  storedDurationRef.current = videoDurationMs;
  const provenRef = useRef(onDurationProven);
  provenRef.current = onDurationProven;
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
  /** The player that showed an ad and has not reached a sentence since. */
  const adSeenRef = useRef<PlayerAdapter | null>(null);
  const segmentRef = useRef<Segment | null>(null);
  /** The reported clock and when it last changed. */
  const clockRef = useRef({ ms: -1, at: 0 });
  /** When something last played (or the pass began). */
  const progressAtRef = useRef(0);
  /** The sentence has been seen playing, so a pause is the learner's. */
  const startedRef = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [cutBy, setCutBy] = useState<Cut | null>(null);

  const halt = useCallback(() => {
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
    setLoading(false);
    setCutBy(null);
  }, []);

  const stop = useCallback(() => {
    halt();
    videoDurationRef.current.ms = 0;
  }, [halt]);

  /** Stop, and say the sentence was not played through. */
  const cut = useCallback(
    (reason: Cut) => {
      halt();
      setCutBy(reason);
    },
    [halt],
  );

  const tick = useCallback(
    (now: number) => {
      const current = adapterRef.current;
      const runner = runnerRef.current;
      if (current === null || runner === null) {
        rafRef.current = null;
        setPlaying(false);
        setLoading(false);
        return;
      }
      const frameMs =
        lastNowRef.current === null ? undefined : now - lastNowRef.current;
      lastNowRef.current = now;
      const timeMs = current.getTimeMs();
      const rawState = current.getState();
      const durationMs = current.getDurationMs();
      const storedMs = trustedDurationMs(current, storedDurationRef.current);
      const onAd = adDuration(
        videoDurationRef.current,
        current,
        durationMs,
        storedMs,
        segmentRef.current?.endMs ?? 0,
      );
      const moved = timeMs !== clockRef.current.ms;
      if (moved) clockRef.current = { ms: timeMs, at: now };
      const running =
        rawState === PLAYING && now - clockRef.current.at < FROZEN_MS;
      if (countAdPlaying(current, onAd && storedMs > 0, rawState === PLAYING)) {
        doubtDuration(current);
        videoDurationRef.current.ms = 0;
      }
      if (onAd) adSeenRef.current = current;
      // Between an ad and the video the player can report itself unstarted.
      const waitingOnAd =
        onAd || (adSeenRef.current === current && rawState === UNSTARTED);
      if (waitingOnAd || (moved && rawState === PLAYING)) {
        progressAtRef.current = now;
      }

      const landing = landingRef.current;
      if (landing === null) {
        if (onAd) {
          // A mid-roll on screen is never the sentence; a paused one waits.
          if (rawState === PLAYING) {
            cut('jumped');
            return;
          }
        } else {
          const bounds = boundsRef.current;
          if (
            bounds !== null &&
            rawState !== BUFFERING &&
            runner.getState()?.phase === 'playing' &&
            (timeMs < bounds.minMs || timeMs > bounds.maxMs)
          ) {
            cut('jumped');
            return;
          }
          if (rawState === PLAYING) startedRef.current = true;
          runner.tick(now, timeMs, frameMs);
        }
      } else if (landing.since === null) {
        // The first tick only sends the start seek and play.
        runner.tick(now, timeMs, frameMs);
        landing.since = now;
      } else if (
        !onAd &&
        rawState === PLAYING &&
        durationMs > 0 &&
        timeMs >= landing.startMs - LANDED_BEFORE_MS &&
        timeMs <= landing.startMs + LANDED_AFTER_MS &&
        timeMs < landing.endMs
      ) {
        landingRef.current = null;
        adSeenRef.current = null;
        boundsRef.current = {
          // A landing slightly early still plays forward into the sentence.
          minMs: Math.min(landing.startMs - DRIFT_BEFORE_MS, timeMs),
          maxMs: landing.endMs + DRIFT_AFTER_MS,
        };
        startedRef.current = true;
        const proven = proveDuration(
          current,
          durationMs,
          storedDurationRef.current,
        );
        if (proven !== null) provenRef.current?.(proven);
        runner.tick(now, timeMs, frameMs);
      } else {
        if (onAd || durationMs <= 0) {
          landing.lost = true;
        } else if (
          landing.lost &&
          !landing.resent &&
          rawState !== BUFFERING
        ) {
          // Send the start seek again, once.
          current.seekTo(Math.max(0, landing.startMs - LOOP_LEAD_MS));
          void current.play().catch(() => undefined);
          landing.resent = true;
          landing.since = now;
          clockRef.current.at = now;
        }
        // Only a clock running somewhere else is a seek that went wrong.
        if (onAd || !running) {
          landing.since = now;
        } else if (now - landing.since > LANDING_TIMEOUT_MS) {
          cut('jumped');
          return;
        }
      }
      if (waitingOnAd) {
        adWaitRef.current += frameMs ?? 0;
        if (adWaitRef.current > AD_WAIT_LIMIT_MS) {
          // Also covers an ad longer than the video: learn the duration anew.
          videoDurationRef.current.ms = 0;
          cut('jumped');
          return;
        }
      }
      const state = runner.getState();
      if (state === null || state.phase === 'done' || state.phase === 'idle') {
        rafRef.current = null;
        setPlaying(false);
        setLoading(false);
        return;
      }
      // A native pause that persists past the start grace ends the pass
      // instead of spinning rAF against a frozen clock. Before the sentence
      // has played, and while buffering or unstarted, it is still loading.
      const paused =
        startedRef.current &&
        !onAd &&
        (rawState === PAUSED || rawState === ENDED || rawState === CUED);
      if (paused) {
        pausedSinceRef.current ??= now;
        const startedAt = startedAtRef.current;
        if (
          startedAt !== null &&
          now - startedAt > START_GRACE_MS &&
          now - pausedSinceRef.current > PAUSED_STOP_MS
        ) {
          stop();
          return;
        }
      } else {
        pausedSinceRef.current = null;
      }
      const stalledMs = now - progressAtRef.current;
      if (!paused && stalledMs > STALL_LIMIT_MS) {
        cut('slow');
        return;
      }
      // Unstarted after an ad is waited out, and still a load to the learner.
      setLoading(
        !paused && !onAd && (waitingOnAd || stalledMs > LOADING_AFTER_MS),
      );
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
      passRef.current?.();
      current.setRate(rate);
      runnerRef.current?.start({
        startMs: segment.startMs,
        endMs: segment.endMs,
        rate,
        repeats: 1,
        gapMs: 0,
      });
      const now = performance.now();
      startedAtRef.current = now;
      progressAtRef.current = now;
      clockRef.current = { ms: current.getTimeMs(), at: now };
      startedRef.current = false;
      lastNowRef.current = null;
      pausedSinceRef.current = null;
      landingRef.current = {
        startMs: segment.startMs,
        endMs: segment.endMs,
        since: null,
        lost: false,
        resent: false,
      };
      boundsRef.current = null;
      adWaitRef.current = 0;
      segmentRef.current = segment;
      adDuration(
        videoDurationRef.current,
        current,
        current.getDurationMs(),
        trustedDurationMs(current, storedDurationRef.current),
        segment.endMs,
      );
      setPlaying(true);
      setLoading(false);
      setCutBy(null);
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

  return {
    playing,
    loading,
    playSegment,
    stop,
    interrupted: cutBy === 'jumped',
    slow: cutBy === 'slow',
    resume,
    isActive,
  };
}
