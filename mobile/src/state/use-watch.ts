/**
 * Xem (watch) playback state over the mounted player: a 100ms clock poll
 * yields the active sentence, play/pause and the ad heuristic; taps seek;
 * the active segment is saved for resume. Inert unless `enabled` (watch
 * mode) so dictation/practice modes do not poll or overwrite progress.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';

import type { Segment } from '@riff/lib/messages';
import type { RiffStorage } from '@riff/lib/storage';

import { saveActiveSegment } from '@/state/library';
import { usePlayerMount, type PlayerState } from '@/state/use-player';
import {
  activeSegmentIndexAt,
  isAdJump,
  seekTargetMs,
  type ClockSample,
} from '@/state/watch';

const POLL_MS = 100;
const PLAYING = 1;

export type WatchState = {
  player: PlayerState;
  segments: Segment[];
  timeMs: number;
  playing: boolean;
  activeIndex: number;
  adSuspected: boolean;
  seekToSegment: (index: number) => void;
};

export function useWatchPlayer(
  storage: RiffStorage,
  videoId: string,
  hostRef: RefObject<HTMLDivElement | null>,
  retryNonce: number,
  enabled: boolean,
): WatchState {
  const player = usePlayerMount(storage, videoId, hostRef, retryNonce);
  const [timeMs, setTimeMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [adSuspected, setAdSuspected] = useState(false);
  const previousSample = useRef<ClockSample | null>(null);
  const savedIndexRef = useRef(-1);

  const adapter = player.status === 'ready' ? player.adapter : null;
  const segments = useMemo<Segment[]>(
    () => (player.status === 'ready' ? player.video.transcript.segments : []),
    [player],
  );
  const videoDurationMs = player.status === 'ready' ? player.video.durationMs : 0;

  useEffect(() => {
    if (!enabled || adapter === null) return;
    previousSample.current = null;

    const poll = () => {
      const sample: ClockSample = {
        timeMs: adapter.getTimeMs(),
        durationMs: adapter.getDurationMs(),
      };
      const jumped = isAdJump(previousSample.current, sample);
      previousSample.current = sample;
      setTimeMs(sample.timeMs);
      setPlaying(!adapter.isPaused());
      // Ads change the clock's duration; a one-off jump (external seek)
      // clears on the next well-behaved sample with the video duration back.
      // Tolerance: the player's duration and the transcript's can differ by
      // a rounding second, and early polls report 0 — neither means "ad".
      const durationMismatch =
        sample.durationMs > 0 &&
        videoDurationMs > 0 &&
        Math.abs(sample.durationMs - videoDurationMs) > 2_000;
      setAdSuspected(jumped || durationMismatch);
    };
    poll();
    const unsubscribe = adapter.onStateChange((state) => {
      setPlaying(state === PLAYING);
      poll();
    });
    const timer = setInterval(poll, POLL_MS);
    return () => {
      clearInterval(timer);
      unsubscribe();
    };
  }, [adapter, enabled, videoDurationMs]);

  const activeIndex = useMemo(
    () => (enabled ? activeSegmentIndexAt(segments, timeMs) : -1),
    [enabled, segments, timeMs],
  );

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
      setAdSuspected(false);
      adapter.seekTo(seekTargetMs(segment));
      void adapter.play().catch(() => undefined);
    },
    [adapter, segments],
  );

  return {
    player,
    segments,
    timeMs,
    playing,
    activeIndex,
    adSuspected: enabled && adSuspected,
    seekToSegment,
  };
}
