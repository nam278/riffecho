/**
 * Tàng Kinh Các view model for mobile (P3 #179, spec §6.6) — ported from
 * the extension's `features/dictation-game/library.ts` and the library /
 * reader labels in its `copy.ts` (boundaries keep mobile imports to
 * `@riff/lib/*` + `@riff/components/*`; semantics copied field for field).
 *
 * The shelf describes one quyển at a time; a locked quyển carries no card,
 * line or counter, so no text of it can render. Storage ids are validated
 * here, so a corrupt or unknown id can never unlock a page or leak locked
 * text. The reader order spans the opened pages of every volume.
 */
import {
  DICTATION_GAME_CHAPTER_COUNT,
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  DICTATION_GAME_VOLUMES,
  chapterNumberForTribulation,
  dictationGameFinalStatus,
  dictationGameNgoIds,
  dictationGameScriptureIds,
  dictationGameScripturePage,
  dictationGameVolumeByNumber,
  dictationGameVolumeForRuns,
  type DictationGameChapterScriptureId,
  type DictationGameFinalScriptureId,
  type DictationGameFinalStatus,
  type DictationGameNgoId,
  type DictationGameScriptureId,
  type DictationGameScripturePage,
  type DictationGameStoredTier,
  type DictationGameTier,
  type DictationGameVolume,
} from '@riff/lib/dictation-game';

import { dictationGameVolumeLabel } from '@/state/journey-view';

// --- Labels (extension copy.ts, verbatim) ---

export const DICTATION_GAME_LIBRARY_TITLE = 'Tàng Kinh Các';
export const DICTATION_GAME_LIBRARY_DESCRIPTION =
  'Trang chân kinh và dòng ngộ đã mở, chia theo từng quyển. Chỉ đọc trên máy, mở được cả khi game tắt.';
export const DICTATION_GAME_LIBRARY_PAGES_TAB = 'Trang kinh';
export const DICTATION_GAME_LIBRARY_NGOS_TAB = 'Ngộ';
export const DICTATION_GAME_LIBRARY_EMPTY =
  'Chưa có trang kinh nào. Hạ boss đầu tiên để mở.';
export const DICTATION_GAME_LIBRARY_EMPTY_VOLUME =
  'Quyển này chưa mở trang kinh nào.';
export const DICTATION_GAME_LIBRARY_BACK_TO_PRACTICE = 'Quay lại luyện';
export const DICTATION_GAME_LIBRARY_PREVIOUS = 'Trang trước';
export const DICTATION_GAME_LIBRARY_NEXT = 'Trang sau';
export const DICTATION_GAME_LIBRARY_CLOSE_LABEL = 'Đóng';
export const DICTATION_GAME_LIBRARY_LOADING = 'Đang mở Tàng Kinh Các…';
export const DICTATION_GAME_LIBRARY_UNAVAILABLE =
  'Chưa đọc được hồ sơ game trên máy. Thử lại.';
export const DICTATION_GAME_LIBRARY_RETRY = 'Thử lại';
export const DICTATION_GAME_LIBRARY_CURRENT_CHAPTER = 'Đang ở chặng này';
export const DICTATION_GAME_LIBRARY_VOLUME_SELECTOR_LABEL = 'Chọn quyển';
export const DICTATION_GAME_LIBRARY_SETTINGS_HINT =
  'Đọc trang kinh và dòng ngộ đã mở của từng quyển, kể cả khi game tắt.';
export const DICTATION_GAME_SCRIPTURE_MORAL_LABEL = 'Tâm pháp';

/** Locked final card: the summary page opens at the end of the journey. */
export const DICTATION_GAME_LIBRARY_FINAL_LOCK_LABEL =
  'Đạt 81 kiếp nạn để nhận';

/** A locked chapter names the boss the learner still has to beat. */
export function dictationGameChapterLockLabel(chapterNumber: number): string {
  return `Hạ boss chặng ${chapterNumber} để nhận`;
}

/** Locked quyển: the only text it may show, "Thỉnh Kinh để mở Quyển 2". */
export function dictationGameVolumeLockLabel(volumeNumber: number): string {
  return `Thỉnh Kinh để mở Quyển ${volumeNumber}`;
}

