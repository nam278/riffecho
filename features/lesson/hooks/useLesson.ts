/**
 * The Mẫu câu lesson of the video on screen (#261) in the side panel: the shared
 * session over `chrome.storage` and the riff player.
 */

import { useEffect, useRef } from 'react';
import { toast } from 'sonner';

import { useLessonSession } from '@/components/lesson/use-lesson-session';
import type { AiLessonAccess } from '@/features/ai/hooks/useAiConfig';
import { complete } from '@/lib/ai';
import type { LoopPhase } from '@/lib/loop';
import type { Segment } from '@/lib/messages';
import {
  getRiffStorage,
  lessonContentChanged,
  lessonKey,
} from '@/lib/storage';

export type UseLessonInput = {
  /** Mẫu câu is the tab on screen. */
  active: boolean;
  /** The video of the session, kept while the panel is away from its tab. */
  videoId: string | null;
  title: string | null;
  channel: string | null;
  segments: readonly Segment[] | null;
  ai: AiLessonAccess;
  loopPhase: LoopPhase;
  isAd: boolean;
  /** No video to play, or an ad owns it. */
  playDisabled: boolean;
  /** The Luyện speed. */
  rate: number;
  playRangeOnce: (
    startMs: number,
    endMs: number,
    rate: number,
  ) => Promise<boolean>;
  stopRiff: () => Promise<void>;
};

export function useLesson(input: UseLessonInput) {
  const { ai, loopPhase } = input;
  const latest = useRef(input);
  latest.current = input;

  const session = useLessonSession({
    active: input.active,
    videoId: input.videoId,
    title: input.title,
    channel: input.channel,
    segments: input.segments,
    storage: getRiffStorage(),
    config: (signal) => latest.current.ai.getLessonConfig(signal),
    complete,
    probe: () => latest.current.ai.probeLessonConfigured(),
    revision: ai.lessonRevision,
    playing: loopPhase === 'playing',
    play: (place) => {
      const now = latest.current;
      if (now.isAd) {
        toast.info('Đang quảng cáo — thử lại sau vài giây.');
        return false;
      }
      return now.playRangeOnce(place.startMs, place.endMs, now.rate);
    },
    stop: () => void latest.current.stopRiff(),
  });
  const { actions: runner, state, held, heldKey, release, ended } = session;

  // Another window may write or remove the same lesson.
  useEffect(() => {
    const events = typeof chrome === 'undefined' ? null : chrome.storage;
    if (!events?.onChanged || state.videoId === null) return;
    const key = lessonKey(state.videoId);
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ) => {
      const change = changes[key];
      if (area === 'local' && change && lessonContentChanged(change)) {
        runner.sync();
      }
    };
    events.onChanged.addListener(listener);
    return () => events.onChanged.removeListener(listener);
  }, [runner, state.videoId]);

  useEffect(() => {
    if (loopPhase === 'done') ended();
  }, [loopPhase, ended]);

  // A hidden panel plays nothing. A pass not yet ended is stopped even when it
  // reads as idle: an ad holds it back and would replay it.
  useEffect(() => {
    const stopHidden = () => {
      if (document.visibilityState !== 'hidden' || held.current === null) {
        return;
      }
      release();
      void latest.current.stopRiff();
    };
    stopHidden();
    document.addEventListener('visibilitychange', stopHidden);
    return () => document.removeEventListener('visibilitychange', stopHidden);
  }, [loopPhase, heldKey, held, release]);

  return { ...session, playDisabled: input.playDisabled };
}
