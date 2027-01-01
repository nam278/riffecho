/** Vietnamese copy for the lookup card's errors, gloss source and hints. */

import {
  MAX_LOOKUP_LENGTH,
  type LookupErrorCode,
  type LookupGlossHint,
  type LookupGlossSource,
  type LookupTtsFailureReason,
} from '@/lib/lookup';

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
      return 'AI chưa sẵn sàng: kiểm tra API key, Base URL và Model ID trong Cài đặt → AI, hoặc tải gói on-device trong Cài đặt → Hiển thị.';
    case 'ai-failed':
      return 'AI không dịch được. Kiểm tra Cài đặt → AI, hoặc dùng on-device.';
    case 'on-device-unavailable':
      return 'Máy chưa có gói dịch Anh → Việt. Tải trong Cài đặt → Hiển thị, hoặc bật AI.';
    case 'on-device-failed':
      return 'Không dịch được trên máy. Thử lại, hoặc bật AI trong Cài đặt → Hiển thị.';
    default:
      return 'Không có nghĩa tiếng Việt cho lựa chọn này.';
  }
}

/** Shown beside a translation that came from the fallback after AI failed. */
export function lookupGlossFallbackCopy(
  hint: LookupGlossHint | null,
): string | null {
  if (hint === 'ai-missing-key') {
    return 'AI chưa sẵn sàng — đang dùng bản dịch on-device.';
  }
  if (hint === 'ai-failed') {
    return 'AI không dịch được — đang dùng bản dịch on-device.';
  }
  return null;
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
    case 'not-configured':
      return 'Chưa có key Google — đang dùng giọng trên máy.';
    case 'failed':
      return 'Google TTS không phản hồi — đang dùng giọng trên máy.';
    case 'local-failed':
      return 'Kitten TTS không phản hồi — đang dùng giọng trên máy.';
    default: {
      const exhaustive: never = reason;
      return exhaustive;
    }
  }
}
