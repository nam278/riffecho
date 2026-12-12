/**
 * Journey drawer view model (v1.32, issue #124).
 *
 * Pure helpers for the Hành trình map: the nine chapters in order, the
 * current position, the stored-page vs survivor distinction, the four
 * companion beats and the Thỉnh Kinh summary at 81. Storage ids are validated
 * here, so a corrupt or unknown id can never mark a chapter cleared; React
 * only lays the result out.
 *
 * Chapter state comes from the stored profile, not from the UI:
 * - `passed` means the chapter's ninth tribulation is completed;
 * - `scriptureOpened` reads the chapter's page (the volume's scripture for
 *   that chapter number) from `journey.scriptures`, which survives prestige —
 *   a passed chapter without its page is a survivor boss, a passed chapter
 *   with its page is cleared;
 * - `current` is the chapter that holds the next tribulation (chapter 1
 *   before the first check, none once the journey is complete).
 *
 * Chapters, bosses, companions and the page/ngộ counters come from the volume
 * the run plays (`dictationGameVolumeForProfile`), never from Quyển 1 arrays.
 *
 * No Chrome, React or storage.
 */

import {
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  DICTATION_GAME_MAX_LEVEL,
  DICTATION_GAME_PLAYER,
  DICTATION_GAME_TRIBULATIONS_PER_CHAPTER,
  DICTATION_GAME_VOLUMES,
  canPrestigeDictationGameProfile,
  chapterNumberForTribulation,
  companionsUnlockedAt,
  dictationGameFinalStatus,
  dictationGameNgoById,
  dictationGamePlayerFormForTribulation,
  dictationGameVolumeForProfile,
  dictationGameVolumeForRuns,
  dictationGameXpForNextLevel,
  type DictationGameChapterScriptureId,
  type DictationGameFinalStatus,
  type DictationGamePlayerFormKey,
  type DictationGameProfile,
  type DictationGameVolume,
} from '@/lib/dictation-game';

import {
  dictationGameLibraryAllNgoProgress,
  dictationGameLibraryAllPageProgress,
  dictationGameLibraryNgoProgress,
  dictationGameLibraryPageProgress,
} from './library';
import {
  DICTATION_GAME_JOURNEY_CHAPTER_CLEARED_LABEL,
  DICTATION_GAME_JOURNEY_CHAPTER_SURVIVED_LABEL,
  DICTATION_GAME_JOURNEY_CHAPTER_UPCOMING_LABEL,
  DICTATION_GAME_JOURNEY_PLAYER_COMPLETE,
  dictationGameCompanionJoinLabel,
  dictationGameCompanionsHint,
  dictationGameJourneyCurrentLabel,
  dictationGameJourneyPlayerLine,
  dictationGameRunLabel,
} from './copy';

export type DictationGameJourneyChapterStatus =
  | 'cleared'
  | 'survived'
  | 'current'
  | 'upcoming';

export type DictationGameJourneyBossView = {
  id: string;
  name: string;
  title: string;
  /** The chapter page is stored, so this boss fell at least once. */
  defeated: boolean;
};

export type DictationGameJourneyCompanionView = {
  id: string;
  name: string;
  title: string;
  beat: string;
  unlocked: boolean;
  /** 0 means present from the start. */
  joinsAfterChapter: number;
  joinLabel: string;
};

/** One opened ngộ line in the journey log, newest first. */
export type DictationGameJourneyNgoView = {
  id: string;
  /** Quyển the line belongs to; the log mixes quyển. */
  volumeNumber: number;
  tribulation: number;
  text: string;
};

/** The protagonist card at the top of the journey drawer. */
export type DictationGameJourneyPlayerView = {
  name: string;
  /** Visual frame stage; changes at chapter-boundary form milestones. */
  form: DictationGamePlayerFormKey;
  /** Public-domain form label for the current milestone. */
  formLabel: string;
  /** Current chapter/tribulation, or the Linh Sơn line at 81. */
  stateLabel: string;
};

