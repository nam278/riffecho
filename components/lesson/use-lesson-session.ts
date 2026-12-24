/**
 * The Mẫu câu tab of one screen (#261), the same in both apps: a runner for the
 * video on screen, what the AI settings allow, and the card **Nghe** plays.
 * Storage, the AI and the player are the caller's.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import {
  lessonCopyPrompt,
  lessonPlaceNow,
  type LessonPlace,
  type LessonSaid,
  type LessonSentence,
} from '@/lib/lesson';
import {
  createLessonRunner,
  type LessonRunnerDeps,
} from '@/lib/lesson-runner';

import type { LessonViewProps } from './LessonView';

export type LessonSessionInput = LessonRunnerDeps & {
  /** Mẫu câu is the tab on screen. */
  active: boolean;
  /** The video of the screen, kept while another tab is in front. */
  videoId: string | null;
  title: string | null;
  channel: string | null;
  segments: readonly LessonSentence[] | null;
  /** Whether a lesson can be asked for, and of whom. */
  probe: () => Promise<NonNullable<LessonViewProps['setup']>>;
  /** Changes when what `probe` reads may have changed. */
  revision?: unknown;
  /** The player is on a pass. */
  playing: boolean;
  /** Plays one sentence; false when the player cannot now. */
  play: (place: LessonPlace) => boolean | Promise<boolean>;
  stop: () => void;
};

export function useLessonSession(input: LessonSessionInput) {
  const { active, videoId, title, channel, segments, revision } = input;
  const latest = useRef(input);
  latest.current = input;

  const [runner] = useState(() =>
    createLessonRunner({
      storage: input.storage,
      config: (signal) => latest.current.config(signal),
      complete: input.complete,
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

  const [setup, setSetup] = useState<LessonViewProps['setup']>(null);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    latest.current.probe().then(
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
  }, [active, revision]);

  /** The card whose sentence was last sent to the player. */
  const [heldKey, setHeldKey] = useState<string | null>(null);
  const held = useRef(heldKey);
  const release = useCallback(() => {
    held.current = null;
    setHeldKey(null);
  }, []);
  useEffect(() => release(), [active, videoId, release]);

  /** Plays asked of the player and not yet answered. */
  const asking = useRef(0);
  /** A pass ran to its end; one that another play was asked over is older. */
  const ended = useCallback(() => {
    if (asking.current === 0) release();
  }, [release]);

  const togglePlay = useCallback(
    (key: string, item: LessonSaid) => {
      const now = latest.current;
      if (held.current === key && now.playing) {
        release();
        now.stop();
        return;
      }
      const started = now.play(
        lessonPlaceNow(now.segments ?? [], item) ?? item,
      );
      if (started === false) return;
      held.current = key;
      setHeldKey(key);
      if (started === true) return;
      asking.current += 1;
      void started
        .then((played) => {
          if (!played && held.current === key) release();
        })
        .finally(() => {
          asking.current -= 1;
        });
    },
    [release],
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
    playingKey: input.playing ? heldKey : null,
    togglePlay,
    copyPrompt,
    /** The card the player was given, playing or waiting to. */
    held,
    heldKey,
    release,
    ended,
  };
}
