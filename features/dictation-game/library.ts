/**
 * Tàng Kinh Các view model (v1.32, issue #123).
 *
 * Pure helpers for the read-only scripture library: the ten-card shelf, the
 * two progress counters, the 81 ngộ lines grouped by chapter, the reader
 * order and the settings-row availability. Storage ids are validated here so
 * a corrupt or unknown id can never unlock a page or leak locked text; React
 * only lays the result out.
 *
 * Volumes (v1.34, #140): the shelf, counters and ngộ groups describe one
 * volume, which the caller must pass (the run's volume), while the reader
 * order, availability and the Settings summary span every shipped volume.
 *
 * No Chrome, React or storage. The content itself stays in
 * `lib/dictation-game/content.ts` so copy is never duplicated.
 */

import {
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  DICTATION_GAME_VOLUMES,
  chapterNumberForTribulation,
  dictationGameNgoIds,
  dictationGameScriptureIds,
  dictationGameScripturePage,
  type DictationGameVolume,
  type DictationGameChapterScriptureId,
  type DictationGameFinalScriptureId,
  type DictationGameNgoId,
  type DictationGameScriptureId,
  type DictationGameScripturePage,
} from '@/lib/dictation-game';

/** Locked final card: the summary page opens at the end of the journey. */
export const DICTATION_GAME_LIBRARY_FINAL_LOCK_LABEL =
  'Đạt 81 kiếp nạn để nhận';

/** A locked chapter names the boss the learner still has to beat. */
export function dictationGameChapterLockLabel(chapterNumber: number): string {
  return `Hạ boss chặng ${chapterNumber} để nhận`;
}

export type DictationGameLibraryChapterCard = {
  kind: 'chapter';
  id: DictationGameChapterScriptureId;
  chapter: number;
  chapterName: string;
  /** Boss guarding the chapter, for the silhouette on the locked card. */
  bossId: string;
  title: string;
  unlocked: boolean;
  lockedLabel: string;
};

export type DictationGameLibraryFinalCard = {
  kind: 'final';
  /** The volume's summary page id (`final`, `q2-final`…). */
  id: DictationGameFinalScriptureId;
  title: string;
  unlocked: boolean;
  lockedLabel: string;
};

export type DictationGameLibraryPageCard =
  | DictationGameLibraryChapterCard
  | DictationGameLibraryFinalCard;

export type DictationGameLibraryProgress = {
  opened: number;
  total: number;
  /** One volume's ready-to-render "x/9 trang" or "y/81 ngộ". */
  label: string;
};

export type DictationGameLibraryNgoLine = {
  id: DictationGameNgoId;
  tribulation: number;
  opened: boolean;
  /** Null while locked: the line is only readable after its check. */
  text: string | null;
};

export type DictationGameLibraryNgoGroup = {
  chapter: number;
  chapterName: string;
  theme: string;
  /** The chapter of the upcoming tribulation, highlighted in the tab. */
  current: boolean;
  openedCount: number;
  total: number;
  lines: DictationGameLibraryNgoLine[];
};

export type DictationGameLibraryReaderPage = {
  id: DictationGameScriptureId;
  page: DictationGameScripturePage;
};

export type DictationGameLibraryReaderPosition = {
  index: number;
  total: number;
  previousId: DictationGameScriptureId | null;
  nextId: DictationGameScriptureId | null;
};

/** Stored ids that name a page of these volumes; anything else is ignored. */
function openedScriptureIds(
  scriptures: readonly string[],
  volumes: readonly DictationGameVolume[],
): ReadonlySet<string> {
  const known = new Set<string>(dictationGameScriptureIds(volumes));
  return new Set(scriptures.filter((id) => known.has(id)));
}

/** Stored ids that name a ngộ line of these volumes; others are ignored. */
function openedNgoIds(
  ngos: readonly string[],
  volumes: readonly DictationGameVolume[],
): ReadonlySet<string> {
  const known = new Set<string>(dictationGameNgoIds(volumes));
  return new Set(ngos.filter((id) => known.has(id)));
}

/**
 * The shelf of one volume: nine chapter cards in journey order plus the final
 * summary card. Locked cards keep their chapter/name/title but render the boss
 * hint instead of opening the reader.
 */
export function dictationGameLibraryPageCards(
  scriptures: readonly string[],
  volume: DictationGameVolume,
): DictationGameLibraryPageCard[] {
  const opened = openedScriptureIds(scriptures, [volume]);
  const cards: DictationGameLibraryPageCard[] = volume.scriptures.map(
    (scripture) => {
      const chapter = volume.chapters.find(
        (entry) => entry.number === scripture.chapter,
      );
      return {
        kind: 'chapter' as const,
        id: scripture.id,
        chapter: scripture.chapter,
        chapterName: chapter?.name ?? `Chặng ${scripture.chapter}`,
        bossId: chapter?.bossId ?? '',
        title: scripture.title,
        unlocked: opened.has(scripture.id),
        lockedLabel: dictationGameChapterLockLabel(scripture.chapter),
      };
    },
  );

  cards.push({
    kind: 'final',
    id: volume.final.id,
    title: volume.final.title,
    unlocked: opened.has(volume.final.id),
    lockedLabel: DICTATION_GAME_LIBRARY_FINAL_LOCK_LABEL,
  });

  return cards;
}

function pageCounts(
  scriptures: readonly string[],
  volumes: readonly DictationGameVolume[],
): { opened: number; total: number } {
  const opened = openedScriptureIds(scriptures, volumes);
  const chapterPages = volumes.flatMap((volume) => volume.scriptures);
  return {
    opened: chapterPages.filter((scripture) => opened.has(scripture.id)).length,
    total: chapterPages.length,
  };
}

