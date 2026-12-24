/**
 * Where Xem is in a video without sentences, which resumes by time (mobile
 * spec §6.3). A look every `SAMPLE_MS` while it plays, in the foreground or
 * not, and a save at most every `SAVE_EVERY_MS`; pausing, going to the
 * background and leaving save at once. Nothing is read before the video itself
 * has played (an ad does not count) or off an ad's clock. A pre-roll can
 * swallow the resume seek, so it is sent once more when the video then starts
 * from the top, and the clock is not read until it lands.
 */
import { useCallback, useEffect, useRef } from 'react';

import { onAppBackground } from '@/platform/app-lifecycle';
import type { PlayerAdapter } from '@/platform/player';
import { saveWatchPosition } from '@/state/library';
import { trustedDurationMs } from '@/state/stored-duration';
import { isForeignDuration } from '@/state/watch';

const SAMPLE_MS = 1_000;
const SAVE_EVERY_MS = 5_000;
/** A first look this early is a video that started from the top. */
const FROM_THE_TOP_MS = 5_000;
/** How long that second seek is given to land. */
const SEEK_LAND_MS = 5_000;
const PLAYING = 1;
const BUFFERING = 3;

const nothing = async () => undefined;

export function useWatchPosition({
  adapter,
  videoId,
  durationMs,
  resumeMs,
  enabled,
  save = saveWatchPosition,
}: {
  adapter: PlayerAdapter | null;
  /** The video in `adapter`: what is read there is written to it only. */
  videoId: string;
  /** The stored length: a player reporting another one is showing an ad. */
  durationMs: number;
  /** Where the video was sought to when it was mounted; 0 = its start. */
  resumeMs: number;
  enabled: boolean;
  save?: typeof saveWatchPosition;
}): () => Promise<void> {
  const flushRef = useRef<() => Promise<void>>(nothing);

  useEffect(() => {
    if (!enabled || adapter === null || durationMs <= 0) return;
    let played = false;
    let adFirst = false;
    let landBy = 0;
    let seen: number | null = null;
    let written: number | null = null;
    let writtenAt = Date.now();
    let timer: ReturnType<typeof setInterval> | undefined;

    const look = () => {
      const playing = adapter.getState() === PLAYING;
      const reported = adapter.getDurationMs();
      if (reported <= 0) return;
      // A length the player proved wins; a doubted one is no reason to read
      // an ad's clock.
      const trusted = trustedDurationMs(adapter, durationMs) || durationMs;
      if (isForeignDuration(trusted, reported)) {
        adFirst ||= playing && !played;
        return;
      }
      if (!played) {
        if (!playing) return;
        played = true;
        if (
          adFirst &&
          resumeMs > 0 &&
          adapter.getTimeMs() < FROM_THE_TOP_MS
        ) {
          adapter.seekTo(resumeMs);
          landBy = Date.now() + SEEK_LAND_MS;
          return;
        }
      }
      if (Date.now() < landBy && adapter.getTimeMs() < resumeMs) return;
      landBy = 0;
      seen = adapter.getTimeMs();
    };
    const write = async () => {
      if (seen === null || seen === written) return;
      written = seen;
      writtenAt = Date.now();
      await save(videoId, seen).catch(() => undefined);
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
    const offBackground = onAppBackground(() => void saveNow());
    return () => {
      stop();
      unsubscribe();
      offBackground();
      flushRef.current = nothing;
      // The player may be destroyed by now: save what was last seen.
      void write();
    };
  }, [adapter, durationMs, enabled, resumeMs, save, videoId]);

  return useCallback(() => flushRef.current(), []);
}
