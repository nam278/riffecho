/**
 * Pure HUD model for the Tây Du Ký game layer (v1.32, issue #120).
 *
 * The compact text strip reads everything from the stored profile; React only
 * lays it out. The upcoming foe and chapter come from the next tribulation, so
 * the strip points at the encounter the next check will start, not the one just
 * finished. HP is `words * 8` for the sentence currently in the card; when the
 * sentence is already answered the caller passes 0 and the strip omits HP (the
 * reward line carries the finished battle).
 */

import {
  DICTATION_GAME_HP_PER_WORD,
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  DICTATION_GAME_MAX_LEVEL,
  DICTATION_GAME_VOLUMES,
  chapterForTribulation,
  dictationGameVolumeForProfile,
  dictationGameXpForNextLevel,
  foeForTribulation,
  type DictationGameFoe,
  type DictationGameProfile,
  type DictationGameVolume,
} from '@/lib/dictation-game';

export type DictationGameHudFoe = {
  /** Entity id, so the stage can pick the original portrait (#121). */
  id: string;
  kind: DictationGameFoe['kind'];
  name: string;
  /** HP for the sentence in the card; null when it is already answered. */
  hp: number | null;
};

export type DictationGameHudModel = {
  level: number;
  xp: number;
  xpToNextLevel: number;
  /** Level 99 has no next level; the strip shows "tối đa" instead of XP. */
  maxLevel: boolean;
  streak: number;
  /** Completed tribulations in the current run, 0–81. */
  tribulation: number;
  totalTribulations: number;
  /** Volume (quyển) of the run in progress; chapters and foes come from it. */
  volumeNumber: number;
  chapterNumber: number;
  chapterName: string;
  complete: boolean;
  /** The next encounter; null once the journey reached Linh Sơn. */
  foe: DictationGameHudFoe | null;
};

/** `volumes` is the shipped list; tests inject a longer one. */
export function dictationGameHud(
  profile: DictationGameProfile,
  wordCount: number,
  volumes: readonly DictationGameVolume[] = DICTATION_GAME_VOLUMES,
): DictationGameHudModel {
  const tribulation = profile.journey.tribulation;
  const complete = tribulation >= DICTATION_GAME_JOURNEY_TRIBULATIONS;
  const next = complete
    ? DICTATION_GAME_JOURNEY_TRIBULATIONS
    : tribulation + 1;
  const volume = dictationGameVolumeForProfile(profile, volumes);
  const chapter = chapterForTribulation(next, volume);
  const foe = complete ? null : foeForTribulation(next, volume);

  return {
    level: profile.level,
    xp: profile.xp,
    xpToNextLevel: dictationGameXpForNextLevel(profile.level),
    maxLevel: profile.level >= DICTATION_GAME_MAX_LEVEL,
    streak: profile.streak,
    tribulation,
    totalTribulations: DICTATION_GAME_JOURNEY_TRIBULATIONS,
    volumeNumber: volume.number,
    chapterNumber: chapter.number,
    chapterName: chapter.name,
    complete,
    foe:
      foe === null
        ? null
        : {
            id: foe.id,
            kind: foe.kind,
            name: foe.name,
            hp: wordCount > 0 ? wordCount * DICTATION_GAME_HP_PER_WORD : null,
          },
  };
}
