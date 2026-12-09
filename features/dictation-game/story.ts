/**
 * Story moments for the Tây Du Ký HUD (v1.32, issue #121).
 *
 * Pure transition rules: the HUD shows a 1.5s chapter banner when the chapter
 * changes and a 1.2s boss intro when the upcoming foe becomes a boss. The
 * first snapshot of a panel session never replays a banner, and a chapter
 * change wins when both happen at once (the boss has just fallen).
 */

import {
  DICTATION_GAME_BOSSES,
  type DictationGameBoss,
  type DictationGameReward,
} from '@/lib/dictation-game';

import type { DictationGameHudModel } from './rules';

export type DictationGameStoryState = {
  chapterNumber: number;
  chapterName: string;
  foeId: string | null;
  foeKind: 'boss' | 'minion' | null;
};

export type DictationGameStoryBanner =
  | {
      kind: 'chapter';
      chapterNumber: number;
      chapterName: string;
    }
  | {
      kind: 'boss';
      boss: Pick<DictationGameBoss, 'id' | 'name' | 'title' | 'taunt'>;
    };

export const DICTATION_GAME_CHAPTER_BANNER_MS = 1500;
export const DICTATION_GAME_BOSS_BANNER_MS = 1200;
/**
 * Boss intro waits for the previous attack beat; chapter banner waits for the
 * "HẠ GỤC!" stamp after a boss defeat. Matches the stage battle hold.
 */
export const DICTATION_GAME_BANNER_SETTLE_MS = 1500;

export function dictationGameStoryState(
  hud: DictationGameHudModel,
): DictationGameStoryState {
  return {
    chapterNumber: hud.chapterNumber,
    chapterName: hud.chapterName,
    foeId: hud.foe?.id ?? null,
    foeKind: hud.foe?.kind ?? null,
  };
}

/** Null on the first snapshot; only real transitions produce a banner. */
export function dictationGameStoryBanner(
  previous: DictationGameStoryState | null,
  current: DictationGameStoryState,
): DictationGameStoryBanner | null {
  if (previous === null) {
    return null;
  }

  if (previous.chapterNumber !== current.chapterNumber) {
    return {
      kind: 'chapter',
      chapterNumber: current.chapterNumber,
      chapterName: current.chapterName,
    };
  }

  if (
    current.foeKind === 'boss' &&
    current.foeId !== null &&
    (previous.foeKind !== 'boss' || previous.foeId !== current.foeId)
  ) {
    const boss = DICTATION_GAME_BOSSES.find(
      (entry) => entry.id === current.foeId,
    );
    if (boss === undefined) {
      return null;
    }
    return {
      kind: 'boss',
      boss: {
        id: boss.id,
        name: boss.name,
        title: boss.title,
        taunt: boss.taunt,
      },
    };
  }

  return null;
}

/** How long a chapter banner lasts (1.5s) or a boss intro (1.2s). */
export function dictationGameBannerDuration(
  moment: DictationGameStoryBanner,
): number {
  return moment.kind === 'boss'
    ? DICTATION_GAME_BOSS_BANNER_MS
    : DICTATION_GAME_CHAPTER_BANNER_MS;
}

/**
 * A boss intro waits for the previous attack to settle. A chapter banner
 * waits whenever the check that closed the chapter was a boss fight, whether
 * the boss fell or counterattacked; other chapter changes (prestige) show
 * immediately.
 */
export function dictationGameBannerDelay(
  moment: DictationGameStoryBanner,
  reward: DictationGameReward | null,
): number {
  if (moment.kind === 'boss') {
    return DICTATION_GAME_BANNER_SETTLE_MS;
  }
  return reward?.battle?.foe.kind === 'boss'
    ? DICTATION_GAME_BANNER_SETTLE_MS
    : 0;
}
