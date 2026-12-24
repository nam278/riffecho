/**
 * Luyện **Kiểm tra** rules (v1.33, ticket #136).
 *
 * The one-sentence card keeps the saved take, and this module decides whether
 * the settled **Máy nghe** transcript can be compared with the target sentence.
 * The comparison itself is the shared Nghe chép engine (`checkDictation`), so
 * tokenization, near-miss detection and edge tolerance never fork. Everything
 * here is pure: no React, Chrome or storage.
 */

import {
  checkDictation,
  dictationWordCount,
  type DictationResult,
} from '@/lib/dictation';

import type { LiveTranscriptStatus } from '@/lib/live-transcribe';

export type DrillCheckReason =
  | 'ready'
  | 'no-take'
  | 'no-target'
  | 'pending'
  | 'empty'
  | 'error'
  | 'unavailable';

export type DrillCheckGate = {
  /** True only when the current take may commit one counted check. */
  canCheck: boolean;
  reason: DrillCheckReason;
  /** One short line under the disabled action; null when checking is ready. */
  hint: string | null;
};

export type DrillCheckGateInput = {
  /** A saved take exists for the current sentence (Thử lại keeps one). */
  hasTake: boolean;
  /** The target is a transcript sentence with at least one spoken word. */
  hasTarget: boolean;
  /** The stored engine preference finished loading. */
  ready: boolean;
  /** The selected engine is usable in this browser/surface. */
  supported: boolean;
  status: LiveTranscriptStatus;
  /** Finals plus interim for the current take only. */
  text: string;
  /** The engine's failure, if it had one during or after this take. */
  error?: string | null;
};

/**
 * Decision for the **Kiểm tra** action. An unsupported/unloaded engine and a
 * missing take keep the local recording usable: the action is disabled with a
 * short hint, while Thử lại and Câu sau stay available.
 */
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
  if (dictationWordCount(input.text) === 0) {
    if (input.status === 'error') {
      return {
        canCheck: false,
        reason: 'error',
        hint: 'Máy nghe gặp lỗi — bản ghi vẫn dùng được; Thử lại hoặc Câu sau.',
      };
    }
    return {
      canCheck: false,
      reason: 'empty',
      hint: 'Máy nghe chưa nghe được từ nào — Thử lại hoặc Câu sau.',
    };
  }
  // Words heard stay checkable. The Máy nghe block shows the error itself
  // while its status is `error`; otherwise it is hinted here.
  return {
    canCheck: true,
    reason: 'ready',
    hint: input.status === 'error' ? null : (input.error ?? null),
  };
}

export type DrillCheckResultInput = {
  /** Target sentence text; validated by the gate before this runs. */
  target: string;
  /** Settled Máy nghe transcript for the current take. */
  transcript: string;
  /** Global `Settings.dictationIgnoreEdgeExtras`, shared with Nghe chép. */
  ignoreEdgeExtras: boolean;
};

/**
 * Compare the target with what Máy nghe heard, using the exact Nghe chép
 * engine. Empty/punctuation-only input returns null, so the caller never
 * commits a game check for it.
 */
export function buildDrillCheckResult(
  input: DrillCheckResultInput,
): DictationResult | null {
  return checkDictation(input.target, input.transcript, {
    ignoreEdgeExtras: input.ignoreEdgeExtras,
  });
}
