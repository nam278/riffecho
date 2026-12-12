/**
 * Journey cadence: the tribulation arithmetic shared by every volume.
 *
 * Pure numbers only: 81 tribulations per run, nine chapters of nine, a chapter
 * boss on every ninth tribulation. Split from `journey.ts` so content and
 * volume data can number their ngộ lines without importing the journey
 * helpers that read those volumes (which would be an import cycle).
 */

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
