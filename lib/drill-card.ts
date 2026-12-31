/**
 * Pure one-sentence drill card view model (design spec §8.4, v1.33).
 *
 * Maps the recorder/playback state to the learner-facing context row and the
 * always-visible status line. The card and the tests use this module; JSX must
 * not duplicate the mapping.
 */

import {
  DEVICE_SPEECH_UNSUPPORTED_COPY,
  type DeviceSpeechAvailability,
} from './device-speech';
import { formatTimeMs } from './format';
import type { LiveTranscriptEngine } from './live-transcribe';
import type { TinyasrModelStatus } from './tinyasr/core';
import {
  recorderErrorMessage,
  type RecorderError,
  type RecorderStage,
  type TakePlaybackStage,
} from './recorder';

export function drillContextLabel(input: {
  hasRange: boolean;
  rangeSource: 'segment' | 'manual' | null;
  activeIndex: number;
  total: number;
}): string {
  if (!input.hasRange) {
    return 'Chưa chọn câu';
  }
  if (input.rangeSource === 'manual') {
    return 'A/B thủ công';
  }
  if (input.activeIndex >= 0 && input.total > 0) {
    return `Câu ${input.activeIndex + 1}/${input.total}`;
  }
  return 'Câu đang chọn';
}

export function drillRangeSummary(
  range: { startMs: number; endMs: number } | null,
): string | null {
  if (!range) {
    return null;
  }
  const seconds = Math.max(
    1,
    Math.round((range.endMs - range.startMs) / 1000),
  );
  return `${formatTimeMs(range.startMs)}–${formatTimeMs(range.endMs)} · ${seconds}s`;
}

export type DrillCardStatusInput = {
  hasRange: boolean;
  hasTake: boolean;
  /** The learner pressed Kiểm tra and the diff is showing. */
  checked: boolean;
  /** The transcript is ready enough to commit a check. */
  canCheck: boolean;
  nextAvailable: boolean;
  recorderStage: RecorderStage;
  recorderError: RecorderError | null;
  micBlocked: boolean;
  samplePlaying: boolean;
  playbackStage: TakePlaybackStage;
  playbackError: string | null;
  /** Video-level block (ads/live/no tab); never a missing range. */
  disabledReason: string | null;
  /** Manual A/B is unavailable while the video/transcript is still loading. */
  manualDisabled: boolean;
};

/**
 * One short line, always present. Recorder stages and active playback outrank
 * the guidance copy because they describe what is happening right now.
 */
export function drillCardStatus(input: DrillCardStatusInput): string {
  switch (input.recorderStage) {
    case 'permission':
      return 'Đang chờ cấp quyền micro…';
    case 'waiting-pause':
      return 'Đang dừng video trước khi thu…';
    case 'arming':
      return 'Đang khởi động micro…';
    case 'recording':
      return 'Đang thu — bấm Dừng khi nói xong.';
    case 'saving':
      return 'Đang lưu bản ghi…';
    case 'idle':
      break;
  }

  if (input.recorderError === 'mic-policy-blocked') {
    // The iframe cannot prompt at all; the card offers the side-panel path.
    return recorderErrorMessage(input.recorderError);
  }
  if (input.micBlocked) {
    return 'Micro đang bị chặn — mở cài đặt micro để cấp quyền.';
  }
  if (input.recorderError) {
    return recorderErrorMessage(input.recorderError);
  }
  if (input.playbackError) {
    return input.playbackError;
  }
  if (input.playbackStage === 'take') {
    return 'Đang phát giọng của bạn…';
  }
  if (input.samplePlaying) {
    return 'Đang phát mẫu…';
  }
  if (input.disabledReason) {
    return input.disabledReason;
  }
  if (!input.hasRange) {
    return input.manualDisabled
      ? 'Đang tải phụ đề — chờ một chút rồi bấm Đặt A/B.'
      : 'Chưa có câu để luyện — bấm Đặt A/B để chọn đoạn.';
  }
  if (input.hasTake) {
    if (input.checked) {
      return input.nextAvailable
        ? 'Đã kiểm tra — xem chữ Máy nghe nghe được; Thử lại hoặc Câu sau.'
        : 'Đã kiểm tra — xem chữ Máy nghe nghe được; Thử lại.';
    }
    if (!input.canCheck) {
      return input.nextAvailable
        ? 'Đã có bản ghi — nghe giọng mình, Thử lại, hoặc Câu sau.'
        : 'Đã có bản ghi — nghe giọng mình hoặc Thử lại.';
    }
    return input.nextAvailable
      ? 'Đã có bản ghi — nghe giọng mình, Thử lại, Kiểm tra, hoặc Câu sau.'
      : 'Đã có bản ghi — nghe giọng mình, Thử lại hoặc Kiểm tra; đã hết danh sách câu.';
  }
  return 'Bấm Nghe mẫu để nghe câu này, hoặc Ghi âm khi sẵn sàng.';
}

