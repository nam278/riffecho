import { describe, expect, it } from 'vitest';

import { aiPreferenceFromIndexChange } from '@/features/ai/hooks/useAiProviderPreference';

function index(newValue: unknown) {
  return { newValue };
}

describe('aiPreferenceFromIndexChange', () => {
  it('ignores unrelated storage writes instead of resetting the engine', () => {
    expect(aiPreferenceFromIndexChange(undefined)).toBeNull();
  });

  it('reads the pinned-Gemini migration from a raw stored index', () => {
    const next = aiPreferenceFromIndexChange(
      index({
        settings: {
          aiProvider: 'gemini',
          aiLiveProvider: 'gemini',
        },
      }),
    );
    expect(next?.preferAi).toBe(true);
  });

  it('keeps an explicit device preference', () => {
    const next = aiPreferenceFromIndexChange(
      index({
        settings: {
          aiProvider: 'gemini',
          aiLiveProvider: 'gemini',
          aiLivePreferAi: false,
        },
      }),
    );
    expect(next?.preferAi).toBe(false);
  });

  it('keeps an explicit Gemini preference even without the legacy pin', () => {
    const next = aiPreferenceFromIndexChange(
      index({
        settings: {
          aiLivePreferAi: true,
        },
      }),
    );
    expect(next?.preferAi).toBe(true);
  });

  it('resets to device when the stored index is removed', () => {
    expect(aiPreferenceFromIndexChange(index(undefined))).toEqual({
      preferAi: false,
      tinyasr: false,
    });
  });

  it('does not invent a preference from a malformed index', () => {
    expect(aiPreferenceFromIndexChange(index({ settings: {} }))).toEqual({
      preferAi: false,
      tinyasr: false,
    });
  });

  it('reads the optional TinyASR switch beside the Gemini preference', () => {
    expect(
      aiPreferenceFromIndexChange(
        index({ settings: { aiLivePreferAi: false, aiLiveTinyasr: true } }),
      ),
    ).toEqual({ preferAi: false, tinyasr: true });
    expect(
      aiPreferenceFromIndexChange(
        index({ settings: { aiLiveTinyasr: 'yes' } }),
      ),
    ).toEqual({ preferAi: false, tinyasr: false });
  });
});
