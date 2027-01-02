import { describe, expect, it } from 'vitest';

import {
  externalSubtitleAiSignature,
  externalSubtitleEffortChoices,
  externalSubtitleResetForAiProvider,
  isAiExternalSubtitleConfigured,
  resolveAiExternalSubtitleConfig,
  resolveAiExternalSubtitleProvider,
  resolveAiExternalSubtitleSelection,
  type AiExternalSubtitleSettings,
  type AiModel,
} from '@/lib/ai';

const settings = (
  patch: Partial<AiExternalSubtitleSettings> = {},
): AiExternalSubtitleSettings => ({
  aiProvider: 'gemini',
  aiModel: 'gemini-3.5-flash-lite',
  aiManualBaseUrl: 'https://api.example.com/v1',
  aiExternalSubtitleProvider: '',
  aiExternalSubtitleModel: '',
  aiExternalSubtitleEffort: '',
  ...patch,
});

const model = (id: string, efforts: string[]): AiModel => ({
  id,
  name: id,
  providerId: 'opencode-go',
  efforts,
  baseUrl: 'https://opencode.ai/inference/go/openai/v1',
  inputPrice: null,
  outputPrice: null,
});

const picked = (
  patch: Partial<AiExternalSubtitleSettings>,
  models: AiModel[] = [],
) => {
  const selection = resolveAiExternalSubtitleSelection(settings(patch), models);
  return selection && [selection.model.id, selection.effort];
};

describe('the external subtitle translation provider', () => {
  it('follows the AI tab unless one is pinned independently', () => {
    expect(resolveAiExternalSubtitleProvider(settings()).id).toBe('gemini');
    expect(
      resolveAiExternalSubtitleProvider(settings({ aiProvider: 'opencode-go' }))
        .id,
    ).toBe('opencode-go');
    expect(
      resolveAiExternalSubtitleProvider(
        settings({ aiExternalSubtitleProvider: 'opencode-go' }),
      ).id,
    ).toBe('opencode-go');
    expect(
      resolveAiExternalSubtitleProvider(
        settings({ aiExternalSubtitleProvider: 'retired' }),
      ).id,
    ).toBe('gemini');
  });

  it('uses the shared base URL for a manual endpoint', () => {
    expect(
      resolveAiExternalSubtitleProvider(
        settings({ aiExternalSubtitleProvider: 'manual' }),
      ).chatBaseUrl,
    ).toBe('https://api.example.com/v1');
  });
});

describe('the external subtitle model and thinking level', () => {
  it('start at the provider suggestion and the translation default effort (low)', () => {
    expect(
      picked({ aiModel: 'gemini-4-hydrogen', aiExternalSubtitleModel: '' }),
    ).toEqual(['gemini-3.5-flash-lite', 'low']);
  });

  it('defaults an empty effort to low even while following the AI tab provider', () => {
    expect(
      picked(
        {
          aiProvider: 'opencode-go',
          aiModel: 'glm-5.3',
          aiExternalSubtitleModel: '',
          aiExternalSubtitleEffort: '',
        },
        [
          model('glm-5.3', ['none', 'low', 'high', 'max']),
          model('deepseek-v4.1-flash', ['low', 'high', 'max']),
        ],
      ),
    ).toEqual(['deepseek-v4.1-flash', 'low']);
  });

  it('keep what the learner chose independently', () => {
    expect(
      picked({
        aiExternalSubtitleModel: 'gemini-4-hydrogen',
        aiExternalSubtitleEffort: 'high',
      }),
    ).toEqual(['gemini-4-hydrogen', 'high']);
  });

  it('drop a model or level the provider does not list', () => {
    expect(
      picked({
        aiExternalSubtitleModel: 'gone-model',
        aiExternalSubtitleEffort: 'max',
      }),
    ).toEqual(['gemini-3.5-flash-lite', 'low']);
  });

  it('use the default model of a provider without a static catalog', () => {
    expect(
      picked({ aiProvider: 'opencode-go' }, [
        model('glm-5.3', ['low', 'high', 'max']),
        model('deepseek-v4.1-flash', ['low', 'high', 'max']),
      ]),
    ).toEqual(['deepseek-v4.1-flash', 'low']);
  });

  it('falls back to the first thinking level when low is unavailable', () => {
    expect(
      picked(
        { aiProvider: 'opencode-go', aiExternalSubtitleModel: 'x' },
        [model('x', ['none', 'high', 'max'])],
      ),
    ).toEqual(['x', 'high']);
  });

  it.each([
    [['none', 'low', 'max'], 'low'],
    [['low', 'medium'], 'low'],
    [['none'], 'none'],
    [[], ''],
  ])('pick the default effort for %j as %s', (efforts, expected) => {
    expect(
      picked(
        { aiProvider: 'opencode-go', aiExternalSubtitleModel: 'x' },
        [model('x', efforts)],
      ),
    ).toEqual(['x', expected]);
  });

  it('keep a typed model while the fetched catalog is unavailable', () => {
    expect(
      picked({
        aiProvider: 'opencode-go',
        aiExternalSubtitleModel: 'glm-5.3',
      }),
    ).toEqual(['glm-5.3', '']);
  });

  it('take the manual endpoint’s own Model ID, else the shared one on a manual AI tab', () => {
    const manual = { aiProvider: 'manual', aiModel: 'shared-model' };
    expect(picked(manual)).toEqual(['shared-model', '']);
    expect(
      picked({
        ...manual,
        aiExternalSubtitleModel: 'big-model',
        aiExternalSubtitleEffort: 'high',
      }),
    ).toEqual(['big-model', '']);
  });

  it('never send another provider’s model ID to a manual endpoint', () => {
    expect(picked({ aiExternalSubtitleProvider: 'manual' })).toBeNull();
    expect(
      picked({
        aiExternalSubtitleProvider: 'manual',
        aiExternalSubtitleModel: 'big-model',
      }),
    ).toEqual(['big-model', '']);
  });

  it('offers effort choices only when the model has real levels', () => {
    expect(externalSubtitleEffortChoices(null)).toEqual([]);
    expect(
      externalSubtitleEffortChoices(model('none-only', ['none'])),
    ).toEqual([]);
    expect(externalSubtitleEffortChoices(model('empty', []))).toEqual([]);
    expect(
      externalSubtitleEffortChoices(
        model('deepseek', ['none', 'low', 'high', 'max']),
      ),
    ).toEqual(['none', 'low', 'high', 'max']);
  });
});

