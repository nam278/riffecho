

/**
 * Vietnamese copy for the Tây Du Ký game layer (v1.32, issues #118/#120).
 *
 * Pure helpers so Vitest can pin the settings row, the HUD chapter line and the
 * scripture page copy without rendering React. The content data itself lives
 * in `lib/dictation-game/content.ts`.
 */

import {
  DICTATION_GAME_CHAPTER_COUNT,
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  DICTATION_GAME_TRIBULATIONS_PER_CHAPTER,
  DICTATION_GAME_VOLUMES,
  dictationGameFinalStatus,
  dictationGameVolumeByNumber,
  type DictationGameFinalStatus,
  type DictationGameSaveStatus,
  type DictationGameScripturePage,
  type DictationGameVolume,
} from '@/lib/dictation-game';

import {
  dictationGameChapterHeading,
  dictationGameVolumeLabel,
} from '@/lib/dictation-game/library';
import type { DictationGamePrestigeView } from './journey';

// The library words live with the shared view model.
export {
  DICTATION_GAME_LIBRARY_BACK_TO_PRACTICE,
  DICTATION_GAME_LIBRARY_CLOSE_LABEL,
  DICTATION_GAME_LIBRARY_CURRENT_CHAPTER,
  DICTATION_GAME_LIBRARY_DESCRIPTION,
  DICTATION_GAME_LIBRARY_EMPTY,
  DICTATION_GAME_LIBRARY_EMPTY_VOLUME,
  DICTATION_GAME_LIBRARY_LOADING,
  DICTATION_GAME_LIBRARY_NEXT,
  DICTATION_GAME_LIBRARY_NGOS_TAB,
  DICTATION_GAME_LIBRARY_PAGES_TAB,
  DICTATION_GAME_LIBRARY_PREVIOUS,
  DICTATION_GAME_LIBRARY_RETRY,
  DICTATION_GAME_LIBRARY_SETTINGS_HINT,
  DICTATION_GAME_LIBRARY_TITLE,
  DICTATION_GAME_LIBRARY_UNAVAILABLE,
  DICTATION_GAME_LIBRARY_VOLUME_SELECTOR_LABEL,
  DICTATION_GAME_SCRIPTURE_MORAL_LABEL,
  dictationGameChapterHeading,
  dictationGameChapterLine,
  dictationGameFinalProgressLabel,
  dictationGameFinalStatusForPage,
  dictationGameFinalStatusLine,
  dictationGamePrestigeMissingLine,
  dictationGameScriptureProgress,
  dictationGameScriptureStamp,
  dictationGameVolumeLabel,
} from '@/lib/dictation-game/library';

export const DICTATION_GAME_SETTINGS_LABEL = 'Game Nghe chép';

export const DICTATION_GAME_SETTINGS_HINT =
  'Chép câu để đi hành trình Tây Du Ký; cuối mỗi chặng là một boss nhiều máu. Tắt sẽ ẩn bảng trận đấu, hồ sơ vẫn giữ.';

/** Local PNG share card (v1.32, issue #125). */
export const DICTATION_GAME_SHARE_ACTION = 'Chia sẻ';

export const DICTATION_GAME_SHARE_SUCCESS = 'Đã tạo ảnh chia sẻ.';

export const DICTATION_GAME_SHARE_ERROR =
  'Không xuất được ảnh chia sẻ — thử lại.';

/** Accessible name of the per-line share button: includes the number. */
export function dictationGameNgoShareLabel(tribulation: number): string {
  return `Chia sẻ dòng ngộ #${tribulation}`;
}

/** Small label above a boss intro: "Boss · Quyển 2 · Chặng 1". */
export function dictationGameBossBannerLabel(
  volumeNumber: number,
  chapterNumber: number,
): string {
  return `Boss · ${dictationGameChapterHeading(volumeNumber, chapterNumber)}`;
}

/** Save-state note under a scripture page (#122); the write is best-effort. */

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

/** Journey drawer (v1.32, issue #124). */
export const DICTATION_GAME_JOURNEY_OPEN = 'Hành trình';

export const DICTATION_GAME_JOURNEY_TITLE = 'Hành trình';

export const DICTATION_GAME_JOURNEY_CHAPTER_CLEARED_LABEL =
  'Đã qua kiếp nạn · Đã hạ boss';

export const DICTATION_GAME_JOURNEY_CHAPTER_SURVIVED_LABEL =
  'Đã qua kiếp nạn · Chưa mở trang';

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

/** Heading of the card counts: the cards of the quyển being played. */
export function dictationGameJourneyNgoStatLabel(volumeNumber: number): string {
  return `Thẻ Quyển ${volumeNumber}`;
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
  'Bạn đồng hành gia nhập khi bạn qua chặng. Không đổi cách chấm.';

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
 * "Ván 3 xong · Cấp 12 · 3/27 trang · 4/243 ngộ". Pages and ngộ count every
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
