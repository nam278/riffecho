/**
 * Vietnamese copy for the Tây Du Ký game layer (v1.32, issues #118/#120).
 *
 * Pure helpers so Vitest can pin the settings row, the HUD reward line and the
 * scripture dialog copy without rendering React. The content data itself lives
 * in `lib/dictation-game/content.ts`.
 */

import {
  DICTATION_GAME_CHAPTER_COUNT,
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  DICTATION_GAME_TRIBULATIONS_PER_CHAPTER,
  DICTATION_GAME_VOLUMES,
  dictationGameNgoById,
  dictationGameFinalStatus,
  dictationGameVolumeByNumber,
  type DictationGameFinalStatus,
  type DictationGameFoe,
  type DictationGameReward,
  type DictationGameScripturePage,
  type DictationGameVolume,
} from '@/lib/dictation-game';

import type { DictationGamePrestigeView } from './journey';

export const DICTATION_GAME_SETTINGS_LABEL = 'Game Nghe chép';
export const DICTATION_GAME_SETTINGS_HINT =
  'Mỗi câu chép là một kiếp nạn trên hành trình Tây Du Ký: XP, cấp, chuỗi, boss mỗi 9 kiếp nạn. Tắt để ẩn HUD; hồ sơ vẫn giữ trên máy.';

/** Tàng Kinh Các reading page (v1.32, issue #123). */
export const DICTATION_GAME_LIBRARY_TITLE = 'Tàng Kinh Các';
export const DICTATION_GAME_LIBRARY_DESCRIPTION =
  'Trang chân kinh và dòng ngộ đã mở, chia theo từng quyển. Chỉ đọc trên máy, mở được cả khi game tắt.';
export const DICTATION_GAME_LIBRARY_PAGES_TAB = 'Trang kinh';
export const DICTATION_GAME_LIBRARY_NGOS_TAB = 'Ngộ';
export const DICTATION_GAME_LIBRARY_EMPTY =
  'Chưa có trang kinh nào. Hạ boss đầu tiên để mở.';
/** An unlocked quyển that is not the one in progress and holds no page yet. */
export const DICTATION_GAME_LIBRARY_EMPTY_VOLUME =
  'Quyển này chưa mở trang kinh nào.';
export const DICTATION_GAME_LIBRARY_BACK_TO_PRACTICE = 'Quay lại luyện';
export const DICTATION_GAME_LIBRARY_UNREAD_NGO = 'Chưa ngộ';
export const DICTATION_GAME_LIBRARY_PREVIOUS = 'Trang trước';
export const DICTATION_GAME_LIBRARY_NEXT = 'Trang sau';
export const DICTATION_GAME_LIBRARY_CLOSE_LABEL = 'Đóng';
export const DICTATION_GAME_LIBRARY_LOADING = 'Đang mở Tàng Kinh Các…';
export const DICTATION_GAME_LIBRARY_UNAVAILABLE =
  'Chưa đọc được hồ sơ game trên máy. Thử lại.';
export const DICTATION_GAME_LIBRARY_RETRY = 'Thử lại';
export const DICTATION_GAME_LIBRARY_SETTINGS_HINT =
  'Đọc trang kinh và dòng ngộ đã mở của từng quyển, kể cả khi game tắt.';
export const DICTATION_GAME_LIBRARY_CURRENT_CHAPTER = 'Đang ở chặng này';
/** Accessible name of the quyển selector in both Tàng Kinh Các tabs. */
export const DICTATION_GAME_LIBRARY_VOLUME_SELECTOR_LABEL = 'Chọn quyển';

/** Local PNG share card (v1.32, issue #125). */
export const DICTATION_GAME_SHARE_ACTION = 'Chia sẻ';
export const DICTATION_GAME_SHARE_BRAND = 'RiffEcho · Nghe chép';
export const DICTATION_GAME_SHARE_SUCCESS = 'Đã tạo ảnh chia sẻ.';
export const DICTATION_GAME_SHARE_ERROR =
  'Không xuất được ảnh chia sẻ — thử lại.';

