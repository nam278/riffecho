/**
 * Journey rules: tribulation counter, chapter mapping, boss cadence, minion
 * rotation and the companion beats (v1.32, issues #118/#119).
 *
 * Pure TypeScript: 81 tribulations per run, nine chapters of nine, a chapter
 * boss on every ninth tribulation. Adding a chapter or character is a data
 * entry in `data.ts`; these helpers derive everything from the arrays.
 */

import {
  DICTATION_GAME_BOSSES,
  DICTATION_GAME_CHAPTERS,
  DICTATION_GAME_COMPANIONS,
  DICTATION_GAME_MINIONS,
  DICTATION_GAME_PLAYER,
  DICTATION_GAME_PLAYER_FORMS,
  type DictationGameBoss,
  type DictationGameChapter,
  type DictationGameCompanion,
  type DictationGameMinion,
  type DictationGamePlayerFormEntry,
} from './data';

/** One full journey: 81 tribulations across nine chapters. */
export const DICTATION_GAME_JOURNEY_TRIBULATIONS = 81;
export const DICTATION_GAME_CHAPTER_COUNT = 9;
export const DICTATION_GAME_TRIBULATIONS_PER_CHAPTER = 9;

function clampTribulation(tribulation: number): number {
  return Math.min(
    DICTATION_GAME_JOURNEY_TRIBULATIONS,
    Math.max(1, Math.trunc(tribulation)),
  );
}

/**
 * `floor((tribulation - 1) / 9) + 1`. Tribulation 0 means the journey has not
 * started yet, so it belongs to chapter 1 (the upcoming chapter). Values
 * outside 1–81 clamp to the first/last chapter.
 */
export function chapterNumberForTribulation(tribulation: number): number {
  const completed = clampTribulation(tribulation);
  return (
    Math.floor((completed - 1) / DICTATION_GAME_TRIBULATIONS_PER_CHAPTER) + 1
  );
}

/** The chapter whose ninth tribulation is this one (never null). */
export function chapterForTribulation(
  tribulation: number,
): DictationGameChapter {
  return DICTATION_GAME_CHAPTERS[
    chapterNumberForTribulation(tribulation) - 1
  ]!;
}

/** Every ninth tribulation (9, 18, … 81) is a chapter boss. */
export function isBossTribulation(tribulation: number): boolean {
  return (
    Number.isInteger(tribulation) &&
    tribulation > 0 &&
    tribulation <= DICTATION_GAME_JOURNEY_TRIBULATIONS &&
    tribulation % DICTATION_GAME_TRIBULATIONS_PER_CHAPTER === 0
  );
}

/** Progress inside the current chapter: 1–9, or 0 before the first check. */
export function tribulationInChapter(tribulation: number): number {
  if (tribulation <= 0) {
    return 0;
  }
  const completed = Math.min(
    DICTATION_GAME_JOURNEY_TRIBULATIONS,
    Math.trunc(tribulation),
  );
  return (
    ((completed - 1) % DICTATION_GAME_TRIBULATIONS_PER_CHAPTER) + 1
  );
}

/** The chapter boss on a boss tribulation, otherwise null. */
export function bossForTribulation(
  tribulation: number,
): DictationGameBoss | null {
  if (!isBossTribulation(tribulation)) {
    return null;
  }
  const chapter = chapterForTribulation(tribulation);
  return (
    DICTATION_GAME_BOSSES.find((boss) => boss.id === chapter.bossId) ?? null
  );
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
): DictationGameFoe {
  const boss = bossForTribulation(tribulation);
  if (boss !== null) {
    return { kind: 'boss', ...boss };
  }
  return { kind: 'minion', ...minionForTribulation(tribulation) };
}

/**
 * Companions unlocked at a tribulation: Đường Tăng from the start, the others
 * once the chapter named in `joinsAfterChapter` is cleared. Clearing the boss
 * at tribulation 18 unlocks Bạch Long Mã immediately (not from 19); the same
 * holds for the later companions on their boss tribulations.
 */