export function dictationGameScriptureStamp(
  page: DictationGameScripturePage,
): string {
  const volume = dictationGameVolumeLabel(page.volume);
  return page.kind === 'final'
    ? `${volume} · Tổng kết · ${DICTATION_GAME_JOURNEY_TRIBULATIONS} kiếp nạn`
    : `${volume} · Chặng ${page.chapter} · ${page.chapterName}`;
}

export function dictationGameScriptureProgress(
  page: DictationGameScripturePage,
): string {
  return page.kind === 'final'
    ? 'Trang cuối'
    : `Trang ${page.chapter}/${DICTATION_GAME_CHAPTER_COUNT}`;
}

type DictationGameFinalPage = Extract<
  DictationGameScripturePage,
  { kind: 'final' }
>;

export function dictationGameFinalStatusForPage(
  page: DictationGameScripturePage,
  scriptures: readonly string[],
): DictationGameFinalStatus | null {
  const finalPage: DictationGameFinalPage | null =
    page.kind === 'final' ? page : null;
  return finalPage === null
    ? null
    : dictationGameFinalStatus(
        scriptures,
        dictationGameVolumeByNumber(finalPage.volume),
      );
}

export function dictationGameFinalProgressLabel(
  status: DictationGameFinalStatus,
): string {
  return `Tàng Kinh Các · ${dictationGameVolumeLabel(status.volume)} · ${status.openedChapters}/${DICTATION_GAME_CHAPTER_COUNT} trang chặng`;
}

function finalStatusLine(
  status: DictationGameFinalStatus,
  volumes: readonly DictationGameVolume[],
  missingPrefix: string,
): string {
  if (status.complete) {
    return 'Đủ 9/9 trang chặng — bản đầy đủ.';
  }
  const chapters =
    volumes.find((volume) => volume.number === status.volume)?.chapters ?? [];
  const labels = status.missingChapters.map((chapterNumber) => {
    const chapter = chapters.find((entry) => entry.number === chapterNumber);
    return chapter === undefined
      ? `chặng ${chapterNumber}`
      : `chặng ${chapterNumber} (${chapter.name})`;
  });
  return `${missingPrefix} ${status.missingChapters.length} trang: ${labels.join(', ')}.`;
}

export function dictationGameFinalStatusLine(
  status: DictationGameFinalStatus,
  volumes: readonly DictationGameVolume[] = DICTATION_GAME_VOLUMES,
): string {
  return finalStatusLine(status, volumes, 'Còn thiếu');
}

export function dictationGamePrestigeMissingLine(
  status: DictationGameFinalStatus,
  volumes: readonly DictationGameVolume[] = DICTATION_GAME_VOLUMES,
): string {
  return finalStatusLine(
    status,
    volumes,
    `${dictationGameVolumeLabel(status.volume)} còn thiếu`,
  );
}

// --- View types (extension library.ts, verbatim) ---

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
  /** Card tier; null while locked. */
  tier: DictationGameTier | null;
};

/** `play.tiers`: only cards above Thường are listed. */
type DictationGameTiers = Readonly<
  Partial<Record<string, DictationGameStoredTier>>
>;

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

export type DictationGameLibraryVolumeView = {
  number: number;
  /** "Quyển 2". */
  label: string;
  /** Against the run: the quyển in play, one walked already, or not reached. */
  run: 'now' | 'past' | 'later';
  unlocked: boolean;
  /** The lock hint; null once unlocked. */
  lockedLabel: string | null;
  /** Null while locked: a locked quyển shows no counter. */
  pageProgress: DictationGameLibraryProgress | null;
  ngoProgress: DictationGameLibraryProgress | null;
  /** Empty while locked, so neither a title nor a name can leak. */
  cards: DictationGameLibraryPageCard[];
  ngoGroups: DictationGameLibraryNgoGroup[];
};

