/**
 * Take-score status and copy (v1.30, ticket #108).
 *
 * Pure so the provider gate, target gate and error text can be pinned without
 * React. The feature is explicitly Gemini-only; a failed or missing key never
 * falls back to another provider.
 */

import type { AiFailureKind } from '@/lib/ai';
import { GEMINI_PROVIDER } from '@/lib/ai';
import type { DictationResult } from '@/lib/dictation';

export type TakeScoreFailure =
  | AiFailureKind
  | 'conversion'
  | 'too-large'
  | 'provider'
  | 'no-transcript';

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
};

export type TakeScoreFailureInfo = {
  text: string;
  retry: boolean;
};

export function takeScoreProviderHint(providerId: string): string | null {
  return providerId === GEMINI_PROVIDER.id
    ? null
    : 'Chọn Google Gemini trong Cài đặt → AI để chấm điểm bản ghi.';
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
        text: 'Chấm điểm chỉ dùng Google Gemini. Chọn provider này trong Cài đặt → AI.',
        retry: false,
      };
    case 'failed':
      return {
        text: 'Không chấm được bản ghi. Thử lại.',
        retry: true,
      };
  }
}