export type DictationGameJourneyChapterView = {
  number: number;
  name: string;
  theme: string;
  status: DictationGameJourneyChapterStatus;
  /** Ready-to-render status line; never colour-only. */
  statusLabel: string;
  /** Completed tribulations inside this chapter, 0–9. */
  completedTribulations: number;
  totalTribulations: number;
  /** Stored page id for the chapter (`chapter-N`); null if none. */
  scriptureId: DictationGameChapterScriptureId | null;
  /** Page held, possibly from an earlier run. */
  scriptureOpened: boolean;
  boss: DictationGameJourneyBossView;
  /** Companion beat this chapter brings, or null. */
  companion: DictationGameJourneyCompanionView | null;
};

export type DictationGameJourneyView = {
  level: number;
  xp: number;
  xpToNextLevel: number;
  maxLevel: boolean;
  streak: number;
  bestStreak: number;
  /** Completed runs; the run in progress is `runs + 1`. */
  runs: number;
  /** Quyển the run in progress plays, and its data name. */
  volumeNumber: number;
  volumeName: string;
  /** "Ván N · Quyển M". */
  runLabel: string;
  tribulation: number;
  totalTribulations: number;
  complete: boolean;
  progressLabel: string;
  player: DictationGameJourneyPlayerView;
  chapters: DictationGameJourneyChapterView[];
  companions: DictationGameJourneyCompanionView[];
  companionsHint: string;
  /** Latest opened ngộ lines, newest first (drawer log, not the full list). */
  recentNgos: DictationGameJourneyNgoView[];
  /** Counters of the quyển being played. */
  pagesOpened: number;
  totalPages: number;
  ngosOpened: number;
  totalNgos: number;
  /** Thỉnh Kinh is offered at 81. */
  prestigeEligible: boolean;
};

export type DictationGamePrestigeView = {
  eligible: boolean;
  runs: number;
  /** Quyển of the run that just reached 81. */
  volumeNumber: number;
  /** The run in progress (`runs + 1`); it ends at 81. */
  completedRun: number;
  /** The run the learner starts with **Bắt đầu hành trình mới**. */
  nextRun: number;
  /** Quyển the next run plays; equals `volumeNumber` on the last quyển. */
  nextVolumeNumber: number;
  nextVolumeName: string;
  /** True when Thỉnh Kinh opens a quyển the learner has not played. */
  opensNewVolume: boolean;
  level: number;
  xp: number;
  xpToNextLevel: number;
  maxLevel: boolean;
  streak: number;
  bestStreak: number;
  totalSentences: number;
  totalPerfect: number;
  /** Chapter pages and ngộ lines held across every quyển. */
  pagesOpened: number;
  totalPages: number;
  ngosOpened: number;
  totalNgos: number;
  /** Missing pages of the quyển that just ended. */
  finalStatus: DictationGameFinalStatus;
};

function clampTribulation(tribulation: number): number {
  if (!Number.isFinite(tribulation)) {
    return 0;
  }
  return Math.min(
    DICTATION_GAME_JOURNEY_TRIBULATIONS,
    Math.max(0, Math.trunc(tribulation)),
  );
}

function companionViews(
  tribulation: number,
  volume: DictationGameVolume,
): DictationGameJourneyCompanionView[] {
  const unlocked = new Set(
    companionsUnlockedAt(tribulation, volume).map((companion) => companion.id),
  );
  return volume.companions.map((companion) => ({
    id: companion.id,
    name: companion.name,
    title: companion.title,
    beat: companion.beat,
    joinsAfterChapter: companion.joinsAfterChapter,
    unlocked: unlocked.has(companion.id),
    joinLabel: dictationGameCompanionJoinLabel(companion.joinsAfterChapter),
  }));
}

/**
 * Latest opened ngộ lines for the journey log, from any shipped volume. The
 * stored order is unlock order, so walk it backwards; malformed or unknown ids
 * are skipped so a corrupt profile can never surface locked text.
 */
