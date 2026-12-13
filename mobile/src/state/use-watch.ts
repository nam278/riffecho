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

  useEffect(() => {
    if (!enabled || adapter === null) return;
    previousSample.current = null;

    const poll = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const sample: ClockSample = {
        timeMs: adapter.getTimeMs(),
        durationMs: adapter.getDurationMs(),
      };
      const previous = previousSample.current;
      const jumped = isAdJump(previous, sample);
      previousSample.current = sample;
      // While paused with an unchanged clock there is nothing new to show;
      // skipping the setState avoids re-rendering the transcript 10x/s.
      if (
        adapter.isPaused() &&
        previous !== null &&
        sample.timeMs === previous.timeMs &&
        sample.durationMs === previous.durationMs
      ) {
        return;
      }
      setTimeMs(sample.timeMs);
      setPlaying(!adapter.isPaused());
      // Only between-poll signals (spec §8.2): the stored transcript duration
      // can legitimately differ from the player's, so it never latches an ad.
      setAdSuspected(jumped);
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
  }, [adapter, enabled]);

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
