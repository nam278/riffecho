/**
 * The Mẫu câu lesson of the Player's video (#261): the shared session over the
 * app's storage, its own HTTP and the single-pass player.
 */
import { useState } from 'react';

import { useLessonSession } from '@riff/components/lesson/use-lesson-session';
import { complete, createAiSessionId } from '@riff/lib/ai';
import type { Segment } from '@riff/lib/messages';
import type { RiffStorage } from '@riff/lib/storage';

import { nativeFetch } from '@/platform/native-http';
import {
  probeAiLessonConfigured,
  resolveLessonRequestConfig,
} from '@/state/ai-config';

export function useLesson(input: {
  storage: RiffStorage;
  videoId: string;
  /** Mẫu câu is the mode on screen. */
  active: boolean;
  /** The video that is read; it may still be the one before `videoId`. */
  video: { videoId: string; title: string; channel?: string | null } | undefined;
  segments: readonly Segment[];
  /** The single-pass player is on a pass. */
  playing: boolean;
  /** Plays one sentence; false when the video cannot sound. */
  play: (sentence: Segment) => boolean;
  stop: () => void;
}) {
  const { storage, videoId } = input;
  const [sessionId] = useState(createAiSessionId);
  const read = input.video?.videoId === videoId ? input.video : null;
  const settings = async () => (await storage.getIndex()).settings;

  return useLessonSession({
    active: input.active,
    videoId,
    title: read?.title ?? null,
    channel: read?.channel ?? null,
    segments: read === null ? null : input.segments,
    storage,
    config: async (signal) =>
      resolveLessonRequestConfig({
        storage,
        settings: await settings(),
        sessionId,
        signal,
        fetchImpl: nativeFetch,
      }),
    complete: (provider, request) => complete(provider, request, nativeFetch),
    probe: async () =>
      probeAiLessonConfigured({ storage, settings: await settings() }),
    playing: input.playing,
    play: (place) =>
      input.play({
        id: place.segmentId,
        startMs: place.startMs,
        endMs: place.endMs,
        text: '',
      }),
    stop: input.stop,
  });
}