/**
 * Card disclosure under the Máy nghe block. The copy must follow the actual
 * engine: the old Gemini-only sentence was a privacy lie on the device path.
 */
export function liveTranscriptDisclosure(
  engine: LiveTranscriptEngine,
): string {
  if (engine === 'gemini') {
    return 'Khi ghi, âm thanh được gửi trực tiếp tới Google Gemini để hiện chữ; RiffEcho không lưu âm thanh hay bản chép.';
  }
  if (engine === 'tinyasr') {
    return 'Khi ghi, âm thanh chỉ ở trên máy để TinyASR nhận dạng; RiffEcho không lưu âm thanh hay bản chép.';
  }
  return 'Khi ghi, âm thanh chỉ ở trên máy để Chrome nhận dạng; RiffEcho không lưu âm thanh hay bản chép.';
}

export type LiveTranscriptCardHintInput = {
  engine: LiveTranscriptEngine;
  /** The chosen engine is usable in this browser/surface. */
  supported: boolean;
  availability: DeviceSpeechAvailability | null;
  /** TinyASR model cache state; only TinyASR uses it. */
  tinyasrModel?: TinyasrModelStatus;
  /** True inside the in-page iframe, where the pack cannot be installed. */
  inPageFrame?: boolean;
};

/**
 * One short card hint before the take. Gemini problems arrive as a runtime
 * error, so only device readiness needs a pre-roll line.
 */
export function liveTranscriptCardHint(
  input: LiveTranscriptCardHintInput,
): string | null {
  if (input.engine === 'gemini') {
    return null;
  }
  if (input.engine === 'tinyasr') {
    if (!input.supported) {
      return DEVICE_SPEECH_UNSUPPORTED_COPY;
    }
    switch (input.tinyasrModel) {
      case 'missing':
        return 'Model TinyASR chưa tải — tải trong Cài đặt → Luyện tập.';
      case 'downloading':
        return 'Đang tải model TinyASR…';
      case 'error':
        return 'Không tải được model TinyASR — thử lại trong Cài đặt → Luyện tập.';
      default:
        return null;
    }
  }
  if (!input.supported) {
    return DEVICE_SPEECH_UNSUPPORTED_COPY;
  }
  switch (input.availability) {
    case 'downloadable':
      return input.inPageFrame
        ? 'Máy nghe cần gói tiếng Anh — mở side panel Chrome để tải gói trong Cài đặt → Luyện tập.'
        : 'Máy nghe cần gói tiếng Anh — tải trong Cài đặt → Luyện tập.';
    case 'downloading':
      return 'Đang tải gói tiếng Anh cho Máy nghe…';
    case 'unavailable':
      return input.inPageFrame
        ? 'Máy nghe cần gói tiếng Anh — mở side panel Chrome để tải gói trong Cài đặt → Luyện tập.'
        : 'Chưa kiểm tra được gói tiếng Anh trên máy — mở Cài đặt → Luyện tập để thử tải lại.';
    default:
      return null;
  }
}
