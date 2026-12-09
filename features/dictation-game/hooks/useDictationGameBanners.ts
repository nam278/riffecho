/**
 * Story-banner scheduling for the Tây Du Ký HUD (v1.32, issue #121).
 *
 * Pure transition rules live in `story.ts`; this hook only owns timers. The
 * first snapshot of a session never replays a banner. A boss intro waits for
 * the previous attack to settle and a chapter banner waits for the "HẠ GỤC!"
 * stamp, so the two moments never cover each other. Any new transition
 * replaces the pending or visible banner.
 */

import { useEffect, useRef, useState } from 'react';

import type { DictationGameReward } from '@/lib/dictation-game';

import type { DictationGameHudModel } from '../rules';
import {
  dictationGameBannerDelay,
  dictationGameBannerDuration,
  dictationGameStoryBanner,
  dictationGameStoryState,
  type DictationGameStoryBanner,
  type DictationGameStoryState,
} from '../story';

export type DictationGameBannerController = {
  banner: DictationGameStoryBanner | null;
  /** Increments for every shown banner so its CSS entrance restarts. */
  seq: number;
};

export function useDictationGameBanners(
  hud: DictationGameHudModel,
  reward: DictationGameReward | null,
): DictationGameBannerController {
  const [controller, setController] =
    useState<DictationGameBannerController | null>(null);
  const storyRef = useRef<DictationGameStoryState | null>(null);
  const rewardRef = useRef<DictationGameReward | null>(reward);
  rewardRef.current = reward;
  const seqRef = useRef(0);
  const showTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const previous = storyRef.current;
    const current = dictationGameStoryState(hud);
    storyRef.current = current;

    const moment = dictationGameStoryBanner(previous, current);
    if (moment === null) {
      return;
    }

    // A new story moment replaces a pending or visible banner, but an
    // unrelated check does not cancel one that is already scheduled.
    if (showTimerRef.current !== null) {
      clearTimeout(showTimerRef.current);
      showTimerRef.current = null;
    }
    if (hideTimerRef.current !== null) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    setController(null);

    const currentReward = rewardRef.current;
    const delay = dictationGameBannerDelay(moment, currentReward);
    const duration = dictationGameBannerDuration(moment);

    showTimerRef.current = setTimeout(() => {
      seqRef.current += 1;
      setController({ banner: moment, seq: seqRef.current });
      hideTimerRef.current = setTimeout(
        () => setController(null),
        duration,
      );
    }, delay);
  }, [hud.chapterName, hud.chapterNumber, hud.foe?.id, hud.foe?.kind]);

  useEffect(
    () => () => {
      if (showTimerRef.current !== null) {
        clearTimeout(showTimerRef.current);
      }
      if (hideTimerRef.current !== null) {
        clearTimeout(hideTimerRef.current);
      }
    },
    [],
  );

  return controller ?? { banner: null, seq: 0 };
}