/** Accessible name of the per-line share button: includes the number. */
export function dictationGameNgoShareLabel(tribulation: number): string {
  return `Chia sẻ dòng ngộ #${tribulation}`;
}

/** Battle stamps; the only text inside the aria-hidden stage (#121). */
export const DICTATION_GAME_STAMP = {
  playerAttack: 'VẢ!',
  foeAttack: 'BỊ VẢ!',
  draw: 'HÒA!',
  bossDefeat: 'HẠ GỤC!',
} as const;

export type DictationGameStamp =
  (typeof DICTATION_GAME_STAMP)[keyof typeof DICTATION_GAME_STAMP];

/** Short quyển name: "Quyển 2". The full data name lives on the volume. */
export function dictationGameVolumeLabel(volumeNumber: number): string {
  return `Quyển ${volumeNumber}`;
}

/**
 * Small label above the chapter name on the HUD and the chapter banner:
 * "Quyển 2 · Chặng 1". The name sits on its own line so a long name never
 * crowds the quyển out of a 320px panel.
 */
export function dictationGameChapterHeading(
  volumeNumber: number,
  chapterNumber: number,
): string {
  return `${dictationGameVolumeLabel(volumeNumber)} · Chặng ${chapterNumber}`;
}

/**
 * The full line for assistive tech and tooltips:
 * "Quyển 2 · Chặng 1 · Bình Đỉnh Sơn".
 */
export function dictationGameChapterLine(
  volumeNumber: number,
  chapterNumber: number,
  chapterName: string,
): string {
  return `${dictationGameChapterHeading(volumeNumber, chapterNumber)} · ${chapterName}`;
}

/** Small label above a boss intro: "Boss · Quyển 2 · Chặng 1". */
export function dictationGameBossBannerLabel(
  volumeNumber: number,
  chapterNumber: number,
): string {
  return `Boss · ${dictationGameChapterHeading(volumeNumber, chapterNumber)}`;
}

/** Save-state note under a scripture page (#122); the write is best-effort. */
export type DictationGameSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export function dictationGameScriptureSaveNote(
  status: DictationGameSaveStatus,
): string {
  switch (status) {
    case 'saved':
      return 'Đã lưu vào Tàng Kinh Các';
    case 'saving':
      return 'Đang lưu vào Tàng Kinh Các…';
    case 'error':
      return 'Chưa lưu xuống máy — sẽ thử lại ở câu sau';
    default:
      return 'Sẽ lưu vào Tàng Kinh Các';
  }
}

export const DICTATION_GAME_SCRIPTURE_CLOSE_LABEL = 'Đóng';
/** Label above the one-line moral that closes every scripture story. */
export const DICTATION_GAME_SCRIPTURE_MORAL_LABEL = 'Tâm pháp';

/**
 * Stamp of the reward dialog and the reader, where both quyển can be on
 * screen: "Quyển 2 · Chặng 1 · Bình Đỉnh Sơn" or "Quyển 2 · Tổng kết · 81 kiếp
 * nạn". The share card keeps its own Quyển 1 stamp (`share.ts`).
 */
export function dictationGameScriptureStamp(
  page: DictationGameScripturePage,
): string {
  const volume = dictationGameVolumeLabel(page.volume);
  return page.kind === 'final'
    ? `${volume} · Tổng kết · ${DICTATION_GAME_JOURNEY_TRIBULATIONS} kiếp nạn`
    : dictationGameChapterLine(page.volume, page.chapter, page.chapterName);
}

/**
 * Reader progress inside the page's own quyển: "Trang 1/9" for chapters (nine
 * per quyển), "Trang cuối" for the summary.
 */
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

/**
 * Completeness of a resolved final page against the stored pages, measured in
 * the page's own quyển. Chapter pages have no status, so they return null.
 */
