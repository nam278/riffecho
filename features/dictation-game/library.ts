/**
 * Tàng Kinh Các view model (v1.32, issue #123).
 *
 * Pure helpers for the read-only scripture library: the ten-card shelf, the
 * two progress counters, the 81 ngộ lines grouped by chapter, the reader
 * order and the settings-row availability. Storage ids are validated here so
 * a corrupt or unknown id can never unlock a page or leak locked text; React
 * only lays the result out.
 *
 * No Chrome, React or storage. The content itself stays in
 * `lib/dictation-game/content.ts` so copy is never duplicated.
 */

import {
  DICTATION_GAME_CHAPTERS,
  DICTATION_GAME_CHAPTER_SCRIPTURES,
  DICTATION_GAME_FINAL_SCRIPTURE,
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  DICTATION_GAME_NGOS,
  chapterNumberForTribulation,
  dictationGameScripturePage,
  type DictationGameChapterScriptureId,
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
  id: 'final';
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
  /** Ready-to-render "x/9 trang" or "y/81 ngộ". */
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

function openedScriptureIds(
  scriptures: readonly string[],
): ReadonlySet<string> {
  const opened = new Set<string>();
  for (const id of scriptures) {
    if (
      id === DICTATION_GAME_FINAL_SCRIPTURE.id ||
      DICTATION_GAME_CHAPTER_SCRIPTURES.some(
        (scripture) => scripture.id === id,
      )
    ) {
      opened.add(id);
    }
  }
  return opened;
}

function openedNgoIds(ngos: readonly string[]): ReadonlySet<string> {
  const opened = new Set<string>();
  for (const id of ngos) {
    const match = /^ngo-(\d+)$/.exec(id);
    if (match === null) {
      continue;
    }
    const tribulation = Number(match[1]);
    if (DICTATION_GAME_NGOS[tribulation - 1]?.id === id) {
      opened.add(id);
    }
  }
  return opened;
}

/**
 * The shelf: nine chapter cards in journey order plus the final summary card.
 * Locked cards keep their chapter/name/title but render the boss hint instead
 * of opening the reader.
 */
export function dictationGameLibraryPageCards(
  scriptures: readonly string[],
): DictationGameLibraryPageCard[] {
  const opened = openedScriptureIds(scriptures);
  const cards: DictationGameLibraryPageCard[] =
    DICTATION_GAME_CHAPTER_SCRIPTURES.map((scripture) => {
      const chapter = DICTATION_GAME_CHAPTERS.find(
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
    });

  cards.push({
    kind: 'final',
    id: DICTATION_GAME_FINAL_SCRIPTURE.id,
    title: DICTATION_GAME_FINAL_SCRIPTURE.title,
    unlocked: opened.has(DICTATION_GAME_FINAL_SCRIPTURE.id),
    lockedLabel: DICTATION_GAME_LIBRARY_FINAL_LOCK_LABEL,
  });

  return cards;
}

/** Opened chapter pages over nine; the final page never counts here. */
export function dictationGameLibraryPageProgress(
  scriptures: readonly string[],
): DictationGameLibraryProgress {
  const opened = openedScriptureIds(scriptures);
  const total = DICTATION_GAME_CHAPTER_SCRIPTURES.length;
  const count = DICTATION_GAME_CHAPTER_SCRIPTURES.filter((scripture) =>
    opened.has(scripture.id),
  ).length;
  return { opened: count, total, label: `${count}/${total} trang` };
}

/** Opened ngộ lines over 81; ids outside the shipped content are ignored. */
export function dictationGameLibraryNgoProgress(
  ngos: readonly string[],
): DictationGameLibraryProgress {
  const total = DICTATION_GAME_JOURNEY_TRIBULATIONS;
  const count = openedNgoIds(ngos).size;
  return { opened: count, total, label: `${count}/${total} ngộ` };
}

/**
 * All 81 ngộ lines grouped under their chapter. Locked lines carry a null
 * text, so the view cannot accidentally reveal an unopened line.
 */
export function dictationGameLibraryNgoGroups(
  ngos: readonly string[],
  tribulation: number,
): DictationGameLibraryNgoGroup[] {
  const opened = openedNgoIds(ngos);
  const completed = Number.isFinite(tribulation)
    ? Math.min(
        DICTATION_GAME_JOURNEY_TRIBULATIONS,
        Math.max(0, Math.trunc(tribulation)),
      )
    : 0;
  const currentChapter =
    completed >= DICTATION_GAME_JOURNEY_TRIBULATIONS
      ? DICTATION_GAME_CHAPTERS.length
      : chapterNumberForTribulation(completed + 1);

  return DICTATION_GAME_CHAPTERS.map((chapter) => {
    const lines: DictationGameLibraryNgoLine[] = DICTATION_GAME_NGOS.filter(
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
 * Reader order: only opened pages, chapter 1…9 then the final summary. The
 * reader never shows a locked page, so previous/next skip them naturally.
 */
export function dictationGameLibraryReaderPages(
  scriptures: readonly string[],
): DictationGameLibraryReaderPage[] {
  const opened = openedScriptureIds(scriptures);
  const orderedIds: DictationGameScriptureId[] = [
    ...DICTATION_GAME_CHAPTER_SCRIPTURES.map((scripture) => scripture.id),
    DICTATION_GAME_FINAL_SCRIPTURE.id,
  ];

  const pages: DictationGameLibraryReaderPage[] = [];
  for (const id of orderedIds) {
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

/** The Settings row appears only once the profile holds something to read. */
export function dictationGameLibraryHasContent(
  scriptures: readonly string[],
  ngos: readonly string[],
): boolean {
  return (
    openedScriptureIds(scriptures).size > 0 || openedNgoIds(ngos).size > 0
  );
}

/** One-line progress for the Settings row: "3/9 trang · 12/81 ngộ". */
export function dictationGameLibrarySummary(
  scriptures: readonly string[],
  ngos: readonly string[],
): string {
  return `${dictationGameLibraryPageProgress(scriptures).label} · ${
    dictationGameLibraryNgoProgress(ngos).label
  }`;
}
