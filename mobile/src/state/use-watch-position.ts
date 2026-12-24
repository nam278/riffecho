/**
 * Where Xem is in a video without sentences, which resumes by time (mobile
 * spec §6.3). A look every `SAMPLE_MS` while it plays, in the foreground or
 * not, and a save at most every `SAVE_EVERY_MS`; pausing, going to the
 * background and leaving save at once. Nothing is read before the video has
 * played (the 0 before the resume seek) or off an ad's clock.
 */
import { useCallback, useEffect, useRef } from 'react';

import { onAppBackground } from '@/platform/app-lifecycle';
import type { PlayerAdapter } from '@/platform/player';
import { isForeignDuration } from '@/state/watch';

const SAMPLE_MS = 1_000;
const SAVE_EVERY_MS = 5_000;
const PLAYING = 1;
const BUFFERING = 3;

const nothing = async () => undefined;

export function useWatchPosition({
  adapter,
  durationMs,
  enabled,
  save,
}: {
  adapter: PlayerAdapter | null;
  /** The stored length: a player reporting another one is showing an ad. */
  durationMs: number;
  enabled: boolean;
  save: (positionMs: number) => Promise<void>;
}): () => Promise<void> {
  const saveRef = useRef(save);
  saveRef.current = save;
  const flushRef = useRef<() => Promise<void>>(nothing);

  useEffect(() => {
    if (!enabled || adapter === null || durationMs <= 0) return;
    let played = false;
    let seen: number | null = null;
    let written: number | null = null;
    let writtenAt = Date.now();
    let timer: ReturnType<typeof setInterval> | undefined;

    const look = () => {
      if (adapter.getState() === PLAYING) played = true;
      const reported = adapter.getDurationMs();
      if (!played || reported <= 0) return;
      if (isForeignDuration(durationMs, reported)) return;
      seen = adapter.getTimeMs();
    };
    const write = async () => {
      if (seen === null || seen === written) return;
      written = seen;
      writtenAt = Date.now();
      await saveRef.current(seen).catch(() => undefined);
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
        played = true;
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
  }, [adapter, durationMs, enabled]);

  return useCallback(() => flushRef.current(), []);
}