export function companionsUnlockedAt(
  tribulation: number,
): readonly DictationGameCompanion[] {
  const chapter = chapterNumberForTribulation(tribulation);
  const chapterCleared =
    tribulationInChapter(tribulation) === DICTATION_GAME_TRIBULATIONS_PER_CHAPTER;
  return DICTATION_GAME_COMPANIONS.filter(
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

/**
 * Structural checks for the journey data. Content slices call this from their
 * tests (and can surface it in development); it returns an empty list when the
 * data is complete and consistent. Adding a chapter, boss, companion or
 * minion is a data entry, and this guard catches the wiring mistakes.
 */
export function validateDictationGameJourney(): string[] {
  const issues: string[] = [];

  if (DICTATION_GAME_CHAPTERS.length !== DICTATION_GAME_CHAPTER_COUNT) {
    issues.push(
      `expected ${DICTATION_GAME_CHAPTER_COUNT} chapters, got ${DICTATION_GAME_CHAPTERS.length}`,
    );
  }
  if (DICTATION_GAME_BOSSES.length !== DICTATION_GAME_CHAPTER_COUNT) {
    issues.push(
      `expected ${DICTATION_GAME_CHAPTER_COUNT} bosses, got ${DICTATION_GAME_BOSSES.length}`,
    );
  }
  if (DICTATION_GAME_COMPANIONS.length !== 4) {
    issues.push(
      `expected 4 companions, got ${DICTATION_GAME_COMPANIONS.length}`,
    );
  }
  if (
    DICTATION_GAME_MINIONS.length < 2 ||
    DICTATION_GAME_MINIONS.length > 3
  ) {
    issues.push(
      `expected 2–3 minions, got ${DICTATION_GAME_MINIONS.length}`,
    );
  }

  const allIds = [
    DICTATION_GAME_PLAYER,
    ...DICTATION_GAME_CHAPTERS,
    ...DICTATION_GAME_BOSSES,
    ...DICTATION_GAME_COMPANIONS,
    ...DICTATION_GAME_MINIONS,
  ].map((entry) => entry.id);
  if (new Set(allIds).size !== allIds.length) {
    issues.push('journey ids must be unique');
  }

  const chaptersByNumber = new Set(
    DICTATION_GAME_CHAPTERS.map((chapter) => chapter.number),
  );

  DICTATION_GAME_CHAPTERS.forEach((chapter, index) => {
    if (chapter.number !== index + 1) {
      issues.push(`chapter ${chapter.id} must be number ${index + 1}`);
    }
    if (chapter.name.trim().length === 0) {
      issues.push(`chapter ${chapter.id} has no name`);
    }
    if (chapter.theme.trim().length === 0) {
      issues.push(`chapter ${chapter.id} has no theme`);
    }
    const boss = DICTATION_GAME_BOSSES.find(
      (entry) => entry.id === chapter.bossId,
    );
    if (boss === undefined) {
      issues.push(`chapter ${chapter.id} references a missing boss`);
    } else if (boss.chapter !== chapter.number) {
      issues.push(`boss ${boss.id} belongs to the wrong chapter`);
    }
    if (chapter.companionId !== null) {
      const companion = DICTATION_GAME_COMPANIONS.find(
        (entry) => entry.id === chapter.companionId,
      );
      if (companion === undefined) {
        issues.push(`chapter ${chapter.id} references a missing companion`);
      } else if (companion.joinsAfterChapter > chapter.number) {
        issues.push(
          `companion ${companion.id} joins after chapter ${chapter.id}`,
        );
      }
    }
  });

  DICTATION_GAME_BOSSES.forEach((boss) => {
    if (!chaptersByNumber.has(boss.chapter)) {
      issues.push(`boss ${boss.id} has no chapter ${boss.chapter}`);
    }
    if (boss.name.trim().length === 0) {
      issues.push(`boss ${boss.id} has no name`);
    }
    if (boss.title.trim().length === 0) {
      issues.push(`boss ${boss.id} has no title`);
    }
    if (boss.taunt.trim().length === 0) {
      issues.push(`boss ${boss.id} has no taunt`);
    }
  });

  DICTATION_GAME_COMPANIONS.forEach((companion) => {
    if (
      companion.joinsAfterChapter < 0 ||
      companion.joinsAfterChapter > DICTATION_GAME_CHAPTER_COUNT
    ) {
      issues.push(`companion ${companion.id} has an invalid join chapter`);
    }
    if (companion.beat.trim().length === 0) {
      issues.push(`companion ${companion.id} has no beat`);
    }
  });

  DICTATION_GAME_MINIONS.forEach((minion) => {
    if (minion.name.trim().length === 0) {
      issues.push(`minion ${minion.id} has no name`);
    }
  });

  return issues;
}
