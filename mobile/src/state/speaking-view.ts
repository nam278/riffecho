/**
 * Pure view-model for Settings → Luyện tập (mobile spec §6.7 mục 4, ticket #173):
 * engine status copy for the OS on-device recognizer, the Gemini key row,
 * and the microphone-permission row. Copy follows the extension's Luyện tập tab
 * (`speakingSettingsView`), adapted to the mobile status vocabulary
 * (available / on-device / cần tải model / không hỗ trợ) — there is no
 * downloadable-pack install button on mobile.
 */

export type OsSpeechStatusInput =
  | { available: true }
  | {
      available: false;
      reason: 'unsupported' | 'permission' | 'model-missing';
    }
  | null;

export const PREFER_AI_HINT =
  'Tắt: nhận dạng trên máy, âm thanh không rời máy (hệ thống hoặc TinyASR). Bật: gửi âm thanh tới Google Gemini khi ghi để chính xác hơn; cần key Google Gemini.';

export const SPEAKING_FOOTER_HINT =
  'Máy nghe không lưu âm thanh hay bản chép. Chế độ trên máy (hệ thống hoặc TinyASR) không gửi audio ra ngoài; bật Ưu tiên AI thì audio được gửi tới Google Gemini trong lúc ghi và cần key Google Gemini.';

export function osSpeechStatusView(input: OsSpeechStatusInput): {
  label: string;
  hint: string;
} {
  if (input === null) {
    return {
      label: 'Đang kiểm tra…',
      hint: 'Đang kiểm tra trạng thái nhận dạng trên máy.',
    };
  }
  if (input.available) {
    // The only producer always resolves on-device (speech-engine probes
    // modern then legacy on-device routes) — no non-on-device branch.
    return {
      label: 'Sẵn sàng trên máy',
      hint: 'Máy nghe chạy ngay trên máy; âm thanh không rời máy và không cần key.',
    };
  }
  switch (input.reason) {
    case 'model-missing':
      return {
        label: 'Cần tải model',
        hint: 'Thiết bị chưa có model tiếng Anh trên máy nên Máy nghe trên máy chưa dùng được.',
      };
    case 'permission':
      return {
        label: 'Chưa được phép',
        hint: 'Máy chưa cho phép nhận dạng giọng nói; cho phép quyền micro/giọng nói để dùng Máy nghe trên máy.',
      };
    case 'unsupported':
      return {
        label: 'Không hỗ trợ',
        hint: 'Thiết bị này chưa hỗ trợ nhận dạng trên máy; bật Ưu tiên AI nếu đã có key Google Gemini.',
      };
  }
}

/** `null` = key probe still running. */
export function geminiKeyStatusView(
  status: 'configured' | 'missing' | 'read-failed' | null,
): {
  label: string;
  hint: string;
} {
  if (status === null) {
    return { label: 'Đang đọc…', hint: 'Đang đọc key Google Gemini đã lưu.' };
  }
  switch (status) {
    case 'configured':
      return {
        label: 'Đã lưu key',
        hint: 'Đã có key Google Gemini cho Máy nghe.',
      };
    case 'read-failed':
      return {
        label: 'Không đọc được key',
        hint: 'Không đọc được key Google Gemini đã lưu; rời tab Luyện tập rồi quay lại để thử lại.',
      };
    default:
      return {
        label: 'Chưa có key',
        hint: 'Chưa có key Google Gemini; chọn Google Gemini ở tab AI rồi thêm key để bật Ưu tiên AI.',
      };
  }
}

export type MicPermissionViewInput =
  | 'granted'
  | 'denied'
  | 'prompt'
  | 'unknown';

export function micPermissionView(state: MicPermissionViewInput | null): {
  label: string;
  hint: string;
} {
  switch (state) {
    case 'granted':
      return {
        label: 'Đã cho phép',
        hint: 'Micro sẵn sàng cho Máy nghe.',
      };
    case 'denied':
      return {
        label: 'Bị từ chối',
        hint: 'Bật micro trong Cài đặt của hệ thống (iOS: Cài đặt → RiffEcho → Microphone) để ghi âm và dùng Máy nghe.',
      };
    case 'prompt':
      return {
        label: 'Chưa hỏi',
        hint: 'RiffEcho sẽ xin quyền khi bạn bấm Ghi âm lần đầu.',
      };
    case null:
    case 'unknown':
    default:
      return {
        label: 'Không rõ',
        hint: 'Chưa đọc được trạng thái quyền micro.',
      };
  }
}