export type DictationGameLibraryProfileSlice = {
  /** `journey.runs`: completed Thỉnh Kinh, which picks the active quyển. */
  runs: number;
  scriptures: readonly string[];
  ngos: readonly string[];
  /** `journey.tribulation`, highlighting the current chapter of the active quyển. */
  tribulation: number;
  /** `play.tiers`. */
  tiers?: DictationGameTiers;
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

// --- Helpers (extension library.ts, verbatim) ---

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

/** Opened chapter pages over every listed volume (27 with three shipped). */
export function dictationGameLibraryAllPageProgress(
  scriptures: readonly string[],
  volumes: readonly DictationGameVolume[] = DICTATION_GAME_VOLUMES,
): DictationGameLibraryProgress {
  const { opened, total } = pageCounts(scriptures, volumes);
  return { opened, total, label: `${opened}/${total} trang` };
}

/** Opened ngộ lines over every listed volume (243 with three shipped). */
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
 */
export function dictationGameLibraryNgoGroups(
  ngos: readonly string[],
  tribulation: number,
  volume: DictationGameVolume,
  tiers: DictationGameTiers = {},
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
    const lines: DictationGameLibraryNgoLine[] = volume.ngos
      .filter((ngo) => ngo.chapter === chapter.number)
      .map((ngo) => {
        const lineOpened = opened.has(ngo.id);
        return {
          id: ngo.id,
          tribulation: ngo.tribulation,
          opened: lineOpened,
          text: lineOpened ? ngo.text : null,
          tier: lineOpened ? (tiers[ngo.id] ?? 'common') : null,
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
 * A quyển is open when the run has reached it, or when the profile already
 * holds one of its ids.
 */
function volumeUnlocked(
  volume: DictationGameVolume,
  active: DictationGameVolume,
  profile: DictationGameLibraryProfileSlice,
): boolean {
  return (
    volume.number <= active.number ||
    openedScriptureIds(profile.scriptures, [volume]).size > 0 ||
    openedNgoIds(profile.ngos, [volume]).size > 0
  );
}

/** The library grouped by quyển, one view per shipped volume in order. */
export function dictationGameLibraryVolumes(
  profile: DictationGameLibraryProfileSlice,
): DictationGameLibraryVolumeView[] {
  const active = dictationGameVolumeForRuns(profile.runs);
  return DICTATION_GAME_VOLUMES.map((volume) => {
    const label = dictationGameVolumeLabel(volume.number);
    if (!volumeUnlocked(volume, active, profile)) {
      return {
        number: volume.number,
        label,
        run: 'later',
        unlocked: false,
        lockedLabel: dictationGameVolumeLockLabel(volume.number),
        pageProgress: null,
        ngoProgress: null,
        cards: [],
        ngoGroups: [],
      };
    }
    return {
      number: volume.number,
      label,
      run:
        volume.number === active.number
          ? 'now'
          : volume.number < active.number
            ? 'past'
            : 'later',
      unlocked: true,
      lockedLabel: null,
      pageProgress: dictationGameLibraryPageProgress(
        profile.scriptures,
        volume,
      ),
      ngoProgress: dictationGameLibraryNgoProgress(profile.ngos, volume),
      cards: dictationGameLibraryPageCards(profile.scriptures, volume),
      ngoGroups: dictationGameLibraryNgoGroups(
        profile.ngos,
        volume.number === active.number ? profile.tribulation : 0,
        volume,
        profile.tiers,
      ).map((group) =>
        volume.number === active.number
          ? group
          : { ...group, current: false },
      ),
    };
  });
}

/**
 * What the page shelf says when the selected quyển has no opened page.
 */
export type DictationGameLibraryEmptyShelf = 'practice' | 'neutral' | null;

export function dictationGameLibraryEmptyShelf(
  view: DictationGameLibraryVolumeView,
): DictationGameLibraryEmptyShelf {
  if (!view.unlocked || view.cards.some((card) => card.unlocked)) {
    return null;
  }
  return view.run === 'now' ? 'practice' : 'neutral';
}

/** The quyển on screen: the learner's pick when it exists, else the active one. */
export function dictationGameLibraryVolumeSelection(
  views: readonly DictationGameLibraryVolumeView[],
  picked: number | null,
): DictationGameLibraryVolumeView {
  const view =
    views.find((entry) => entry.number === picked) ??
    views.find((entry) => entry.run === 'now') ??
    views[0];
  if (view === undefined) {
    throw new Error('dictation game: the library has no quyển');
  }
  return view;
}

/**
 * Reader order: every opened page, quyển by quyển, chapter 1…9 then the final
 * summary of each. The reader never shows a locked page.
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

/** One-line progress for the Settings row over every shipped volume. */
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
