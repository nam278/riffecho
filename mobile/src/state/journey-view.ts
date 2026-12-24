/**
 * Journey view model for mobile (P3 #178, spec §6.6) — ported from the
 * extension's `features/dictation-game/journey.ts` + the journey labels in
 * its `copy.ts` (boundaries keep mobile imports to `@riff/lib/*` and
 * `@riff/components/*`, so the pure view-model lives here; semantics copied
 * field for field).
 *
 * Chapter state comes from the stored profile: `passed` means the chapter's
 * ninth tribulation is completed; a passed chapter with its page stored is
 * `cleared`, without it the boss survived; `current` holds the next
 * tribulation. Chapters/bosses/companions come from the quyển in play.
 */
import {
  DICTATION_GAME_CHAPTER_COUNT,
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  DICTATION_GAME_MAX_LEVEL,
  DICTATION_GAME_PLAYER,
  DICTATION_GAME_TRIBULATIONS_PER_CHAPTER,
  DICTATION_GAME_VOLUMES,
  canPrestigeDictationGameProfile,
  chapterNumberForTribulation,
  companionsUnlockedAt,
  dictationGameFinalStatus,
  dictationGameNgoEntryById,
  dictationGamePlayerFormForTribulation,
  dictationGameVolumeForProfile,
  dictationGameVolumeForRuns,
  dictationGameXpForNextLevel,
  type DictationGameChapterScriptureId,
  type DictationGameFinalStatus,
  type DictationGamePlayerFormKey,
  type DictationGameProfile,
  type DictationGameVolume,
} from '@riff/lib/dictation-game';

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

/** The protagonist card at the top of the journey. */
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
  /** Latest opened ngộ lines, newest first (journey log, not the full list). */
  recentNgos: DictationGameJourneyNgoView[];
  /** Counters of the quyển being played. */
  pagesOpened: number;
  totalPages: number;
  ngosOpened: number;
  totalNgos: number;
};

// --- Labels (extension copy.ts, verbatim) ---

export const DICTATION_GAME_JOURNEY_TITLE = 'Hành trình';
export const DICTATION_GAME_JOURNEY_PLAYER_LABEL = 'Đại đồ đệ';
export const DICTATION_GAME_JOURNEY_STATS_LABEL = 'Hồ sơ giữ qua các ván';
export const DICTATION_GAME_JOURNEY_NGOS_LABEL = 'Ngộ gần đây';
export const DICTATION_GAME_JOURNEY_COMPANIONS_LABEL = 'Đồng hành';
export const DICTATION_GAME_JOURNEY_COMPANION_JOINED = 'Đã gia nhập';
export const DICTATION_GAME_COMPANION_FROM_START_LABEL = 'Đi cùng từ đầu';
export const DICTATION_GAME_JOURNEY_PAGE_HELD = 'Đã có trang kinh';

const CHAPTER_CLEARED_LABEL = 'Đã qua kiếp nạn · Đã hạ boss';
const CHAPTER_SURVIVED_LABEL = 'Đã qua kiếp nạn · Chưa mở trang';
const CHAPTER_UPCOMING_LABEL = 'Chưa tới';
const JOURNEY_PLAYER_COMPLETE = `Đã tới Linh Sơn · ${DICTATION_GAME_JOURNEY_TRIBULATIONS}/${DICTATION_GAME_JOURNEY_TRIBULATIONS} kiếp nạn`;
const COMPANIONS_HINT =
  'Companion gia nhập sau mốc chặng, chỉ là nhịp truyện và không đổi cách chấm.';
const COMPANIONS_CARRIED_HINT =
  'Các đồng hành đã đi cùng từ quyển trước, nên có mặt ngay từ đầu quyển này. Chỉ là nhịp truyện, không đổi cách chấm.';

export function dictationGameVolumeLabel(volumeNumber: number): string {
  return `Quyển ${volumeNumber}`;
}

/** Heading of the card counts: the cards of the quyển being played. */
export function dictationGameJourneyNgoStatLabel(volumeNumber: number): string {
  return `Thẻ Quyển ${volumeNumber}`;
}

