/**
 * The Mẫu câu lesson of the video on screen (#261): one runner per panel, what
 * the AI settings allow, and the one sentence **Nghe** plays.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { toast } from 'sonner';

import type { LessonViewProps } from '@/components/lesson/LessonView';
import type { AiLessonAccess } from '@/features/ai/hooks/useAiConfig';
import { complete } from '@/lib/ai';
import {
  lessonCopyPrompt,
  lessonPlaceNow,
  type LessonSaid,
} from '@/lib/lesson';
import { createLessonRunner } from '@/lib/lesson-runner';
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
  const { active, videoId, title, channel, segments, ai, loopPhase } = input;
  const latest = useRef(input);
  latest.current = input;

  const [runner] = useState(() =>
    createLessonRunner({
      storage: getRiffStorage(),
      config: (signal) => latest.current.ai.getLessonConfig(signal),
      complete,
    }),
  );
  const state = useSyncExternalStore(runner.subscribe, runner.getState);
  useEffect(() => () => runner.dispose(), [runner]);

  // The lesson is read once the tab is opened, and follows the video from
  // then on: other tabs keep a request running, another video ends it.
  useEffect(() => {
    const held = runner.getState().videoId;
    if (videoId !== null && (active || held === videoId)) {
      runner.setSource({ videoId, title, channel, segments });
    } else if (held !== videoId) {
      runner.setSource(null);
    }
  }, [runner, active, videoId, title, channel, segments]);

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

  const [setup, setSetup] = useState<LessonViewProps['setup']>(null);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    latest.current.ai.probeLessonConfigured().then(
      (probed) => {
        if (!cancelled) setSetup(probed);
      },
      () => {
        // Unreadable settings: the request says what is wrong.
        if (!cancelled) setSetup({ configured: true, providerLabel: 'AI' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [active, ai.lessonRevision]);

  /** The card whose sentence was last sent to the player. */
  const [heldKey, setHeldKey] = useState<string | null>(null);
  const held = useRef(heldKey);
  const hold = useCallback((key: string | null) => {
    held.current = key;
    setHeldKey(key);
  }, []);
  useEffect(() => hold(null), [active, videoId, hold]);
  /** Plays asked of the player and not yet answered. */
  const asking = useRef(0);
  useEffect(() => {
    // A pass that ends while another is asked for is the earlier one.
    if (loopPhase === 'done' && asking.current === 0) hold(null);
  }, [loopPhase, hold]);

  // A hidden panel plays nothing. A pass not yet ended is stopped even when it
  // reads as idle: an ad holds it back and would replay it.
  useEffect(() => {
    const stopHidden = () => {
      if (document.visibilityState !== 'hidden' || held.current === null) {
        return;
      }
      hold(null);
      void latest.current.stopRiff();
    };
    stopHidden();
    document.addEventListener('visibilitychange', stopHidden);
    return () => document.removeEventListener('visibilitychange', stopHidden);
  }, [loopPhase, heldKey, hold]);

  const togglePlay = useCallback(
    (key: string, item: LessonSaid) => {
      const now = latest.current;
      if (held.current === key && now.loopPhase === 'playing') {
        hold(null);
        void now.stopRiff();
        return;
      }
      if (now.isAd) {
        toast.info('Đang quảng cáo — thử lại sau vài giây.');
        return;
      }
      hold(key);
      asking.current += 1;
      const at = lessonPlaceNow(now.segments ?? [], item) ?? item;
      void now.playRangeOnce(at.startMs, at.endMs, now.rate).finally(() => {
        asking.current -= 1;
      });
    },
    [hold],
  );

  const copyPrompt = useCallback(() => {
    const now = latest.current;
    return lessonCopyPrompt({
      videoId: now.videoId,
      title: now.title,
      channel: now.channel,
      segments: now.segments,
    });
  }, []);

  return {
    state,
    actions: runner,
    setup,
    captions: (segments?.length ?? 0) > 0,
    playingKey: loopPhase === 'playing' ? heldKey : null,
    playDisabled: input.playDisabled,
    togglePlay,
    copyPrompt,
  };
}
