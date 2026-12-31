/**
 * `/btw` voice input (2027-01-01) — shared pure contracts for speaking a
 * question into the composer with the same Máy nghe engine selection as
 * Luyện (`gemini > tinyasr > device`). Audio follows that engine's existing
 * disclosure and is never persisted; the spoken text only lands in the draft.
 */

import type { DeviceSpeechAvailability } from './device-speech';
import { liveTranscriptDisclosure } from './drill-card';
import type { LiveTranscriptEngine } from './live-transcribe';
import type { TinyasrModelStatus } from './tinyasr/core';

/** A voice question stops itself after this long if the learner forgets it. */
export const BTW_VOICE_MAX_MS = 30_000;
/** Matches `BTW_QUESTION_MAX_LENGTH` in both apps' `/btw` modules. */
export const BTW_VOICE_MAX_LENGTH = 2_000;

export type BtwVoicePlatform = 'extension' | 'mobile';

export type BtwVoiceErrorKind =
  | 'permission'
  | 'popup-permission'
  | 'policy'
  | 'mic-not-found'
  | 'mic-failed'
  | 'engine';

/**
 * The spoken text is appended to the draft captured when voice started.
 * Re-running it with a newer partial replaces the previous partial without
 * duplicating text, and the result stays inside the composer length limit.
 */
export function composeBtwVoiceDraft(
  base: string,
  spoken: string,
  maxLength: number = BTW_VOICE_MAX_LENGTH,
): string {
  const phrase = spoken.trim();
  if (phrase.length === 0) {
    return base.slice(0, maxLength);
  }
  const prefix = base.trimEnd();
  if (prefix.length === 0) {
    return phrase.slice(0, maxLength);
  }
  return `${prefix} ${phrase}`.slice(0, maxLength);
}

export function btwVoiceDisclosure(
  engine: LiveTranscriptEngine,
  platform: BtwVoicePlatform = 'extension',
): string {
  const text = liveTranscriptDisclosure(engine).replace(/^Khi ghi/, 'Khi nói');
  return platform === 'mobile'
    ? text.replace('để Chrome nhận dạng', 'để hệ thống nhận dạng giọng nói')
    : text;
}

export function btwVoiceErrorCopy(
  kind: BtwVoiceErrorKind,
  platform: BtwVoicePlatform = 'extension',
): string {
  switch (kind) {
    case 'permission':
      return platform === 'mobile'
        ? 'Cần quyền micro để nói — cho phép micro trong cài đặt thiết bị rồi thử lại.'
        : 'Chưa được cấp quyền micro để nói — cho phép micro rồi thử lại.';
    case 'popup-permission':
      return 'Cần quyền micro — mở side panel Chrome và cấp quyền (ví dụ bằng Ghi âm trong Luyện) để nói ở popup.';
    case 'policy':
      return 'Trang YouTube chặn micro trong panel nhúng — mở side panel Chrome để nói.';
    case 'mic-not-found':
      return 'Không tìm thấy micro — kiểm tra thiết bị rồi thử lại.';
    case 'mic-failed':
      return 'Không mở được micro — kiểm tra thiết bị rồi thử lại.';
    case 'engine':
      return 'Không khởi động được nhận dạng giọng nói — thử lại.';
  }
}

export type BtwVoiceHintInput = {
  engine: LiveTranscriptEngine;
  ready: boolean;
  /** The chosen engine can be attempted on this surface. */
  supported: boolean;
  /** Extension-only English pack detail for the device engine. */
  availability?: DeviceSpeechAvailability | null;
  tinyasrModel?: TinyasrModelStatus;
  inPageFrame?: boolean;
};

/** One short readiness hint before speaking; null when voice is ready. */
export function btwVoiceHint(input: BtwVoiceHintInput): string | null {
  if (!input.ready) {
    return null;
  }
  if (input.engine === 'gemini') {
    return null;
  }
  if (input.engine === 'tinyasr') {
    if (!input.supported) {
      return 'Thiết bị này chưa hỗ trợ nói trên máy cho /btw.';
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
    return 'Thiết bị này chưa hỗ trợ nói trên máy cho /btw.';
  }
  switch (input.availability) {
    case 'downloadable':
      return 'Cần gói tiếng Anh để nói trên máy — tải trong Cài đặt → Luyện tập.';
    case 'downloading':
      return 'Đang tải gói tiếng Anh cho nói trên máy…';
    case 'unavailable':
      return input.inPageFrame === true
        ? 'Cần gói tiếng Anh để nói — mở side panel Chrome để tải gói trong Cài đặt → Luyện tập.'
        : 'Chưa kiểm tra được gói tiếng Anh trên máy — mở Cài đặt → Luyện tập để thử tải lại.';
    default:
      return null;
  }
}

/** Shared visual contract: extension and mobile hooks feed the same composer. */
export type BtwVoiceView = {
  ready: boolean;
  supported: boolean;
  engine: LiveTranscriptEngine;
  /** True while requesting permission, listening or stopping. */
  active: boolean;
  requesting: boolean;
  stopping: boolean;
  /** Latest partial/final text while listening (for announcements). */
  transcript: string;
  statusLine: string | null;
  error: string | null;
  hint: string | null;
  disclosure: string | null;
  start: () => void;
  stop: () => void;
  /** Abort the voice run (dialog closed / new chat / hidden). */
  cancel: () => void;
};