export function dictationGameJourneyNgoLabel(
  tribulation: number,
  volumeNumber?: number,
): string {
  const label = `Ngộ #${tribulation}`;
  return volumeNumber === undefined
    ? label
    : `${dictationGameVolumeLabel(volumeNumber)} · ${label}`;
}

export function dictationGameJourneyMapLabel(volumeNumber: number): string {
  return `Bản đồ 9 chặng · ${dictationGameVolumeLabel(volumeNumber)}`;
}

function journeyPlayerLine(chapter: number, tribulation: number): string {
  const safeChapter = Math.min(
    DICTATION_GAME_CHAPTER_COUNT,
    Math.max(1, Math.trunc(chapter)),
  );
  const safeTribulation = Math.min(
    DICTATION_GAME_JOURNEY_TRIBULATIONS,
    Math.max(0, Math.trunc(tribulation)),
  );
  return `Đang ở chặng ${safeChapter} · ${safeTribulation}/${DICTATION_GAME_JOURNEY_TRIBULATIONS} kiếp nạn`;
}

function journeyCurrentLabel(completedTribulations: number): string {
  const completed = Math.min(
    DICTATION_GAME_TRIBULATIONS_PER_CHAPTER,
    Math.max(0, Math.trunc(completedTribulations)),
  );
  return `Đang ở chặng này · ${completed}/${DICTATION_GAME_TRIBULATIONS_PER_CHAPTER} kiếp nạn`;
}

function companionJoinLabel(joinsAfterChapter: number): string {
  return joinsAfterChapter <= 0
    ? DICTATION_GAME_COMPANION_FROM_START_LABEL
    : `Gia nhập sau chặng ${joinsAfterChapter}`;
}

function companionsHint(volume: DictationGameVolume): string {
  return volume.companions.every(
    (companion) => companion.joinsAfterChapter === 0,
  )
    ? COMPANIONS_CARRIED_HINT
    : COMPANIONS_HINT;
}

// --- View model ---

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
    joinLabel: companionJoinLabel(companion.joinsAfterChapter),
  }));
}

/**
 * Latest opened ngộ lines for the journey log, from any shipped volume.
 * Stored order is unlock order, so walk backwards; unknown ids are skipped
 * so a corrupt profile can never surface locked text.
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
    const entry = dictationGameNgoEntryById(ngos[index] ?? '', volumes);
    if (entry === null) {
      continue;
    }
    const { ngo, volume } = entry;
    views.push({
      id: ngo.id,
      volumeNumber: volume.number,
      tribulation: ngo.tribulation,
      text: ngo.text,
    });
  }
  return views;
}

/** The Thỉnh Kinh card at 81 (extension `journey.ts`, field for field). */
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

/**
 * Opened chapter pages / ngộ lines across every shipped quyển. Unknown ids
 * are ignored, so a corrupt profile can never inflate the collection.
 */
function collectionTotals(
  profile: DictationGameProfile,
  volumes: readonly DictationGameVolume[],
): { pagesOpened: number; totalPages: number; ngosOpened: number; totalNgos: number } {
  const storedPages = new Set(profile.journey.scriptures);
  const storedNgos = new Set(profile.journey.ngos);
  let pagesOpened = 0;
  let totalPages = 0;
  let ngosOpened = 0;
  let totalNgos = 0;
  for (const volume of volumes) {
    for (const scripture of volume.scriptures) {
      totalPages += 1;
      if (storedPages.has(scripture.id)) pagesOpened += 1;
    }
    for (const ngo of volume.ngos) {
      totalNgos += 1;
      if (storedNgos.has(ngo.id)) ngosOpened += 1;
    }
  }
  return { pagesOpened, totalPages, ngosOpened, totalNgos };
}

