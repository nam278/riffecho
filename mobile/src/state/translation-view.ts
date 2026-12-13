/**
 * Pure mobile translation view-model (mobile spec §6.7 mục 2, §8.6): the
 * effective EN–VI route while AI is not wired yet (#181), the source
 * options (no `on-device` on mobile), and the status copy shared by the
 * Xem translation bar and the Dịch sheet. Copy comes from `@riff/lib`
 * where the extension already owns it; mobile-only strings live here.
 * No React, no storage — unit-tested directly.
 */
import {
  translationSourceLabel,
  youtubeProvenanceHint,
  youtubeTranslationHint,
  type TranslationSource,
  type YouTubeTranslationFailure,
} from '@riff/lib/translation';
import type { Settings } from '@riff/lib/storage';

export type MobileTranslationSettings = Pick<
  Settings,
  | 'translationEnabled'
  | 'translationSource'
  | 'preferVietnameseCaptions'
  | 'preferAiOverOnDevice'
>;

/**
 * Where a translation request goes in this phase. `ai-unavailable` is the
 * #181 interim for an explicit AI source: the sheet/settings say so
 * plainly and nothing falls back to YouTube silently. #182 replaces it
 * with the real AI branch.
 */
export type MobileTranslationRoute = 'off' | 'youtube' | 'ai-unavailable';

export type MobileTranslationResolution = {
  route: MobileTranslationRoute;
  /** The source the Settings segmented control displays. */
  effectiveSource: 'auto' | 'youtube' | 'ai';
  /** Stored `on-device` (unsupported on mobile): shown as auto + hint. */
  legacyOnDevice: boolean;
};

export function resolveMobileTranslation(
  settings: MobileTranslationSettings,
): MobileTranslationResolution {
  const legacyOnDevice = settings.translationSource === 'on-device';
  const effectiveSource: MobileTranslationResolution['effectiveSource'] =
    settings.translationSource === 'ai'
      ? 'ai'
      : settings.translationSource === 'youtube'
        ? 'youtube'
        : 'auto';
  if (!settings.translationEnabled) {
    return { route: 'off', effectiveSource, legacyOnDevice };
  }
  return {
    route: effectiveSource === 'ai' ? 'ai-unavailable' : 'youtube',
    effectiveSource,
    legacyOnDevice,
  };
}

/** Settings source picker options (§6.7 mục 2): never `on-device`. */
export const TRANSLATION_SOURCE_OPTIONS_MOBILE: ReadonlyArray<{
  value: Exclude<TranslationSource, 'on-device'>;
  label: string;
}> = (['auto', 'youtube', 'ai'] as const).map((value) => ({
  value,
  label: translationSourceLabel(value),
}));

/* ------------------------------------------------------------------ */
/* Copy (extension strings kept verbatim where they stay truthful)     */
/* ------------------------------------------------------------------ */

export const MOBILE_TRANSLATION_ENABLED_HINT =
  'Bản dịch lấy từ phụ đề YouTube của video — không gửi câu đang học đi nơi khác. Dịch AI sẽ có ở giai đoạn tiếp theo.';

export const MOBILE_TRANSLATION_LEGACY_ON_DEVICE_HINT =
  'Nguồn “On-device” không hỗ trợ trên mobile — đang dùng Tự động.';

export const MOBILE_TRANSLATION_AI_UNAVAILABLE_HINT =
  'Dịch AI chưa sẵn sàng trên mobile ở giai đoạn này. Chọn YouTube hoặc Tự động trong Cài đặt → Dịch để xem bản dịch.';

export const MOBILE_TRANSLATION_PREFER_VI_HINT =
  'Nếu video có track phụ đề tiếng Việt, dùng track đó trước; không có hoặc tải lỗi mới chuyển bước tiếp theo. Với Tự động, đây là bước đầu tiên trước AI.';

export const MOBILE_TRANSLATION_PREFER_AI_HINT =
  'Thứ tự khi bật: phụ đề VI có sẵn → AI → YouTube tự dịch. Dịch AI sẽ nối ở giai đoạn tiếp theo; hiện tại bước AI được bỏ qua và không có gì được gửi tới AI.';

export const MOBILE_TRANSLATION_YOUTUBE_READY_HINT =
  'Sẵn sàng — không cần API key, lấy từ phụ đề của video.';

export const MOBILE_TRANSLATION_SETTINGS_CLEARED_LINE =
  'Đã xoá cache bản dịch.';

/* ------------------------------------------------------------------ */
/* Bar/sheet status copy                                               */
/* ------------------------------------------------------------------ */

export type ViPhase = 'off' | 'loading' | 'ready' | 'error' | 'ai-unavailable';

export type ViStatusCopy = {
  label: string;
  hint: string | null;
  canRetry: boolean;
};

/**
 * One copy builder for the Xem bar and the Dịch sheet. YouTube copy is
 * the extension's (`translationStatusCopy`/`youtubeTranslationHint`);
 * only the provenance line on `ready` is added here because mobile
 * shows it inline instead of in the panel card.
 */
export function viStatusCopy(input: {
  phase: ViPhase;
  translated: boolean | null;
  failureReason?: YouTubeTranslationFailure | null;
  /** Ready track, but the current sentence has no matching VI cue. */
  cueMissing?: boolean;
}): ViStatusCopy {
  switch (input.phase) {
    case 'off':
      return { label: '', hint: null, canRetry: false };
    case 'loading':
      return {
        label: 'YouTube',
        hint: 'Đang lấy bản dịch từ YouTube…',
        canRetry: false,
      };
    case 'ai-unavailable':
      return {
        label: 'AI',
        hint: MOBILE_TRANSLATION_AI_UNAVAILABLE_HINT,
        canRetry: false,
      };
    case 'error':
      return {
        label: 'Lỗi dịch',
        hint: youtubeTranslationHint(input.failureReason ?? 'fetch-failed'),
        canRetry: true,
      };
    case 'ready':
      if (input.cueMissing === true) {
        return {
          label: 'Chưa khớp',
          hint: youtubeTranslationHint('missing'),
          canRetry: false,
        };
      }
      return {
        label: 'YouTube',
        hint: youtubeProvenanceHint(input.translated ?? true),
        canRetry: false,
      };
  }
}
