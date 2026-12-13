/**
 * Nghe chép one-pass playback over the shared player adapter: drives the
 * pure `lib/loop` state machine via `loop-runner` with requestAnimationFrame
 * (measuring frameMs for the dynamic stop safety). One pass only
 * (`repeats: 1`, `gapMs: 0`); replay is the learner pressing play again.
 * Inert unless `enabled` (dictation mode).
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

export type DictationPlayer = {
  playing: boolean;
  playSegment: (segment: Segment, rate: number) => void;
  stop: () => void;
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
      runner.tick(now, current.getTimeMs(), frameMs);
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
      const rawState = current.getState();
      if (rawState !== 1 && rawState !== 3) {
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
      setPlaying(true);
      rafRef.current = requestAnimationFrame(tick);
    },
    [tick],
  );

  // Leaving dictation mode (or losing the adapter) ends any running pass.
  useEffect(() => {
    if (enabled && adapter !== null) return;
    stop();
  }, [adapter, enabled, stop]);

  useEffect(
    () => () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  return { playing, playSegment, stop };
}
