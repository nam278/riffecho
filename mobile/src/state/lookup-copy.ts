/**
 * Vietnamese copy for the mobile lookup sheet (#183), ported from the
 * extension's `features/lookup/copy.ts` with mobile truth adjustments:
 * there is no on-device translator on mobile, so the AI hints drop the
 * on-device clause and the fallback-after-AI-failure line never shows
 * (mobile lookup has no gloss fallback — dictionary + hint instead).
 */
import {
  MAX_LOOKUP_LENGTH,
  type LookupErrorCode,
  type LookupGlossHint,
  type LookupGlossSource,
  type LookupTtsFailureReason,
} from '@riff/lib/lookup';

/** Card error copy; the length cap comes from the shared lookup constant. */
export function lookupErrorCopy(code: LookupErrorCode): string {
  switch (code) {
    case 'empty':
      return 'Chọn một từ, cụm hoặc câu ngắn.';
    case 'too-long':
      return `Lựa chọn quá dài. Chọn một từ, cụm hoặc câu ngắn (tối đa ${MAX_LOOKUP_LENGTH} ký tự).`;
    case 'not-found':
      return 'Không tìm thấy từ này.';
    case 'network':
      return 'Không kết nối được từ điển.';
    case 'rate-limit':
      return 'Hết hạn mức tra từ. Thử lại sau.';
    case 'failed':
      return 'Không tra được. Thử lại.';
    default: {
      const exhaustive: never = code;
      return exhaustive;
    }
  }
}

/** Retrying the same text only helps when the failure was transient. */
export function lookupErrorRetryable(code: LookupErrorCode): boolean {
  switch (code) {
    case 'network':
    case 'rate-limit':
    case 'failed':
      return true;
    case 'empty':
    case 'too-long':
    case 'not-found':
      return false;
    default: {
      const exhaustive: never = code;
      return exhaustive;
    }
  }
}

export function lookupGlossSourceLabel(source: LookupGlossSource): string {
  switch (source) {
    case 'ai':
      return 'AI';
    case 'on-device':
      return 'On-device';
    default:
      return 'không có';
  }
}

/** Shown when the lookup finished with definitions but no Vietnamese gloss. */
export function lookupGlossHintCopy(
  hint: LookupGlossHint | null,
): string {
  switch (hint) {
    case 'ai-missing-key':
      return 'AI chưa sẵn sàng: kiểm tra API key, Base URL và Model ID trong Cài đặt → AI.';
    case 'ai-failed':
      return 'AI không dịch được nghĩa tiếng Việt. Kiểm tra Cài đặt → AI.';
    case 'on-device-unavailable':
    case 'on-device-failed':
      // Unreachable on mobile (no on-device gloss plan); kept total.
      return 'Không có nghĩa tiếng Việt cho lựa chọn này.';
    default:
      return 'Không có nghĩa tiếng Việt cho lựa chọn này.';
  }
}

/**
 * Short note under the speaker after it fell back to the on-device voice.
 * `disabled` is the normal state and stays quiet; every other reason is
 * actionable enough to mention once.
 */
export function lookupTtsFallbackHint(
  reason: LookupTtsFailureReason,
): string | null {
  switch (reason) {
    case 'disabled':
      return null;
    case 'unsupported':
      return 'Provider này không có Google TTS — đang dùng giọng trên máy.';
    case 'not-configured':
      return 'Chưa có key Google — đang dùng giọng trên máy.';
    case 'failed':
      return 'Google TTS không phản hồi — đang dùng giọng trên máy.';
    default: {
      const exhaustive: never = reason;
      return exhaustive;
    }
  }
}
