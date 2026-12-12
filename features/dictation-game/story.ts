/**
 * Story moments for the Tây Du Ký HUD (v1.32, issue #121).
 *
 * Pure transition rules: the HUD shows a 1.5s chapter banner when the chapter
 * or quyển changes and a 1.2s boss intro when the upcoming foe becomes a boss. The
 * first snapshot of a panel session never replays a banner, and a chapter
 * change wins when both happen at once (the boss has just fallen).
 */

import {
  dictationGameBossById,
  type DictationGameBoss,
} from '@/lib/dictation-game';

import type { DictationGameHudModel } from './rules';
import { DICTATION_GAME_STAGE_BATTLE_MS } from './stage';

export type DictationGameStoryState = {
  volumeNumber: number;
  chapterNumber: number;
  chapterName: string;
  foeId: string | null;
  foeKind: 'boss' | 'minion' | null;
};

export type DictationGameStoryBanner =
  | {
      kind: 'chapter';
      volumeNumber: number;
      chapterNumber: number;
      chapterName: string;
    }
  | {
      kind: 'boss';
      /** Quyển and chapter the boss guards, for the intro label. */
      volumeNumber: number;
      chapterNumber: number;
      boss: Pick<DictationGameBoss, 'id' | 'name' | 'title' | 'taunt'>;
    };

export const DICTATION_GAME_CHAPTER_BANNER_MS = 1500;
export const DICTATION_GAME_BOSS_BANNER_MS = 1200;
/**
 * Banners wait for the previous attack beat: a chapter change lands on the boss
 * check that closed the chapter ("HẠ GỤC!"), and a boss intro follows the
 * minion's beat. One shared constant keeps the banner and the stage hold linked.
 */
export const DICTATION_GAME_BANNER_SETTLE_MS =
  DICTATION_GAME_STAGE_BATTLE_MS;

export function dictationGameStoryState(
  hud: DictationGameHudModel,
): DictationGameStoryState {
  return {
    volumeNumber: hud.volumeNumber,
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

  // A new quyển can land on the same chapter number (Thỉnh Kinh → chặng 1).
  if (
    previous.volumeNumber !== current.volumeNumber ||
    previous.chapterNumber !== current.chapterNumber
  ) {
    return {
      kind: 'chapter',
      volumeNumber: current.volumeNumber,
      chapterNumber: current.chapterNumber,
      chapterName: current.chapterName,
    };
  }

  if (
    current.foeKind === 'boss' &&
    current.foeId !== null &&
    (previous.foeKind !== 'boss' || previous.foeId !== current.foeId)
  ) {
    // Boss ids are unique across volumes, so the id alone finds the boss.
    const boss = dictationGameBossById(current.foeId);
    if (boss === null) {
      return null;
    }
    return {
      kind: 'boss',
      volumeNumber: current.volumeNumber,
      chapterNumber: current.chapterNumber,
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
