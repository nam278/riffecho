/**
 * Journey volumes (quyển) for the Tây Du Ký game (v1.34, issues #139/#140).
 *
 * A volume is one complete journey's worth of data: nine chapters, their nine
 * bosses, the companion roster, 81 ngộ lines, nine chapter scriptures and the
 * final summary page. The run in progress plays volume `min(runs + 1, count)`,
 * derived purely from `journey.runs` (no stored field), so every Thỉnh Kinh
 * opens the next volume and runs past the last one replay it without opening
 * any id (`dictationGameRunOpensRewards`).
 *
 * The engine, battle adapter, hidden commands and the view models read
 * chapters/bosses/ngộ/pages through a volume, never through the Quyển 1
 * arrays, so adding a volume is a data entry here plus its content.
 *
 * Ids: Quyển 1 keeps the historical unprefixed ids (`ngo-N`, `chapter-N`,
 * `final`) so stored profiles need no migration; volume N ≥ 2 prefixes every
 * ngộ/page id with `qN-` (see `dictationGameVolumeIdPrefix`). Boss ids stay
 * `boss-…` and must be unique across volumes, so an id alone resolves to its
 * volume. Minions are shared by every volume.
 *
 * Pure data + pure helpers: no Chrome, React or storage.
 */

import { DICTATION_GAME_CHAPTER_COUNT } from './cadence';
import {
  DICTATION_GAME_BANNED_TERMS,
  DICTATION_GAME_CHAPTER_SCRIPTURES,
  DICTATION_GAME_FINAL_SCRIPTURE,
  DICTATION_GAME_NGOS,
  dictationGameVolumeIdPrefix,
  validateDictationGameContent,
  type DictationGameChapterScripture,
  type DictationGameFinalScripture,
  type DictationGameFinalStatus,
  type DictationGameNgo,
  type DictationGameScripturePage,
} from './content';
import {
  DICTATION_GAME_BOSSES,
  DICTATION_GAME_CHAPTERS,
  DICTATION_GAME_COMPANIONS,
  DICTATION_GAME_MINIONS,
  DICTATION_GAME_PLAYER,
  type DictationGameBoss,
  type DictationGameChapter,
  type DictationGameCompanion,
  type DictationGameNgoId,
  type DictationGameScriptureId,
} from './data';
import { DICTATION_GAME_VOLUME_2 } from './volume-2';

export type DictationGameVolume = {
  /** 1-based volume number; also the order of play. */
  number: number;
  /** Display name, e.g. "Quyển 1". */
  name: string;
  /** Nine chapters in journey order. */
  chapters: readonly DictationGameChapter[];
  /** One boss per chapter; ids unique across every volume. */
  bosses: readonly DictationGameBoss[];
  /** Companion roster with this volume's join beats. */
  companions: readonly DictationGameCompanion[];
  /** 81 ngộ lines, one per tribulation. */
  ngos: readonly DictationGameNgo[];
  /** Nine chapter scriptures, opened by the chapter boss. */
  scriptures: readonly DictationGameChapterScripture[];
  /** Summary page opened at tribulation 81. */
  final: DictationGameFinalScripture;
};

/** Quyển 1: the original v1.32–v1.33 journey, text and ids unchanged. */
export const DICTATION_GAME_VOLUME_1: DictationGameVolume = {
  number: 1,
  name: 'Quyển 1',
  chapters: DICTATION_GAME_CHAPTERS,
  bosses: DICTATION_GAME_BOSSES,
  companions: DICTATION_GAME_COMPANIONS,
  ngos: DICTATION_GAME_NGOS,
  scriptures: DICTATION_GAME_CHAPTER_SCRIPTURES,
  final: DICTATION_GAME_FINAL_SCRIPTURE,
};

/** Every shipped volume in play order. Never empty. */
export const DICTATION_GAME_VOLUMES: readonly DictationGameVolume[] = [
  DICTATION_GAME_VOLUME_1,
  DICTATION_GAME_VOLUME_2,
];

/** Completed runs from a stored count; corrupt values count as none. */
function completedRuns(runs: number): number {
  return Number.isFinite(runs) ? Math.max(0, Math.trunc(runs)) : 0;
}

/**
 * The volume a run plays: `min(runs + 1, volumes.length)`. A corrupt run
 * count (negative, fractional, NaN) counts as the first run. The list is never
 * empty; an empty one is a programming error, not a reason to fall back to
 * Quyển 1.
 */
export function dictationGameVolumeForRuns(
  runs: number,
  volumes: readonly DictationGameVolume[] = DICTATION_GAME_VOLUMES,
): DictationGameVolume {
  const volume = volumes[Math.min(completedRuns(runs), volumes.length - 1)];
  if (volume === undefined) {
    throw new Error('dictation game: the volume list is empty');
  }
  return volume;
}