export function dictationGameJourneyRecentNgos(
  ngos: readonly string[],
  limit = 4,
  volumes: readonly DictationGameVolume[] = DICTATION_GAME_VOLUMES,
): DictationGameJourneyNgoView[] {
  const safeLimit = Math.min(81, Math.max(0, Math.trunc(limit)));
  if (safeLimit === 0) {
    return [];
  }
  const views: DictationGameJourneyNgoView[] = [];
  for (
    let index = ngos.length - 1;
    index >= 0 && views.length < safeLimit;
    index -= 1
  ) {
    const id = ngos[index] ?? '';
    const ngo = dictationGameNgoById(id, volumes);
    const volume = volumes.find((entry) =>
      entry.ngos.some((line) => line.id === id),
    );
    if (ngo === null || volume === undefined) {
      continue;
    }
    views.push({
      id: ngo.id,
      volumeNumber: volume.number,
      tribulation: ngo.tribulation,
      text: ngo.text,
    });
  }
  return views;
}

/**
 * The nine-chapter map plus the companion roster, from one stored profile.
 * `volumes` is the shipped list; tests inject a longer one.
 */
export function dictationGameJourneyView(
  profile: DictationGameProfile,
  volumes: readonly DictationGameVolume[] = DICTATION_GAME_VOLUMES,
): DictationGameJourneyView {
  const volume = dictationGameVolumeForProfile(profile, volumes);
  const tribulation = clampTribulation(profile.journey.tribulation);
  const complete = tribulation >= DICTATION_GAME_JOURNEY_TRIBULATIONS;
  const nextChapter = complete
    ? null
    : chapterNumberForTribulation(tribulation + 1);
  const storedPages = new Set(profile.journey.scriptures);
  const companions = companionViews(tribulation, volume);
  const companionById = new Map(
    companions.map((companion) => [companion.id, companion]),
  );
  const playerForm = dictationGamePlayerFormForTribulation(tribulation);

  const chapters: DictationGameJourneyChapterView[] = volume.chapters.map(
    (chapter) => {
      const passed =
        tribulation >=
        chapter.number * DICTATION_GAME_TRIBULATIONS_PER_CHAPTER;
      const current = !passed && chapter.number === nextChapter;
      const completedTribulations = passed
        ? DICTATION_GAME_TRIBULATIONS_PER_CHAPTER
        : current
          ? Math.min(
              DICTATION_GAME_TRIBULATIONS_PER_CHAPTER,
              Math.max(
                0,
                tribulation -
                  (chapter.number - 1) * DICTATION_GAME_TRIBULATIONS_PER_CHAPTER,
              ),
            )
          : 0;
      const scriptureId =
        volume.scriptures.find(
          (scripture) => scripture.chapter === chapter.number,
        )?.id ?? null;
      const scriptureOpened =
        scriptureId !== null && storedPages.has(scriptureId);
      const status: DictationGameJourneyChapterStatus = passed
        ? scriptureOpened
          ? 'cleared'
          : 'survived'
        : current
          ? 'current'
          : 'upcoming';
      const statusLabel =
        status === 'cleared'
          ? DICTATION_GAME_JOURNEY_CHAPTER_CLEARED_LABEL
          : status === 'survived'
            ? DICTATION_GAME_JOURNEY_CHAPTER_SURVIVED_LABEL
            : status === 'current'
              ? dictationGameJourneyCurrentLabel(completedTribulations)
              : DICTATION_GAME_JOURNEY_CHAPTER_UPCOMING_LABEL;
      const boss = volume.bosses.find((entry) => entry.id === chapter.bossId);

      return {
        number: chapter.number,
        name: chapter.name,
        theme: chapter.theme,
        status,
        statusLabel,
        completedTribulations,
        totalTribulations: DICTATION_GAME_TRIBULATIONS_PER_CHAPTER,
        scriptureId,
        scriptureOpened,
        boss: {
          id: chapter.bossId,
          name: boss?.name ?? '',
          title: boss?.title ?? '',
          defeated: scriptureOpened,
        },
        companion:
          chapter.companionId === null
            ? null
            : (companionById.get(chapter.companionId) ?? null),
      };
    },
  );

  const pages = dictationGameLibraryPageProgress(
    profile.journey.scriptures,
    volume,
  );
  const ngos = dictationGameLibraryNgoProgress(profile.journey.ngos, volume);

  return {
    level: profile.level,
    xp: profile.xp,
    xpToNextLevel: dictationGameXpForNextLevel(profile.level),
    maxLevel: profile.level >= DICTATION_GAME_MAX_LEVEL,
    streak: profile.streak,
    bestStreak: profile.bestStreak,
    runs: profile.journey.runs,
    volumeNumber: volume.number,
    volumeName: volume.name,
    runLabel: dictationGameRunLabel(profile.journey.runs + 1, volume.number),
    tribulation,
    totalTribulations: DICTATION_GAME_JOURNEY_TRIBULATIONS,
    complete,
    progressLabel: `${tribulation}/${DICTATION_GAME_JOURNEY_TRIBULATIONS} kiếp nạn`,
    player: {
      name: DICTATION_GAME_PLAYER.name,
      form: playerForm.key,
      formLabel: playerForm.label,
      stateLabel: complete
        ? DICTATION_GAME_JOURNEY_PLAYER_COMPLETE
        : dictationGameJourneyPlayerLine(nextChapter ?? 1, tribulation),
    },
    chapters,
    companions,
    companionsHint: dictationGameCompanionsHint(volume.number),
    recentNgos: dictationGameJourneyRecentNgos(
      profile.journey.ngos,
      undefined,
      volumes,
    ),
    pagesOpened: pages.opened,
    totalPages: pages.total,
    ngosOpened: ngos.opened,
    totalNgos: ngos.total,
    prestigeEligible: canPrestigeDictationGameProfile(profile),
  };
}