/**
 * The Thỉnh Kinh card: what the new run keeps, which quyển it plays and which
 * chapter pages of the quyển just ended are still missing.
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
  const totals = collectionTotals(profile, volumes);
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
    pagesOpened: totals.pagesOpened,
    totalPages: totals.totalPages,
    ngosOpened: totals.ngosOpened,
    totalNgos: totals.totalNgos,
    finalStatus,
  };
}

// --- Thỉnh Kinh labels (extension copy.ts, verbatim) ---

export const DICTATION_GAME_PRESTIGE_TITLE = 'Thỉnh Kinh';
export const DICTATION_GAME_PRESTIGE_HEADING = 'Chặng 81 đã trọn';
export const DICTATION_GAME_PRESTIGE_DESCRIPTION =
  'Bắt đầu ván mới: giữ cấp, XP, chuỗi, trang kinh và dòng ngộ; hành trình và kiếp nạn đếm lại từ đầu.';
export const DICTATION_GAME_PRESTIGE_ACTION = 'Bắt đầu hành trình mới';
export const DICTATION_GAME_JOURNEY_LIBRARY_OPEN = 'Mở Tàng Kinh Các';

/** Eyebrow of the Thỉnh Kinh card: "Thỉnh Kinh · Quyển 1". */
export function dictationGamePrestigeEyebrow(
  view: DictationGamePrestigeView,
): string {
  return `${DICTATION_GAME_PRESTIGE_TITLE} · ${dictationGameVolumeLabel(view.volumeNumber)}`;
}

/**
 * What the next run plays. A new quyển is announced by name; on the last
 * quyển the run replays it (still opening whatever the player does not hold).
 */
export function dictationGamePrestigeNextLine(
  view: DictationGamePrestigeView,
): string {
  if (view.opensNewVolume) {
    return `Ván ${view.nextRun} mở ${view.nextVolumeName} — chặng, boss và dòng ngộ mới.`;
  }
  return `Ván ${view.nextRun} chơi lại ${dictationGameVolumeLabel(view.nextVolumeNumber)}; trang hay ngộ còn thiếu vẫn mở tiếp. Bần tăng đang chép quyển sau.`;
}

/**
 * "Ván 1 xong · Cấp 12 · 3/27 trang · 4/243 ngộ". Totals span every quyển.
 */
export function dictationGamePrestigeSummaryLine(
  view: DictationGamePrestigeView,
): string {
  return `Ván ${view.completedRun} xong · Cấp ${view.level} · ${view.pagesOpened}/${view.totalPages} trang · ${view.ngosOpened}/${view.totalNgos} ngộ`;
}

/** Confirmation line after Thỉnh Kinh: "… · ván 2 · Quyển 2". */
export function dictationGamePrestigeStartedLine(
  view: Pick<DictationGamePrestigeView, 'nextRun' | 'nextVolumeNumber'>,
): string {
  return `Bắt đầu hành trình mới · ván ${view.nextRun} · ${dictationGameVolumeLabel(view.nextVolumeNumber)}`;
}

/** The nine-chapter map plus the companion roster, from one stored profile. */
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
          ? CHAPTER_CLEARED_LABEL
          : status === 'survived'
            ? CHAPTER_SURVIVED_LABEL
            : status === 'current'
              ? journeyCurrentLabel(completedTribulations)
              : CHAPTER_UPCOMING_LABEL;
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

  const storedNgos = new Set(profile.journey.ngos);
  const pagesOpened = volume.scriptures.filter((scripture) =>
    storedPages.has(scripture.id),
  ).length;
  const ngosOpened = volume.ngos.filter((ngo) =>
    storedNgos.has(ngo.id),
  ).length;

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
    runLabel: `Ván ${profile.journey.runs + 1} · ${dictationGameVolumeLabel(volume.number)}`,
    tribulation,
    totalTribulations: DICTATION_GAME_JOURNEY_TRIBULATIONS,
    complete,
    progressLabel: `${tribulation}/${DICTATION_GAME_JOURNEY_TRIBULATIONS} kiếp nạn`,
    player: {
      name: DICTATION_GAME_PLAYER.name,
      form: playerForm.key,
      formLabel: playerForm.label,
      stateLabel: complete
        ? JOURNEY_PLAYER_COMPLETE
        : journeyPlayerLine(nextChapter ?? 1, tribulation),
    },
    chapters,
    companions,
    companionsHint: companionsHint(volume),
    recentNgos: dictationGameJourneyRecentNgos(
      profile.journey.ngos,
      undefined,
      volumes,
    ),
    pagesOpened,
    totalPages: volume.scriptures.length,
    ngosOpened,
    totalNgos: volume.ngos.length,
  };
}