describe('the external subtitle config', () => {
  it('needs the external provider’s key, not the AI tab’s', () => {
    expect(isAiExternalSubtitleConfigured(settings(), null)).toBe(false);
    expect(resolveAiExternalSubtitleConfig(settings(), [], null)).toBeNull();
    expect(isAiExternalSubtitleConfigured(settings(), 'key')).toBe(true);
    expect(
      isAiExternalSubtitleConfigured(
        settings({
          aiExternalSubtitleProvider: 'manual',
          aiExternalSubtitleModel: 'm',
        }),
        null,
      ),
    ).toBe(true);
  });

  it('names the provider for copy and the api key for the request', () => {
    expect(resolveAiExternalSubtitleConfig(settings(), [], 'key')).toMatchObject(
      {
        providerLabel: 'Google Gemini',
        apiKey: 'key',
        effort: 'low',
        model: { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite' },
      },
    );
  });

  it('keeps a chosen effort when the model lists it', () => {
    expect(
      resolveAiExternalSubtitleConfig(
        settings({ aiExternalSubtitleEffort: 'high' }),
        [],
        'key',
      ),
    ).toMatchObject({ effort: 'high' });
  });
});

describe('changing providers and settings signatures', () => {
  const reset = { aiExternalSubtitleModel: '', aiExternalSubtitleEffort: '' };

  it('resets the external model and level when following the AI tab changes', () => {
    expect(
      externalSubtitleResetForAiProvider({ aiExternalSubtitleProvider: '' }),
    ).toEqual(reset);
    expect(
      externalSubtitleResetForAiProvider({
        aiExternalSubtitleProvider: 'gemini',
      }),
    ).toEqual({});
  });

  it('changes the signature when provider, model, effort, base URL or key changes', () => {
    const base = settings();
    const signature = externalSubtitleAiSignature(base, true);
    expect(externalSubtitleAiSignature(base, false)).not.toBe(signature);
    expect(
      externalSubtitleAiSignature(
        { ...base, aiProvider: 'opencode-go' },
        true,
      ),
    ).not.toBe(signature);
    expect(
      externalSubtitleAiSignature(
        { ...base, aiExternalSubtitleProvider: 'opencode-go' },
        true,
      ),
    ).not.toBe(signature);
    expect(
      externalSubtitleAiSignature(
        { ...base, aiExternalSubtitleModel: 'gemini-4-hydrogen' },
        true,
      ),
    ).not.toBe(signature);
    expect(
      externalSubtitleAiSignature(
        { ...base, aiExternalSubtitleEffort: 'low' },
        true,
      ),
    ).not.toBe(signature);
    // A base URL change only matters for the manual provider that uses it.
    expect(
      externalSubtitleAiSignature(
        { ...base, aiManualBaseUrl: 'https://other.example.com/v1' },
        true,
      ),
    ).toBe(signature);
    const manual = settings({
      aiExternalSubtitleProvider: 'manual',
      aiExternalSubtitleModel: 'local-model',
    });
    expect(
      externalSubtitleAiSignature(
        { ...manual, aiManualBaseUrl: 'https://other.example.com/v1' },
        true,
      ),
    ).not.toBe(externalSubtitleAiSignature(manual, true));
    // A stable fingerprint for the same effective config.
    expect(externalSubtitleAiSignature({ ...base }, true)).toBe(signature);
  });
});
