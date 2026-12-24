/**
 * The sentence reached in Xem while nobody is looking (**Phát nền**, mobile
 * spec §8.8). The Xem poll stands still with the app in the background, so the
 * place is kept here: a look every `SAMPLE_MS` while the video plays, a write
 * at most every `SAVE_EVERY_MS`, and at once on a pause, the video's end or a
 * flush. Nothing is rendered or scrolled. An ad's clock is not read, nor
 * anything before the video itself has played. On screen, this does nothing.
 */
import { useCallback, useEffect, useRef } from 'react';

import type { Segment } from '@riff/lib/messages';
import type { RiffStorage } from '@riff/lib/storage';

import { onAppStateChange } from '@/platform/app-lifecycle';
import type { PlayerAdapter } from '@/platform/player';
import { saveActiveSegment } from '@/state/library';
import { trustedDurationMs } from '@/state/stored-duration';
import { AD_DURATION_DELTA_MS } from '@/state/use-dictation-player';
import {
  isForeignDuration,
  spokenSegmentIndexAt,
} from '@/state/watch';

const SAMPLE_MS = 1_000;
const SAVE_EVERY_MS = 5_000;
const PLAYING = 1;
const BUFFERING = 3;

const nothing = async () => undefined;

export function useBackgroundPlace({
  storage,
  adapter,
  videoId,
  segments,
  durationMs,
  enabled,
}: {
  storage: RiffStorage;
  adapter: PlayerAdapter | null;
  /** The video in `adapter`: what is read there is written to it only. */
  videoId: string;
  segments: readonly Segment[];
  /** The stored length: a player reporting another one is showing an ad. */
  durationMs: number;
  /** In Xem, with sentences, and Phát nền on. */
  enabled: boolean;
}): () => Promise<void> {
  const flushRef = useRef<() => Promise<void>>(nothing);
  const appActiveRef = useRef(true);

  useEffect(
    () =>
      onAppStateChange((isActive) => {
        appActiveRef.current = isActive;
      }),
    [],
  );

  useEffect(() => {
    if (!enabled || adapter === null || segments.length === 0) return;
    let played = false;
    let reached: string | null = null;
    let written: string | null = null;
    let writtenAt = 0;
    let timer: ReturnType<typeof setInterval> | undefined;

    const isAd = (reportedMs: number) => {
      const stored = trustedDurationMs(adapter, durationMs) || durationMs;
      // Length unknown: too short to hold the sentences is not the video.
      return stored > 0
        ? isForeignDuration(stored, reportedMs)
        : reportedMs + AD_DURATION_DELTA_MS < segments.at(-1)!.endMs;
    };
    const look = () => {
      const reported = adapter.getDurationMs();
      const video = reported > 0 && !isAd(reported);
      played ||= video && adapter.getState() === PLAYING;
      // The same test by which the Xem poll stands still.
      if (!document.hidden && appActiveRef.current) {
        forget();
        return;
      }
      if (!video || !played) return;
      const index = spokenSegmentIndexAt(segments, adapter.getTimeMs());
      reached = segments[index]?.id ?? reached;
    };
    const write = async () => {
      if (reached === null || reached === written) return;
      written = reached;
      writtenAt = Date.now();
      await saveActiveSegment(storage, videoId, reached).catch(() => undefined);
    };
    // Back on screen the poll saves from here on, and the learner may move:
    // what was read before must not be written over that later.
    const forget = () => {
      reached = null;
      written = null;
    };
    const back = () => {
      if (!document.hidden) forget();
    };
    const saveNow = () => {
      look();
      return write();
    };
    const stop = () => {
      clearInterval(timer);
      timer = undefined;
    };
    const follow = (state: number) => {
      if (state === PLAYING) {
        look();
        timer ??= setInterval(() => {
          look();
          if (Date.now() - writtenAt >= SAVE_EVERY_MS) void write();
        }, SAMPLE_MS);
      } else if (state !== BUFFERING) {
        stop();
        void saveNow();
      }
    };

    flushRef.current = saveNow;
    follow(adapter.getState());
    const unsubscribe = adapter.onStateChange(follow);
    document.addEventListener('visibilitychange', back);
    const unlisten = onAppStateChange((isActive) => {
      if (isActive) forget();
    });
    return () => {
      stop();
      unsubscribe();
      document.removeEventListener('visibilitychange', back);
      unlisten();
      flushRef.current = nothing;
      // The player may hold the next video by now: save what was last seen.
      void write();
    };
  }, [adapter, durationMs, enabled, segments, storage, videoId]);

  return useCallback(() => flushRef.current(), []);
}
