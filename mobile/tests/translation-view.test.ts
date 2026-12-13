import { describe, expect, it } from 'vitest';

import {
  MOBILE_TRANSLATION_AI_UNAVAILABLE_HINT,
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
      resolveMobileTranslation({ ...base, translationEnabled: false }),
    ).toEqual({ route: 'off', effectiveSource: 'auto', legacyOnDevice: false });
    expect(
      resolveMobileTranslation({
        ...base,
        translationEnabled: false,
        translationSource: 'youtube',
      }).route,
    ).toBe('off');
  });

  it('auto goes to YouTube in this phase, with or without Ưu tiên AI', () => {
    expect(resolveMobileTranslation(base).route).toBe('youtube');
    expect(
      resolveMobileTranslation({ ...base, preferAiOverOnDevice: true }).route,
    ).toBe('youtube');
  });

  it('explicit youtube goes to YouTube', () => {
    const resolved = resolveMobileTranslation({
      ...base,
      translationSource: 'youtube',
    });
    expect(resolved).toEqual({
      route: 'youtube',
      effectiveSource: 'youtube',
      legacyOnDevice: false,
    });
  });

  it('explicit ai reports ai-unavailable (no silent fallback, #182 wires AI)', () => {
    const resolved = resolveMobileTranslation({
      ...base,
      translationSource: 'ai',
    });
    expect(resolved).toEqual({
      route: 'ai-unavailable',
      effectiveSource: 'ai',
      legacyOnDevice: false,
    });
  });

  it('legacy on-device resolves like auto and is flagged for the hint', () => {
    const resolved = resolveMobileTranslation({
      ...base,
      translationSource: 'on-device',
    });
    expect(resolved).toEqual({
      route: 'youtube',
      effectiveSource: 'auto',
      legacyOnDevice: true,
    });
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

  it('AI-unavailable hint is explicit that nothing falls back silently', () => {
    expect(MOBILE_TRANSLATION_AI_UNAVAILABLE_HINT).toContain('AI');
    expect(MOBILE_TRANSLATION_AI_UNAVAILABLE_HINT.length).toBeGreaterThan(0);
  });
});

describe('viStatusCopy', () => {
  it('off is empty', () => {
    expect(viStatusCopy({ phase: 'off', translated: null })).toEqual({
      label: '',
      hint: null,
      canRetry: false,
    });
  });

  it('loading names YouTube with the extension copy', () => {
    expect(viStatusCopy({ phase: 'loading', translated: null })).toEqual({
      label: 'YouTube',
      hint: 'Đang lấy bản dịch từ YouTube…',
      canRetry: false,
    });
  });

  it('ready distinguishes native VI tracks from tlang auto-translation', () => {
    expect(viStatusCopy({ phase: 'ready', translated: false })).toEqual({
      label: 'YouTube',
      hint: 'Đang dùng phụ đề tiếng Việt có sẵn của video.',
      canRetry: false,
    });
    expect(viStatusCopy({ phase: 'ready', translated: true })).toEqual({
      label: 'YouTube',
      hint: 'YouTube tự dịch từ phụ đề tiếng Anh (tlang=vi).',
      canRetry: false,
    });
  });

  it('ready with an unmatched cue says chưa khớp without a retry action', () => {
    const copy = viStatusCopy({
      phase: 'ready',
      translated: true,
      cueMissing: true,
    });
    expect(copy.label).toBe('Chưa khớp');
    expect(copy.hint).toContain('Không tìm thấy bản dịch khớp');
    expect(copy.canRetry).toBe(false);
  });

  it('error carries the reason-specific YouTube hint and a retry', () => {
    const copy = viStatusCopy({
      phase: 'error',
      translated: null,
      failureReason: 'not-translatable',
    });
    expect(copy.label).toBe('Lỗi dịch');
    expect(copy.hint).toBe('Video này không có bản dịch tiếng Việt.');
    expect(copy.canRetry).toBe(true);
  });

  it('ai-unavailable never offers a YouTube retry (no silent fallback)', () => {
    const copy = viStatusCopy({ phase: 'ai-unavailable', translated: null });
    expect(copy.label).toBe('AI');
    expect(copy.hint).toBe(MOBILE_TRANSLATION_AI_UNAVAILABLE_HINT);
    expect(copy.canRetry).toBe(false);
  });
});
