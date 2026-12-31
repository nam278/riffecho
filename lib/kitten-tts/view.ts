/**
 * Pure Settings → Luyện tập copy for the optional Kitten on-device TTS
 * model. Shared by the extension and mobile Views so labels/hints cannot
 * drift.
 */

import {
  KITTEN_TTS_LICENSE_LINE,
  KITTEN_TTS_MODEL_LABEL,
  KITTEN_TTS_MODEL_SIZE_LABEL,
  type KittenTtsModelSnapshot,
} from './core';

export type KittenTtsSettingsView = {
  title: string;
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

export function kittenTtsSettingsView(
  model: KittenTtsModelSnapshot,
): KittenTtsSettingsView {
  const percent = Math.round(Math.max(0, Math.min(1, model.progress)) * 100);
  let badge: string;
  let hint: string;
  let error: string | null = null;
  switch (model.status) {
    case 'checking':
      badge = 'Đang kiểm tra model…';
      hint = 'Đang kiểm tra model Kitten trên thiết bị.';
      break;
    case 'missing':
      badge = 'Chưa tải model';
      hint = `Giọng đọc tiếng Anh trên máy (${KITTEN_TTS_MODEL_SIZE_LABEL}) dùng khi tắt Ưu tiên AI hoặc Google TTS lỗi. Tải một lần từ Hugging Face; không gửi văn bản học ra ngoài.`;
      break;
    case 'downloading':
      badge = `Đang tải ${percent}%`;
      hint =
        'Đang tải model Kitten từ huggingface.co… Giữ ứng dụng này mở đến khi xong.';
      break;
    case 'ready':
      badge = 'Đã có model';
      hint =
        'Giọng đọc Kitten (24 kHz) đã lưu trên máy. Ưu tiên: Google Gemini → Kitten → giọng hệ thống.';
      break;
    case 'error':
      badge = 'Lỗi tải model';
      hint = 'Cần tải lại model Kitten để dùng giọng đọc trên máy.';
      error = model.error ?? 'Không tải được model Kitten.';
      break;
  }
  return {
    title: KITTEN_TTS_MODEL_LABEL,
    badge,
    hint,
    progress: Math.max(0, Math.min(1, model.progress)),
    showProgress: model.status === 'downloading',
    showDownload: model.status === 'missing' || model.status === 'error',
    downloadLabel:
      model.status === 'error'
        ? 'Thử lại tải model'
        : `Tải model Kitten (${KITTEN_TTS_MODEL_SIZE_LABEL})`,
    showRemove: model.status === 'ready',
    error,
    license: KITTEN_TTS_LICENSE_LINE,
  };
}
