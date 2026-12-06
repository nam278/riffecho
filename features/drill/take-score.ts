/**
 * Take-score status and copy (v1.30, ticket #108).
 *
 * Pure so the provider-capability gate, target gate and error text can be
 * pinned without React. Only a provider with the audio-input capability can
 * score; a failed or missing key never falls back to another provider.
 */

import type { AiFailureKind } from '@/lib/ai';
import type { DictationResult } from '@/lib/dictation';

/** Audio uploads need longer than the 15s metadata/translation budget. */
export const TAKE_SCORE_TIMEOUT_MS = 50_000;

export type TakeScoreFailure =
  | AiFailureKind
  | 'conversion'
  | 'too-large'
  | 'provider'
  | 'no-transcript'
  | 'timeout';

export type TakeScoreStatus = 'idle' | 'scoring' | 'error' | 'scored';

export type TakeScoreView = {
  status: TakeScoreStatus;
  failure: TakeScoreFailure | null;
  result: DictationResult | null;
  transcript: string | null;
  percent: number | null;
  /** Edge-extras tolerance defaults on and is local to this take. */
  ignoreEdgeExtras: boolean;
  canScore: boolean;
  /** Why the button is unavailable (provider or missing target). */
  hint: string | null;
  /** True when the active sentence no longer matches this take's pin. */
  targetChanged: boolean;
};

export type TakeScoreFailureInfo = {
  text: string;
  retry: boolean;
};

const PROVIDER_AUDIO_HINT =
  'Provider đang chọn không hỗ trợ chấm điểm audio. Chọn provider có hỗ trợ trong Cài đặt → AI.';

export function takeScoreProviderHint(
  supportsAudioInput: boolean,
): string | null {
  return supportsAudioInput ? null : PROVIDER_AUDIO_HINT;
}

export function takeScoreTargetHint(targetText: string | null): string | null {
  return targetText !== null && targetText.trim().length > 0
    ? null
    : 'Cần một câu có phụ đề để chấm điểm bản ghi.';
}

/** Distinct copy for each failure; `retry` is false when Settings must change. */
export function takeScoreFailureCopy(
  failure: TakeScoreFailure,
): TakeScoreFailureInfo {
  switch (failure) {
    case 'not-configured':
      return {
        text: 'Chưa có API key Google Gemini. Mở Cài đặt → AI để dán key rồi thử lại.',
        retry: true,
      };
    case 'unauthorized':
      return {
        text: 'API key Google Gemini không hợp lệ hoặc đã bị thu hồi. Kiểm tra Cài đặt → AI.',
        retry: true,
      };
    case 'forbidden':
      return {
        text: 'Key chưa có quyền dùng model Gemini này, hoặc tài khoản chưa bật model.',
        retry: true,
      };
    case 'rate-limited':
      return {
        text: 'Đã chạm giới hạn tạm thời của Google Gemini. Thử lại sau ít phút.',
        retry: true,
      };
    case 'no-model':
      return {
        text: 'Không tìm thấy model Gemini đã chọn. Chọn model khác trong Cài đặt → AI.',
        retry: true,
      };
    case 'server':
      return {
        text: 'Máy chủ Google Gemini đang lỗi. Thử lại sau.',
        retry: true,
      };
    case 'network':
      return {
        text: 'Không kết nối được tới Google Gemini. Kiểm tra mạng rồi thử lại.',
        retry: true,
      };
    case 'timeout':
      return {
        text: 'Google Gemini phản hồi quá lâu. Thử lại.',
        retry: true,
      };
    case 'empty':
    case 'no-transcript':
      return {
        text: 'Gemini không nghe được từ tiếng Anh nào trong bản ghi. Nói lại hoặc thử lại.',
        retry: true,
      };
    case 'conversion':
      return {
        text: 'Không chuyển được bản ghi sang WAV. Bản ghi chưa được gửi — bấm Thử lại.',
        retry: true,
      };
    case 'too-large':
      return {
        text: 'Bản ghi quá lớn để gửi Gemini. Ghi bản ngắn hơn rồi thử lại.',
        retry: false,
      };
    case 'provider':
      return {
        text: PROVIDER_AUDIO_HINT,
        retry: false,
      };
    case 'failed':
      return {
        text: 'Không chấm được bản ghi. Thử lại.',
        retry: true,
      };
  }
}
