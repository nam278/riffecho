/**
 * Journey rules: chapter mapping, boss cadence, minion rotation and the
 * companion beats (v1.32, issues #118/#119; volumes v1.34, #140).
 *
 * Pure TypeScript: 81 tribulations per run, nine chapters of nine, a chapter
 * boss on every ninth tribulation (the arithmetic lives in `cadence.ts`).
 * Chapters, bosses and companions come from the volume the run plays; the
 * `volume` argument defaults to Quyển 1 only for legacy callers and tests —
 * the engine and view models pass the active volume from
 * `dictationGameVolumeForProfile`.
 */

import {
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  DICTATION_GAME_TRIBULATIONS_PER_CHAPTER,
  chapterNumberForTribulation,
  isBossTribulation,
  tribulationInChapter,
} from './cadence';
import {
  DICTATION_GAME_MINIONS,
  DICTATION_GAME_PLAYER_FORMS,
  type DictationGameBoss,
  type DictationGameChapter,
  type DictationGameCompanion,
  type DictationGameMinion,
  type DictationGamePlayerFormEntry,
} from './data';
import { DICTATION_GAME_VOLUME_1, type DictationGameVolume } from './volume';

/** The chapter whose ninth tribulation is this one (never null). */
export function chapterForTribulation(
  tribulation: number,
  volume: DictationGameVolume = DICTATION_GAME_VOLUME_1,
): DictationGameChapter {
  return volume.chapters[chapterNumberForTribulation(tribulation) - 1]!;
}

/** The volume's chapter boss on a boss tribulation, otherwise null. */
export function bossForTribulation(
  tribulation: number,
  volume: DictationGameVolume = DICTATION_GAME_VOLUME_1,
): DictationGameBoss | null {
  if (!isBossTribulation(tribulation)) {
    return null;
  }
  const chapter = chapterForTribulation(tribulation, volume);
  return volume.bosses.find((boss) => boss.id === chapter.bossId) ?? null;
}

/** Deterministic minion rotation for regular tribulations. */
export function minionForTribulation(
  tribulation: number,
): DictationGameMinion {
  const index =
    Math.max(0, Math.trunc(tribulation) - 1) % DICTATION_GAME_MINIONS.length;
  return DICTATION_GAME_MINIONS[index]!;
}

export type DictationGameFoe =
  | ({ kind: 'boss' } & DictationGameBoss)
  | ({ kind: 'minion' } & DictationGameMinion);

/** Boss on every ninth tribulation, otherwise the rotating minion. */
export function foeForTribulation(
  tribulation: number,
  volume: DictationGameVolume = DICTATION_GAME_VOLUME_1,
): DictationGameFoe {
  const boss = bossForTribulation(tribulation, volume);
  if (boss !== null) {
    return { kind: 'boss', ...boss };
  }
  return { kind: 'minion', ...minionForTribulation(tribulation) };
}

/**
 * Companions unlocked at a tribulation in a volume: those with
 * `joinsAfterChapter` 0 from the start (Đường Tăng in Quyển 1), the others
 * once the chapter named in `joinsAfterChapter` is cleared. Clearing the boss
 * at tribulation 18 unlocks Bạch Long Mã immediately (not from 19); the same
 * holds for the later companions on their boss tribulations.
 */
export function companionsUnlockedAt(
  tribulation: number,
  volume: DictationGameVolume = DICTATION_GAME_VOLUME_1,
): readonly DictationGameCompanion[] {
  const chapter = chapterNumberForTribulation(tribulation);
  const chapterCleared =
    tribulationInChapter(tribulation) === DICTATION_GAME_TRIBULATIONS_PER_CHAPTER;
  return volume.companions.filter(
    (companion) =>
      companion.joinsAfterChapter === 0 ||
      companion.joinsAfterChapter < chapter ||
      (companion.joinsAfterChapter === chapter && chapterCleared),
  );
}

/**
 * The protagonist form active after this many completed tribulations. Values
 * outside 0–81 clamp to the first/last form, so a corrupt profile still gets
 * one of the five static labels.
 */
export function dictationGamePlayerFormForTribulation(
  tribulation: number,
): DictationGamePlayerFormEntry {
  const completed = Number.isFinite(tribulation)
    ? Math.min(
        DICTATION_GAME_JOURNEY_TRIBULATIONS,
        Math.max(0, Math.trunc(tribulation)),
      )
    : 0;
  let form: DictationGamePlayerFormEntry = DICTATION_GAME_PLAYER_FORMS[0];
  for (const candidate of DICTATION_GAME_PLAYER_FORMS) {
    if (completed >= candidate.fromTribulation) {
      form = candidate;
    }
  }
  return form;
}
