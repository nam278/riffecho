/**
 * Pure mobile translation view-model (mobile spec §6.7 mục 2, §8.6): the
 * effective EN–VI route, the source options (no `on-device` on mobile),
 * and the status copy shared by the Xem translation bar and the Dịch
 * sheet. YouTube/AI copy comes from the shared extension strings
 * (`youtubeTranslationHint`, `aiTranslationFailureCopy`); mobile-only
 * strings live here. No React, no storage — unit-tested directly.
 */
import {
  translationSourceLabel,
  youtubeProvenanceHint,
  youtubeTranslationHint,
  type TranslationSource,
  type YouTubeTranslationFailure,
} from '@riff/lib/translation';
import type { AiFailureKind } from '@riff/lib/ai';
import type { Settings } from '@riff/lib/storage';

import { aiAutoFallbackHint, aiTranslationFailureCopy } from '@/state/ai-translation';

export type MobileTranslationSettings = Pick<
  Settings,
  | 'translationEnabled'
  | 'translationSource'
  | 'preferVietnameseCaptions'
  | 'preferAiOverOnDevice'
>;

/**
 * Where a translation request goes (§8.6): `auto-ai` is `auto` with
 * Ưu tiên AI on AND a configured AI provider — native VI first, then
 * AI, then YouTube `tlang=vi` with a disclosed fallback hint. Without
 * a configured provider (or with Ưu tiên AI off) `auto` is YouTube
 * only and never calls AI.
 */
export type MobileTranslationRoute = 'off' | 'youtube' | 'ai' | 'auto-ai';

export type MobileTranslationResolution = {
  route: MobileTranslationRoute;
  /** The source the Settings segmented control displays. */
  effectiveSource: 'auto' | 'youtube' | 'ai';
  /** Stored `on-device` (unsupported on mobile): shown as auto + hint. */
  legacyOnDevice: boolean;
};

export function resolveMobileTranslation(
  settings: MobileTranslationSettings,
  aiConfigured: boolean,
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
  if (effectiveSource === 'ai') {
    return { route: 'ai', effectiveSource, legacyOnDevice };
  }
  if (effectiveSource === 'auto') {
    return {
      route:
        settings.preferAiOverOnDevice && aiConfigured ? 'auto-ai' : 'youtube',
      effectiveSource,
      legacyOnDevice,
    };
  }
  return { route: 'youtube', effectiveSource, legacyOnDevice };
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
  'YouTube không gửi text ra ngoài. Nguồn AI gửi câu đang chọn, câu trước và câu sau đó làm ngữ cảnh và tối đa 3 câu kế tiếp tới nhà cung cấp AI đã chọn. Tự động chỉ gửi text tới AI khi bật Ưu tiên AI trong Tự động.';

export const MOBILE_TRANSLATION_LEGACY_ON_DEVICE_HINT =
  'Nguồn “On-device” không hỗ trợ trên mobile — đang dùng Tự động.';

export const MOBILE_TRANSLATION_PREFER_VI_HINT =
  'Nếu video có track phụ đề tiếng Việt, dùng track đó trước; không có hoặc tải lỗi mới chuyển bước tiếp theo. Với Tự động, đây là bước đầu tiên trước AI.';

export const MOBILE_TRANSLATION_PREFER_AI_HINT =
  'Thứ tự khi bật: phụ đề VI có sẵn → AI → YouTube tự dịch. AI chỉ chạy khi đã cấu hình trong tab AI và có thể tốn token; lỗi AI sẽ fallback kèm hint, không fallback âm thầm.';

export const MOBILE_TRANSLATION_YOUTUBE_READY_HINT =
  'Sẵn sàng — không cần API key, lấy từ phụ đề của video.';

export const MOBILE_TRANSLATION_SETTINGS_CLEARED_LINE =
  'Đã xoá cache bản dịch.';

/* ------------------------------------------------------------------ */
/* Bar/sheet status copy                                               */
/* ------------------------------------------------------------------ */

export type ViPhase = 'off' | 'loading' | 'ready' | 'error';

/** Which engine produced the rows currently shown. */
export type ViRowSource = 'youtube' | 'ai' | 'youtube-fallback';

export type ViStatusCopy = {
  label: string;
  hint: string | null;
  canRetry: boolean;
};

/**
 * One copy builder for the Xem bar and the Dịch sheet. AI copy is the
 * extension's (`aiTranslationFailureCopy`, the auto-fallback line);
 * YouTube copy likewise. `source: null` means the AI configuration
 * probe has not settled yet, so no engine is claimed.
 */
export function viStatusCopy(input: {
  phase: ViPhase;
  source: ViRowSource | null;
  translated: boolean | null;
  failureReason?: YouTubeTranslationFailure | null;
  aiFailureKind?: AiFailureKind | null;
  providerLabel?: string;
  /** Ready rows, but the current sentence has no VI text. */
  cueMissing?: boolean;
}): ViStatusCopy {
  const label = input.providerLabel ?? 'AI';
  switch (input.phase) {
    case 'off':
      return { label: '', hint: null, canRetry: false };
    case 'loading':
      if (input.source === 'ai') {
        return {
          label: 'AI',
          hint: `Đang dịch bằng ${label}…`,
          canRetry: false,
        };
      }
      if (input.source === null) {
        return { label: '', hint: 'Đang kiểm tra nguồn dịch…', canRetry: false };
      }
      return {
        label: 'YouTube',
        hint: 'Đang lấy bản dịch từ YouTube…',
        canRetry: false,
      };
    case 'error':
      if (input.source === 'ai') {
        return {
          label: 'Lỗi dịch',
          hint: aiTranslationFailureCopy(
            input.aiFailureKind ?? 'failed',
            label,
          ),
          canRetry: true,
        };
      }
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
      if (input.source === 'ai') {
        return { label: 'AI', hint: null, canRetry: false };
      }
      if (input.source === 'youtube-fallback') {
        return {
          label: 'YouTube',
          hint: aiAutoFallbackHint(input.aiFailureKind ?? 'failed', label),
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