function ngoCounts(
  ngos: readonly string[],
  volumes: readonly DictationGameVolume[],
): { opened: number; total: number } {
  return {
    opened: openedNgoIds(ngos, volumes).size,
    total: volumes.reduce((sum, volume) => sum + volume.ngos.length, 0),
  };
}

/** One volume's opened chapter pages over nine; the final page never counts. */
export function dictationGameLibraryPageProgress(
  scriptures: readonly string[],
  volume: DictationGameVolume,
): DictationGameLibraryProgress {
  const { opened, total } = pageCounts(scriptures, [volume]);
  return { opened, total, label: `${opened}/${total} trang` };
}

/** One volume's opened ngộ lines over 81; unknown ids are ignored. */
export function dictationGameLibraryNgoProgress(
  ngos: readonly string[],
  volume: DictationGameVolume,
): DictationGameLibraryProgress {
  const { opened, total } = ngoCounts(ngos, [volume]);
  return { opened, total, label: `${opened}/${total} ngộ` };
}

/**
 * Opened chapter pages over every listed volume (18 with two shipped); the
 * Thỉnh Kinh card counts the whole collection, not one quyển.
 */
export function dictationGameLibraryAllPageProgress(
  scriptures: readonly string[],
  volumes: readonly DictationGameVolume[] = DICTATION_GAME_VOLUMES,
): DictationGameLibraryProgress {
  const { opened, total } = pageCounts(scriptures, volumes);
  return { opened, total, label: `${opened}/${total} trang` };
}

/** Opened ngộ lines over every listed volume (162 with two shipped). */
export function dictationGameLibraryAllNgoProgress(
  ngos: readonly string[],
  volumes: readonly DictationGameVolume[] = DICTATION_GAME_VOLUMES,
): DictationGameLibraryProgress {
  const { opened, total } = ngoCounts(ngos, volumes);
  return { opened, total, label: `${opened}/${total} ngộ` };
}

/**
 * One volume's 81 ngộ lines grouped under their chapter. Locked lines carry a
 * null text, so the view cannot accidentally reveal an unopened line.
 * `tribulation` is the run's progress and highlights the current chapter.
 */
export function dictationGameLibraryNgoGroups(
  ngos: readonly string[],
  tribulation: number,
  volume: DictationGameVolume,
): DictationGameLibraryNgoGroup[] {
  const opened = openedNgoIds(ngos, [volume]);
  const completed = Number.isFinite(tribulation)
    ? Math.min(
        DICTATION_GAME_JOURNEY_TRIBULATIONS,
        Math.max(0, Math.trunc(tribulation)),
      )
    : 0;
  const currentChapter =
    completed >= DICTATION_GAME_JOURNEY_TRIBULATIONS
      ? volume.chapters.length
      : chapterNumberForTribulation(completed + 1);

  return volume.chapters.map((chapter) => {
    const lines: DictationGameLibraryNgoLine[] = volume.ngos.filter(
      (ngo) => ngo.chapter === chapter.number,
    ).map((ngo) => {
      const lineOpened = opened.has(ngo.id);
      return {
        id: ngo.id,
        tribulation: ngo.tribulation,
        opened: lineOpened,
        text: lineOpened ? ngo.text : null,
      };
    });

    return {
      chapter: chapter.number,
      chapterName: chapter.name,
      theme: chapter.theme,
      current: chapter.number === currentChapter,
      openedCount: lines.filter((line) => line.opened).length,
      total: lines.length,
      lines,
    };
  });
}

/**
 * Reader order: only opened pages, volume by volume, chapter 1…9 then the
 * final summary of each. The reader never shows a locked page, so
 * previous/next skip them naturally.
 */
export function dictationGameLibraryReaderPages(
  scriptures: readonly string[],
): DictationGameLibraryReaderPage[] {
  const opened = openedScriptureIds(scriptures, DICTATION_GAME_VOLUMES);

  const pages: DictationGameLibraryReaderPage[] = [];
  for (const id of dictationGameScriptureIds(DICTATION_GAME_VOLUMES)) {
    if (!opened.has(id)) {
      continue;
    }
    const page = dictationGameScripturePage(id);
    if (page !== null) {
      pages.push({ id, page });
    }
  }
  return pages;
}

/** Previous/next inside the opened set; null when the id is not readable. */
export function dictationGameLibraryReaderPosition(
  pages: readonly DictationGameLibraryReaderPage[],
  id: string,
): DictationGameLibraryReaderPosition | null {
  const index = pages.findIndex((entry) => entry.id === id);
  if (index === -1) {
    return null;
  }
  return {
    index,
    total: pages.length,
    previousId: pages[index - 1]?.id ?? null,
    nextId: pages[index + 1]?.id ?? null,
  };
}

/** The Settings row appears once any shipped volume holds something to read. */
export function dictationGameLibraryHasContent(
  scriptures: readonly string[],
  ngos: readonly string[],
): boolean {
  return (
    openedScriptureIds(scriptures, DICTATION_GAME_VOLUMES).size > 0 ||
    openedNgoIds(ngos, DICTATION_GAME_VOLUMES).size > 0
  );
}

/**
 * One-line progress for the Settings row over every shipped volume:
 * "3/18 trang · 12/162 ngộ" with Quyển 1 and Quyển 2 shipped.
 */
export function dictationGameLibrarySummary(
  scriptures: readonly string[],
  ngos: readonly string[],
): string {
  const pages = pageCounts(scriptures, DICTATION_GAME_VOLUMES);
  const lines = ngoCounts(ngos, DICTATION_GAME_VOLUMES);
  return (
    `${pages.opened}/${pages.total} trang · ` +
    `${lines.opened}/${lines.total} ngộ`
  );
}