/**
 * The Thỉnh Kinh card: what the new run keeps, which quyển it plays and which
 * chapter pages of the quyển just ended are still missing. Page and ngộ totals
 * span every quyển. The action itself stays in `prestigeDictationGameProfile`.
 */
export function dictationGamePrestigeView(
  profile: DictationGameProfile,
  volumes: readonly DictationGameVolume[] = DICTATION_GAME_VOLUMES,
): DictationGamePrestigeView {
  const volume = dictationGameVolumeForProfile(profile, volumes);
  const finalStatus = dictationGameFinalStatus(
    profile.journey.scriptures,
    volume,
  );
  const nextVolume = dictationGameVolumeForRuns(
    profile.journey.runs + 1,
    volumes,
  );
  const pages = dictationGameLibraryAllPageProgress(
    profile.journey.scriptures,
    volumes,
  );
  const ngos = dictationGameLibraryAllNgoProgress(
    profile.journey.ngos,
    volumes,
  );
  return {
    eligible: canPrestigeDictationGameProfile(profile),
    runs: profile.journey.runs,
    volumeNumber: volume.number,
    completedRun: profile.journey.runs + 1,
    nextRun: profile.journey.runs + 2,
    nextVolumeNumber: nextVolume.number,
    nextVolumeName: nextVolume.name,
    opensNewVolume: nextVolume.number > volume.number,
    level: profile.level,
    xp: profile.xp,
    xpToNextLevel: dictationGameXpForNextLevel(profile.level),
    maxLevel: profile.level >= DICTATION_GAME_MAX_LEVEL,
    streak: profile.streak,
    bestStreak: profile.bestStreak,
    totalSentences: profile.totalSentences,
    totalPerfect: profile.totalPerfect,
    pagesOpened: pages.opened,
    totalPages: pages.total,
    ngosOpened: ngos.opened,
    totalNgos: ngos.total,
    finalStatus,
  };
}
