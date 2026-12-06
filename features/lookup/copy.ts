/** Vietnamese copy for the lookup card's errors, gloss source and hints. */

import {
  MAX_LOOKUP_LENGTH,
  type LookupErrorCode,
  type LookupGlossHint,
  type LookupGlossSource,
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
    default:
      return 'Không tra được. Thử lại.';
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
      return 'AI chưa sẵn sàng: kiểm tra API key, Base URL và Model ID trong Cài đặt → AI, hoặc tải gói on-device trong Cài đặt → Dịch.';
    case 'ai-failed':
      return 'AI không dịch được. Kiểm tra Cài đặt → AI, hoặc dùng on-device.';
    case 'on-device-unavailable':
      return 'Máy chưa có gói dịch Anh → Việt. Tải trong Cài đặt → Dịch, hoặc bật AI.';
    case 'on-device-failed':
      return 'Không dịch được trên máy. Thử lại, hoặc bật AI trong Cài đặt → Dịch.';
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
