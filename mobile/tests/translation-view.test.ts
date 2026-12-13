import { describe, expect, it } from 'vitest';

import {
  MOBILE_TRANSLATION_LEGACY_ON_DEVICE_HINT,
  resolveMobileTranslation,
  TRANSLATION_SOURCE_OPTIONS_MOBILE,
  viStatusCopy,
} from '@/state/translation-view';

const base = {
  translationEnabled: true,
  translationSource: 'auto' as const,
  preferVietnameseCaptions: true,
  preferAiOverOnDevice: false,
};

describe('resolveMobileTranslation', () => {
  it('is off when translation is disabled, whatever the source', () => {
    expect(
      resolveMobileTranslation({ ...base, translationEnabled: false }, true),
    ).toEqual({ route: 'off', effectiveSource: 'auto', legacyOnDevice: false });
    expect(
      resolveMobileTranslation(
        { ...base, translationEnabled: false, translationSource: 'youtube' },
        true,
      ).route,
    ).toBe('off');
  });

  it('auto without Ưu tiên AI is YouTube even when AI is configured', () => {
    expect(resolveMobileTranslation(base, true).route).toBe('youtube');
    expect(resolveMobileTranslation(base, false).route).toBe('youtube');
  });

  it('auto + Ưu tiên AI is auto-ai only when AI is configured', () => {
    const preferAi = { ...base, preferAiOverOnDevice: true };
    expect(resolveMobileTranslation(preferAi, true).route).toBe('auto-ai');
    expect(resolveMobileTranslation(preferAi, false).route).toBe('youtube');
  });

  it('explicit youtube stays YouTube; explicit ai is the ai route', () => {
    expect(
      resolveMobileTranslation({ ...base, translationSource: 'youtube' }, true),
    ).toEqual({ route: 'youtube', effectiveSource: 'youtube', legacyOnDevice: false });
    expect(
      resolveMobileTranslation({ ...base, translationSource: 'ai' }, true),
    ).toEqual({ route: 'ai', effectiveSource: 'ai', legacyOnDevice: false });
    expect(
      resolveMobileTranslation({ ...base, translationSource: 'ai' }, false).route,
    ).toBe('ai');
  });

  it('legacy on-device resolves like auto and is flagged for the hint', () => {
    const resolved = resolveMobileTranslation(
      { ...base, translationSource: 'on-device' },
      true,
    );
    expect(resolved).toEqual({
      route: 'youtube',
      effectiveSource: 'auto',
      legacyOnDevice: true,
    });
    // …and with Ưu tiên AI on, legacy follows the auto chain too.
    expect(
      resolveMobileTranslation(
        { ...base, translationSource: 'on-device', preferAiOverOnDevice: true },
        true,
      ).route,
    ).toBe('auto-ai');
  });

  it('offers Tự động/YouTube/AI only — never on-device', () => {
    expect(TRANSLATION_SOURCE_OPTIONS_MOBILE).toEqual([
      { value: 'auto', label: 'Tự động' },
      { value: 'youtube', label: 'YouTube' },
      { value: 'ai', label: 'AI' },
    ]);
  });
});

describe('mobile translation hints', () => {
  it('legacy on-device hint names the auto treatment', () => {
    expect(MOBILE_TRANSLATION_LEGACY_ON_DEVICE_HINT).toContain(
      'không hỗ trợ trên mobile',
    );
    expect(MOBILE_TRANSLATION_LEGACY_ON_DEVICE_HINT).toContain('Tự động');
  });
});

describe('viStatusCopy', () => {
  const ready = { phase: 'ready' as const, translated: null };

  it('off is empty', () => {
    expect(viStatusCopy({ phase: 'off', source: null, translated: null })).toEqual({
      label: '',
      hint: null,
      canRetry: false,
    });
  });

  it('loading names the engine in flight; unresolved probe claims none', () => {
    expect(
      viStatusCopy({ phase: 'loading', source: 'youtube', translated: null }),
    ).toEqual({
      label: 'YouTube',
      hint: 'Đang lấy bản dịch từ YouTube…',
      canRetry: false,
    });
    expect(
      viStatusCopy({
        phase: 'loading',
        source: 'ai',
        translated: null,
        providerLabel: 'Google Gemini',
      }),
    ).toEqual({
      label: 'AI',
      hint: 'Đang dịch bằng Google Gemini…',
      canRetry: false,
    });
    expect(
      viStatusCopy({ phase: 'loading', source: null, translated: null }).label,
    ).toBe('');
  });

  it('ready YouTube distinguishes native VI tracks from tlang', () => {
    expect(
      viStatusCopy({ phase: 'ready', source: 'youtube', translated: false }),
    ).toEqual({
      label: 'YouTube',
      hint: 'Đang dùng phụ đề tiếng Việt có sẵn của video.',
      canRetry: false,
    });
    expect(
      viStatusCopy({ phase: 'ready', source: 'youtube', translated: true }).hint,
    ).toBe('YouTube tự dịch từ phụ đề tiếng Anh (tlang=vi).');
  });

  it('ready AI badge has no hint; fallback names YouTube + the AI reason', () => {
    expect(viStatusCopy({ ...ready, source: 'ai' })).toEqual({
      label: 'AI',
      hint: null,
      canRetry: false,
    });
    const fallback = viStatusCopy({
      ...ready,
      source: 'youtube-fallback',
      aiFailureKind: 'network',
      providerLabel: 'Google Gemini',
    });
    expect(fallback.label).toBe('YouTube');
    expect(fallback.hint).toContain('Không kết nối được tới Google Gemini');
    expect(fallback.hint).toContain('Đang dùng bản dịch YouTube.');
  });

  it('ready with an unmatched cue says chưa khớp without a retry action', () => {
    const copy = viStatusCopy({
      phase: 'ready',
      source: 'youtube',
      translated: true,
      cueMissing: true,
    });
    expect(copy.label).toBe('Chưa khớp');
    expect(copy.hint).toContain('Không tìm thấy bản dịch khớp');
    expect(copy.canRetry).toBe(false);
  });

  it('YouTube error carries the reason hint and a retry', () => {
    const copy = viStatusCopy({
      phase: 'error',
      source: 'youtube',
      translated: null,
      failureReason: 'not-translatable',
    });
    expect(copy.label).toBe('Lỗi dịch');
    expect(copy.hint).toBe('Video này không có bản dịch tiếng Việt.');
    expect(copy.canRetry).toBe(true);
  });

  it('AI error (explicit source) explains itself with no fallback', () => {
    const copy = viStatusCopy({
      phase: 'error',
      source: 'ai',
      translated: null,
      aiFailureKind: 'not-configured',
      providerLabel: 'Google Gemini',
    });
    expect(copy.label).toBe('Lỗi dịch');
    expect(copy.hint).toContain('Chưa cấu hình Google Gemini');
    expect(copy.canRetry).toBe(true);
  });
});
