/**
 * Nghe chép one-pass playback over the shared player adapter: drives the
 * pure `lib/loop` state machine via `loop-runner` with requestAnimationFrame
 * (measuring frameMs for the dynamic stop safety). One pass only
 * (`repeats: 1`, `gapMs: 0`); replay is the learner pressing play again.
 * Inert unless `enabled` (practice modes).
 *
 * The IFrame `getCurrentTime()` is a cache that keeps the old position for a
 * while after a seek, so the runner is not fed until the clock lands near the
 * sentence start; otherwise a jump backwards reads as a finished pass.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import type { Segment } from '@riff/lib/messages';

import {
  createLoopRunner,
  type LoopRunner,
} from '@/platform/loop-runner';
import type { PlayerAdapter } from '@/platform/player';

const START_GRACE_MS = 1_000;
const PAUSED_STOP_MS = 2_000;
const BUFFERING = 3;
/** Clock window around the sentence start that counts as a landed seek. */
const LANDED_BEFORE_MS = 650;
const LANDED_AFTER_MS = 1_000;
const LANDING_TIMEOUT_MS = 3_000;

/** The pending start seek; `since` is null until the runner has sent it. */
type Landing = { startMs: number; endMs: number; since: number | null };

export type DictationPlayer = {
  playing: boolean;
  playSegment: (segment: Segment, rate: number) => void;
  stop: () => void;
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
  const [playing, setPlaying] = useState(false);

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
  }, []);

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
      const landing = landingRef.current;
      if (landing === null) {
        runner.tick(now, timeMs, frameMs);
      } else if (landing.since === null) {
        // The first tick only sends the start seek and play.
        runner.tick(now, timeMs, frameMs);
        landing.since = now;
      } else if (
        timeMs >= landing.startMs - LANDED_BEFORE_MS &&
        timeMs <= landing.startMs + LANDED_AFTER_MS &&
        timeMs < landing.endMs
      ) {
        landingRef.current = null;
        runner.tick(now, timeMs, frameMs);
      } else if (rawState === BUFFERING) {
        landing.since = now;
      } else if (now - landing.since > LANDING_TIMEOUT_MS) {
        stop();
        return;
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
      if (rawState !== 1 && rawState !== BUFFERING) {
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
      rafRef.current = requestAnimationFrame(tick);
    },
    [stop],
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
      };
      setPlaying(true);
      rafRef.current = requestAnimationFrame(tick);
    },
    [tick],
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

  return { playing, playSegment, stop, isActive };
}