export function dictationGameFinalStatusForPage(
  page: DictationGameFinalPage,
  scriptures: readonly string[],
): DictationGameFinalStatus;
export function dictationGameFinalStatusForPage(
  page: DictationGameScripturePage,
  scriptures: readonly string[],
): DictationGameFinalStatus | null;
export function dictationGameFinalStatusForPage(
  page: DictationGameScripturePage,
  scriptures: readonly string[],
): DictationGameFinalStatus | null {
  return page.kind === 'final'
    ? dictationGameFinalStatus(
        scriptures,
        dictationGameVolumeByNumber(page.volume),
      )
    : null;
}

/**
 * Chapter-page counter above the final page's status line, naming the quyển
 * it counts: "Tàng Kinh Các · Quyển 2 · 3/9 trang chặng".
 */
export function dictationGameFinalProgressLabel(
  status: DictationGameFinalStatus,
): string {
  return `Tàng Kinh Các · ${dictationGameVolumeLabel(status.volume)} · ${status.openedChapters}/${DICTATION_GAME_CHAPTER_COUNT} trang chặng`;
}

/**
 * Final page state at 81: fully collected, or the exact chapters still
 * missing. Uses chapter names so the learner knows which boss to beat; the
 * names come from the status's own volume (`status.volume`), looked up in
 * `volumes` (the shipped list; tests inject a longer one).
 */
export function dictationGameFinalStatusLine(
  status: DictationGameFinalStatus,
  volumes: readonly DictationGameVolume[] = DICTATION_GAME_VOLUMES,
): string {
  return finalStatusLine(status, volumes, 'Còn thiếu');
}

/**
 * Thỉnh Kinh card version: its totals span every quyển but the missing pages
 * belong to the quyển just ended, so the line names it: "Quyển 2 còn thiếu …".
 */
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

/** Short foe kind for the HUD line. */
export function dictationGameFoeKindLabel(
  kind: DictationGameFoe['kind'],
): string {
  return kind === 'boss' ? 'Boss' : 'Tiểu yêu';
}

/**
 * One counted check, written as one reward line: XP delta, perfect marker,
 * the blow (damage/HP), the outcome and a level-up marker when one happened.
 */
export function dictationGameRewardLine(reward: DictationGameReward): string {
  const parts = [`${reward.xpDelta > 0 ? '+' : ''}${reward.xpDelta} XP`];
  if (reward.perfect) {
    parts.push('Hoàn hảo');
  }
  if (reward.battle !== null) {
    const { battle } = reward;
    parts.push(`đòn ${battle.damage}/${battle.hp}`);
    if (reward.bossDefeated) {
      parts.push(`Hạ gục ${battle.foe.name}!`);
    } else if (battle.foe.kind === 'boss' && reward.xpDelta === 0) {
      parts.push(`${battle.foe.name} cầm hoà`);
    } else if (battle.foe.kind === 'boss') {
      parts.push(`${battle.foe.name} phản đòn`);
    } else if (battle.defeated) {
      parts.push(`${battle.foe.name} gục`);
    } else {
      parts.push(`${battle.foe.name} còn sống`);
    }
  }
  if (reward.levelsGained > 0) {
    parts.push('lên cấp!');
  }
  return parts.join(' · ');
}

/**
 * New ngộ line for the check, shown immediately under the HUD reward line.
 * Re-checks and already-open lines return null, so the HUD never replays an
 * old ngộ; the full collection stays in Tàng Kinh Các.
 */
export function dictationGameNgoLine(
  reward: DictationGameReward | null,
): string | null {
  if (reward === null || reward.ngoId === null) {
    return null;
  }
  const ngo = dictationGameNgoById(reward.ngoId);
  if (ngo === null) {
    return null;
  }
  return `Ngộ: ${ngo.text}`;
}

/** Journey drawer (v1.32, issue #124). */
export const DICTATION_GAME_JOURNEY_OPEN = 'Hành trình';
export const DICTATION_GAME_JOURNEY_TITLE = 'Hành trình';
export const DICTATION_GAME_JOURNEY_CHAPTER_CLEARED_LABEL =
  'Đã qua kiếp nạn · Đã hạ boss';
