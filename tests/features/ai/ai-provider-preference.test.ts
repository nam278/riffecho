import { describe, expect, it } from 'vitest';

import { aiPreferenceFromIndexChange } from '@/features/ai/hooks/useAiProviderPreference';

function index(newValue: unknown) {
  return { newValue };
}

describe('aiPreferenceFromIndexChange', () => {
  it('ignores unrelated storage writes instead of resetting the engine', () => {
    expect(aiPreferenceFromIndexChange(undefined)).toBeNull();
  });

  it('reads the pinned-Gemini preference from a raw stored index', () => {
    const next = aiPreferenceFromIndexChange(
      index({
        settings: {
          aiProvider: 'gemini',
          aiLiveProvider: 'gemini',
        },
      }),
    );
    expect(next?.provider?.id).toBe('gemini');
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
    expect(next?.provider?.id).toBe('gemini');
    expect(next?.preferAi).toBe(false);
  });

  it('resets to device when the stored index is removed', () => {
    expect(aiPreferenceFromIndexChange(index(undefined))).toEqual({
      provider: null,
      preferAi: false,
    });
  });

  it('does not invent a provider from a malformed index', () => {
    expect(aiPreferenceFromIndexChange(index({ settings: {} }))).toEqual({
      provider: null,
      preferAi: false,
    });
  });
});
