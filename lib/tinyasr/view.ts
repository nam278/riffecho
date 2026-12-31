/**
 * Pure Settings → Luyện tập copy for the optional TinyASR engine. Shared by
 * the extension and mobile Views so labels/hints cannot drift.
 */

import {
  TINYASR_MODEL_LABEL,
  TINYASR_MODEL_SIZE_LABEL,
  type TinyasrModelSnapshot,
} from './core';

export type TinyasrSettingsView = {
  title: string;
  toggleLabel: string;
  toggleHint: string;
  toggleDisabled: boolean;
  badge: string;
  hint: string;
  progress: number;
  showProgress: boolean;
  showDownload: boolean;
  downloadLabel: string;
  showRemove: boolean;
  error: string | null;
  license: string;
};

export const TINYASR_LICENSE_LINE =
  'TinyASR (Apache 2.0) · Silero VAD (MIT)';

export function tinyasrSettingsView(input: {
  preferAi: boolean;
  enabled: boolean;
  model: TinyasrModelSnapshot;
}): TinyasrSettingsView {
  const { preferAi, enabled, model } = input;
  const percent = Math.round(Math.max(0, Math.min(1, model.progress)) * 100);

  let badge: string;
  let hint: string;
  let error: string | null = null;
  switch (model.status) {
    case 'checking':
      badge = 'Đang kiểm tra model…';
      hint = 'Đang kiểm tra model TinyASR trên thiết bị.';
      break;
    case 'missing':
      badge = 'Chưa tải model';
      hint = `Model tiếng Anh (${TINYASR_MODEL_SIZE_LABEL}) tải một lần từ GitHub khi bật TinyASR. Không gửi âm thanh hay văn bản học ra ngoài.`;
      break;
    case 'downloading':
      badge = `Đang tải ${percent}%`;
      hint =
        'Đang tải model TinyASR từ raw.githubusercontent.com… Giữ ứng dụng này mở đến khi xong.';
      break;
    case 'ready':
      badge = 'Đã có model';
      hint =
        'Model tiếng Anh đã lưu trên thiết bị. Khi ghi, âm thanh chỉ ở trên máy; TinyASR không cần key.';
      break;
    case 'error':
      badge = 'Lỗi tải model';
      hint = 'Cần tải lại model TinyASR để dùng engine này.';
      error = model.error ?? 'Không tải được model TinyASR.';
      break;
  }

  let toggleHint: string;
  if (preferAi) {
    toggleHint = 'Đang bật Ưu tiên AI — tắt để dùng TinyASR.';
  } else if (enabled && model.status === 'missing') {
    toggleHint = `Đang bật TinyASR; tải model một lần (${TINYASR_MODEL_SIZE_LABEL}) để dùng. Không gửi âm thanh ra ngoài.`;
  } else if (enabled && model.status === 'error') {
    toggleHint =
      'Đang bật TinyASR nhưng model chưa tải xong; thử lại bên dưới.';
  } else if (enabled) {
    toggleHint =
      'Đang dùng TinyASR để nhận dạng trên máy; tắt để quay lại nhận dạng mặc định.';
  } else {
    toggleHint = `Bật để dùng TinyASR nhận dạng trên máy; lần đầu sẽ tải model (${TINYASR_MODEL_SIZE_LABEL}) từ GitHub.`;
  }

  return {
    title: TINYASR_MODEL_LABEL,
    toggleLabel: 'Dùng TinyASR',
    toggleHint,
    toggleDisabled: preferAi,
    badge,
    hint,
    progress: Math.max(0, Math.min(1, model.progress)),
    showProgress: model.status === 'downloading',
    showDownload: model.status === 'missing' || model.status === 'error',
    downloadLabel:
      model.status === 'error'
        ? 'Thử lại tải model'
        : `Tải model TinyASR (${TINYASR_MODEL_SIZE_LABEL})`,
    showRemove: model.status === 'ready',
    error,
    license: TINYASR_LICENSE_LINE,
  };
}