/**
 * Whether a run opens reward ids. Each volume pays its ngộ lines and pages on
 * the run that first plays it (`runs < volumes.length`); a run past the last
 * volume replays it for the battles only, so it opens no id and no reward
 * dialog (#142).
 */
export function dictationGameRunOpensRewards(
  runs: number,
  volumes: readonly DictationGameVolume[] = DICTATION_GAME_VOLUMES,
): boolean {
  return completedRuns(runs) < volumes.length;
}

/** The volume of the run in progress, from the stored `journey.runs`. */
export function dictationGameVolumeForProfile(
  profile: { journey: { runs: number } },
  volumes: readonly DictationGameVolume[] = DICTATION_GAME_VOLUMES,
): DictationGameVolume {
  return dictationGameVolumeForRuns(profile.journey.runs, volumes);
}

/** A shipped volume by number; out-of-range numbers clamp to the list. */
export function dictationGameVolumeByNumber(
  volumeNumber: number,
  volumes: readonly DictationGameVolume[] = DICTATION_GAME_VOLUMES,
): DictationGameVolume {
  return dictationGameVolumeForRuns(volumeNumber - 1, volumes);
}

/**
 * Every page id of the volumes in canonical order: volume by volume, chapter
 * pages 1…9 then the summary page. With the default list these are exactly
 * the ids `journey.scriptures` may store.
 */
export function dictationGameScriptureIds(
  volumes: readonly DictationGameVolume[] = DICTATION_GAME_VOLUMES,
): DictationGameScriptureId[] {
  return volumes.flatMap((volume) => [
    ...volume.scriptures.map((scripture) => scripture.id),
    volume.final.id,
  ]);
}

/**
 * Every ngộ id of the volumes in play order. With the default list these are
 * exactly the ids `journey.ngos` may store.
 */
export function dictationGameNgoIds(
  volumes: readonly DictationGameVolume[] = DICTATION_GAME_VOLUMES,
): DictationGameNgoId[] {
  return volumes.flatMap((volume) => volume.ngos.map((ngo) => ngo.id));
}

/** The volume that holds a scripture page id, or null for an unknown id. */
function volumeOfScripture(
  id: string,
  volumes: readonly DictationGameVolume[],
): DictationGameVolume | null {
  return (
    volumes.find(
      (volume) =>
        volume.final.id === id ||
        volume.scriptures.some((scripture) => scripture.id === id),
    ) ?? null
  );
}

/** The ngộ line for a completed tribulation in a volume, or null outside 1–81. */
export function dictationGameNgoForTribulation(
  tribulation: number,
  volume: DictationGameVolume,
): DictationGameNgo | null {
  if (!Number.isInteger(tribulation) || tribulation < 1) {
    return null;
  }
  return volume.ngos[tribulation - 1] ?? null;
}

/** Resolve a stored ngộ id in any listed volume; null for unknown ids. */
export function dictationGameNgoById(
  id: string,
  volumes: readonly DictationGameVolume[] = DICTATION_GAME_VOLUMES,
): DictationGameNgo | null {
  for (const volume of volumes) {
    const ngo = volume.ngos.find((entry) => entry.id === id);
    if (ngo !== undefined) {
      return ngo;
    }
  }
  return null;
}

/** Resolve a boss id in any listed volume; null for unknown ids. */
export function dictationGameBossById(
  id: string,
  volumes: readonly DictationGameVolume[] = DICTATION_GAME_VOLUMES,
): DictationGameBoss | null {
  for (const volume of volumes) {
    const boss = volume.bosses.find((entry) => entry.id === id);
    if (boss !== undefined) {
      return boss;
    }
  }
  return null;
}

/** Resolve a stored scripture id (any listed volume) into a renderable page. */
export function dictationGameScripturePage(
  id: string,
  volumes: readonly DictationGameVolume[] = DICTATION_GAME_VOLUMES,
): DictationGameScripturePage | null {
  const volume = volumeOfScripture(id, volumes);
  if (volume === null) {
    return null;
  }
  if (id === volume.final.id) {
    return { kind: 'final', volume: volume.number, ...volume.final };
  }
  const scripture = volume.scriptures.find((entry) => entry.id === id);
  if (scripture === undefined) {
    return null;
  }
  const chapter = volume.chapters.find(
    (entry) => entry.number === scripture.chapter,
  );
  return chapter === undefined
    ? null
    : {
        kind: 'chapter',
        volume: volume.number,
        ...scripture,
        chapterName: chapter.name,
      };
}

/**
 * Final-page completeness for one volume from the stored `journey.scriptures`:
 * which of that volume's chapter pages are still missing. The final id itself
 * does not count as a chapter.
 */
export function dictationGameFinalStatus(
  scriptures: readonly string[],
  volume: DictationGameVolume,
): DictationGameFinalStatus {
  const opened = new Set(scriptures);
  const missing = volume.scriptures.filter((entry) => !opened.has(entry.id));

  return {
    volume: volume.number,
    complete: missing.length === 0,
    openedChapters: volume.scriptures.length - missing.length,
    missingChapters: missing.map((entry) => entry.chapter),
    missingScriptureIds: missing.map((entry) => entry.id),
  };
}

