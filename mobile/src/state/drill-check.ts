/**
 * Luyện **Kiểm tra** rules — mobile port of the extension's
 * `features/drill/drill-check.ts` (boundaries keep mobile imports to
 * `@riff/lib/*`, so the pure gate lives here verbatim). The comparison is
 * always the shared `lib/dictation` engine; this module only decides
 * whether the settled Máy nghe transcript may be checked.
 */
import {
  checkDictation,
  dictationWordCount,
  type DictationResult,
} from '@riff/lib/dictation';
import type { LiveTranscriptStatus } from '@riff/lib/live-transcribe';

export type DrillCheckReason =
  | 'ready'
  | 'no-take'
  | 'no-target'
  | 'pending'
  | 'empty'
  | 'error'
  | 'unavailable';

export type DrillCheckGate = {
  canCheck: boolean;
  reason: DrillCheckReason;
  hint: string | null;
};

export type DrillCheckGateInput = {
  hasTake: boolean;
  hasTarget: boolean;
  ready: boolean;
  supported: boolean;
  status: LiveTranscriptStatus;
  text: string;
  /** Engine error that did not block the check (raised while stopping). */
  error?: string | null;
};

export function drillCheckGate(input: DrillCheckGateInput): DrillCheckGate {
  if (!input.hasTake) {
    return { canCheck: false, reason: 'no-take', hint: null };
  }
  if (!input.hasTarget) {
    return {
      canCheck: false,
      reason: 'no-target',
      hint: 'Chưa có câu đích để kiểm tra — chọn một câu phụ đề.',
    };
  }
  if (!input.ready || !input.supported) {
    return {
      canCheck: false,
      reason: 'unavailable',
      hint: 'Máy nghe chưa sẵn sàng — bản ghi vẫn dùng được; xem Cài đặt → Nghe & Nói.',
    };
  }
  if (input.status === 'connecting' || input.status === 'listening') {
    return {
      canCheck: false,
      reason: 'pending',
      hint: 'Đang nghe… đợi Máy nghe xong rồi bấm Kiểm tra.',
    };
  }
  if (input.status === 'error') {
    return {
      canCheck: false,
      reason: 'error',
      hint: 'Máy nghe gặp lỗi — bản ghi vẫn dùng được; Thử lại hoặc Câu sau.',
    };
  }
  if (dictationWordCount(input.text) === 0) {
    return {
      canCheck: false,
      reason: 'empty',
      hint: 'Máy nghe chưa nghe được từ nào — Thử lại hoặc Câu sau.',
    };
  }
  return { canCheck: true, reason: 'ready', hint: input.error ?? null };
}

export type DrillCheckResultInput = {
  target: string;
  transcript: string;
  ignoreEdgeExtras: boolean;
};

export function buildDrillCheckResult(
  input: DrillCheckResultInput,
): DictationResult | null {
  return checkDictation(input.target, input.transcript, {
    ignoreEdgeExtras: input.ignoreEdgeExtras,
  });
}