export const DICTATION_GAME_JOURNEY_CHAPTER_SURVIVED_LABEL =
  'Đã qua kiếp nạn · Boss còn sống';
export const DICTATION_GAME_JOURNEY_CHAPTER_UPCOMING_LABEL = 'Chưa tới';
export const DICTATION_GAME_JOURNEY_NGOS_LABEL = 'Ngộ gần đây';
export const DICTATION_GAME_COMPANION_FROM_START_LABEL = 'Đi cùng từ đầu';

/** "Đang ở chặng 2 · 12/81 kiếp nạn" for the player card. */
export function dictationGameJourneyPlayerLine(
  chapter: number,
  tribulation: number,
): string {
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

/** "Đang ở chặng này · 5/9 kiếp nạn". */
export function dictationGameJourneyCurrentLabel(
  completedTribulations: number,
): string {
  const completed = Math.min(
    DICTATION_GAME_TRIBULATIONS_PER_CHAPTER,
    Math.max(0, Math.trunc(completedTribulations)),
  );
  return `Đang ở chặng này · ${completed}/${DICTATION_GAME_TRIBULATIONS_PER_CHAPTER} kiếp nạn`;
}

/** Journey stat label: "Ngộ Q2", the ngộ held in the quyển being played. */
export function dictationGameJourneyNgoStatLabel(volumeNumber: number): string {
  return `Ngộ Q${volumeNumber}`;
}

/**
 * "Ngộ #12" for one line in the journey log; with a volume the log can mix
 * quyển, so it reads "Quyển 2 · Ngộ #12".
 */
export function dictationGameJourneyNgoLabel(
  tribulation: number,
  volumeNumber?: number,
): string {
  const label = `Ngộ #${tribulation}`;
  return volumeNumber === undefined
    ? label
    : `${dictationGameVolumeLabel(volumeNumber)} · ${label}`;
}

/** "Ván 3 · Quyển 2" for the run in progress. */
export function dictationGameRunLabel(
  run: number,
  volumeNumber: number,
): string {
  return `Ván ${run} · ${dictationGameVolumeLabel(volumeNumber)}`;
}

/** Accessible name of the chapter map: "Bản đồ 9 chặng · Quyển 2". */
export function dictationGameJourneyMapLabel(volumeNumber: number): string {
  return `${DICTATION_GAME_JOURNEY_MAP_LABEL} · ${dictationGameVolumeLabel(volumeNumber)}`;
}

/** "Đi cùng từ đầu" for chapter 0, otherwise "Gia nhập sau chặng N". */
export function dictationGameCompanionJoinLabel(
  joinsAfterChapter: number,
): string {
  return joinsAfterChapter <= 0
    ? DICTATION_GAME_COMPANION_FROM_START_LABEL
    : `Gia nhập sau chặng ${joinsAfterChapter}`;
}

export const DICTATION_GAME_JOURNEY_DESCRIPTION =
  'Bản đồ 9 chặng, boss và đồng hành của quyển đang chơi. Trạng thái đọc từ hồ sơ game trên máy.';
export const DICTATION_GAME_JOURNEY_PLAYER_LABEL = 'Đại đồ đệ';
export const DICTATION_GAME_JOURNEY_PLAYER_COMPLETE = `Đã tới Linh Sơn · ${DICTATION_GAME_JOURNEY_TRIBULATIONS}/${DICTATION_GAME_JOURNEY_TRIBULATIONS} kiếp nạn`;
export const DICTATION_GAME_JOURNEY_MAP_LABEL = 'Bản đồ 9 chặng';
export const DICTATION_GAME_JOURNEY_STATS_LABEL = 'Hồ sơ giữ qua các ván';
export const DICTATION_GAME_JOURNEY_COMPANIONS_LABEL = 'Đồng hành';
export const DICTATION_GAME_JOURNEY_COMPANIONS_HINT =
  'Companion gia nhập sau mốc chặng, chỉ là nhịp truyện và không đổi cách chấm.';
export const DICTATION_GAME_JOURNEY_COMPANIONS_CARRIED_HINT =
  'Các đồng hành đã đi cùng từ quyển trước, nên có mặt ngay từ đầu quyển này. Chỉ là nhịp truyện, không đổi cách chấm.';

/**
 * A quyển that recruits companions along the way says so; one whose whole
 * roster is there from the start (every `joinsAfterChapter` is 0) says they
 * carried over from the previous quyển.
 */
export function dictationGameCompanionsHint(
  volume: DictationGameVolume,
): string {
  return volume.companions.every(
    (companion) => companion.joinsAfterChapter === 0,
  )
    ? DICTATION_GAME_JOURNEY_COMPANIONS_CARRIED_HINT
    : DICTATION_GAME_JOURNEY_COMPANIONS_HINT;
}
export const DICTATION_GAME_JOURNEY_COMPANION_JOINED = 'Đã gia nhập';
export const DICTATION_GAME_JOURNEY_PAGE_HELD = 'Đã có trang kinh';
export const DICTATION_GAME_JOURNEY_LIBRARY_OPEN = 'Mở Tàng Kinh Các';
export const DICTATION_GAME_JOURNEY_CLOSE_LABEL = 'Đóng';

/** Thỉnh Kinh summary and action at 81 (v1.32, issue #124). */
export const DICTATION_GAME_PRESTIGE_TITLE = 'Thỉnh Kinh';
export const DICTATION_GAME_PRESTIGE_HEADING = 'Chặng 81 đã trọn';
export const DICTATION_GAME_PRESTIGE_DESCRIPTION =
  'Bắt đầu ván mới: giữ cấp, XP, chuỗi, trang kinh và dòng ngộ; hành trình và kiếp nạn đếm lại từ đầu.';
export const DICTATION_GAME_PRESTIGE_ACTION = 'Bắt đầu hành trình mới';

/** Eyebrow of the Thỉnh Kinh card: "Thỉnh Kinh · Quyển 1". */
export function dictationGamePrestigeEyebrow(
  view: DictationGamePrestigeView,
): string {
  return `${DICTATION_GAME_PRESTIGE_TITLE} · ${dictationGameVolumeLabel(view.volumeNumber)}`;
}

/**
 * What the next run plays. A new quyển is announced by name; on the last
 * quyển the run replays it (still opening whatever the player does not hold)
 * and says the next quyển is being written.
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
 * "Ván 3 xong · Cấp 12 · 3/18 trang · 4/162 ngộ". Pages and ngộ count every
 * quyển, so a second Thỉnh Kinh does not look like a reset collection.
 */
export function dictationGamePrestigeSummaryLine(
  view: DictationGamePrestigeView,
): string {
  return `Ván ${view.completedRun} xong · Cấp ${view.level} · ${view.pagesOpened}/${view.totalPages} trang · ${view.ngosOpened}/${view.totalNgos} ngộ`;
}

/** Toast after the new run starts: "… · ván 2 · Quyển 2". */
export function dictationGamePrestigeStartedLine(
  view: Pick<DictationGamePrestigeView, 'nextRun' | 'nextVolumeNumber'>,
): string {
  return `Bắt đầu hành trình mới · ván ${view.nextRun} · ${dictationGameVolumeLabel(view.nextVolumeNumber)}`;
}

/** Xoá hành trình confirmation (v1.32, issue #124). */
export const DICTATION_GAME_RESET_ACTION = 'Xoá hành trình';
export const DICTATION_GAME_RESET_TITLE = 'Xoá hành trình?';
export const DICTATION_GAME_RESET_DESCRIPTION =
  'Toàn bộ hồ sơ game, hành trình, trang kinh và dòng ngộ trên máy sẽ bị xoá. Phiên Nghe chép, bản nháp và tiến trình video không bị đụng.';
export const DICTATION_GAME_RESET_CANCEL = 'Giữ lại';
export const DICTATION_GAME_RESET_CONFIRM = 'Xoá hành trình';
export const DICTATION_GAME_RESET_TOAST = 'Đã xoá hành trình';