/**
 * Structural checks for one volume's journey data (chapters, bosses,
 * companions) plus the shared player and minions. Returns an empty list when
 * the data is complete and consistent.
 */
export function validateDictationGameJourney(
  volume: DictationGameVolume,
): string[] {
  const issues: string[] = [];
  const { chapters, bosses, companions } = volume;
  const prefix = dictationGameVolumeIdPrefix(volume.number);

  if (chapters.length !== DICTATION_GAME_CHAPTER_COUNT) {
    issues.push(
      `expected ${DICTATION_GAME_CHAPTER_COUNT} chapters, got ${chapters.length}`,
    );
  }
  if (bosses.length !== DICTATION_GAME_CHAPTER_COUNT) {
    issues.push(
      `expected ${DICTATION_GAME_CHAPTER_COUNT} bosses, got ${bosses.length}`,
    );
  }
  if (companions.length !== 4) {
    issues.push(`expected 4 companions, got ${companions.length}`);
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
    ...chapters,
    ...bosses,
    ...companions,
    ...DICTATION_GAME_MINIONS,
  ].map((entry) => entry.id);
  if (new Set(allIds).size !== allIds.length) {
    issues.push('journey ids must be unique');
  }

  const chaptersByNumber = new Set(chapters.map((chapter) => chapter.number));

  chapters.forEach((chapter, index) => {
    const expectedId = `${prefix}chapter-${index + 1}`;
    if (chapter.number !== index + 1) {
      issues.push(`chapter ${chapter.id} must be number ${index + 1}`);
    }
    if (chapter.id !== expectedId) {
      issues.push(`chapter ${chapter.id} must have id ${expectedId}`);
    }
    if (chapter.name.trim().length === 0) {
      issues.push(`chapter ${chapter.id} has no name`);
    }
    if (chapter.theme.trim().length === 0) {
      issues.push(`chapter ${chapter.id} has no theme`);
    }
    const boss = bosses.find((entry) => entry.id === chapter.bossId);
    if (boss === undefined) {
      issues.push(`chapter ${chapter.id} references a missing boss`);
    } else if (boss.chapter !== chapter.number) {
      issues.push(`boss ${boss.id} belongs to the wrong chapter`);
    }
    if (chapter.companionId !== null) {
      const companion = companions.find(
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

  bosses.forEach((boss) => {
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

  companions.forEach((companion) => {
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

  const blob = JSON.stringify({
    chapters,
    bosses,
    companions,
    minions: DICTATION_GAME_MINIONS,
  }).toLowerCase();
  for (const term of DICTATION_GAME_BANNED_TERMS) {
    if (blob.includes(term)) {
      issues.push(`journey data contains the banned term "${term}"`);
    }
  }

  return issues;
}

function duplicateIds(ids: readonly string[]): boolean {
  return new Set(ids).size !== ids.length;
}

/**
 * Validate every volume in the list: play order, then each volume's journey
 * and content rules on their own (issues prefixed with the volume name), then
 * the ids that must stay unique across volumes so an id resolves to exactly
 * one volume. Returns an empty list when clean.
 */
export function validateDictationGameVolumes(
  volumes: readonly DictationGameVolume[] = DICTATION_GAME_VOLUMES,
): string[] {
  const issues: string[] = [];

  if (volumes.length === 0) {
    return ['expected at least one volume'];
  }

  volumes.forEach((volume, index) => {
    if (volume.number !== index + 1) {
      issues.push(
        `volume at position ${index + 1} must be number ${index + 1}, got ${volume.number}`,
      );
    }
    const named = volume.name.trim().length > 0;
    const label = named ? volume.name : `Quyển ${volume.number}`;
    if (!named) {
      issues.push(`${label}: volume has no name`);
    }
    for (const issue of [
      ...validateDictationGameJourney(volume),
      ...validateDictationGameContent(volume),
    ]) {
      issues.push(`${label}: ${issue}`);
    }
  });

  const ngoIds = volumes.flatMap((volume) => volume.ngos.map((ngo) => ngo.id));
  if (duplicateIds(ngoIds)) {
    issues.push('ngộ ids must be unique across volumes');
  }
  if (
    duplicateIds(
      volumes.flatMap((volume) => [
        ...volume.scriptures.map((scripture) => scripture.id),
        volume.final.id,
      ]),
    )
  ) {
    issues.push('scripture ids must be unique across volumes');
  }
  const bossIds = volumes.flatMap((volume) =>
    volume.bosses.map((boss) => boss.id),
  );
  if (duplicateIds(bossIds)) {
    issues.push('boss ids must be unique across volumes');
  }

  return issues;
}
