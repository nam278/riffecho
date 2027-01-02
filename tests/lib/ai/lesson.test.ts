import { describe, expect, it, vi } from 'vitest';

import {
  aiLessonProviderPatch,
  isAiLessonConfigured,
  lessonResetForAiProvider,
  loadAiLessonConfig,
  resolveAiLessonConfig,
  resolveAiLessonProvider,
  resolveAiLessonSelection,
  type AiLessonSettings,
  type AiModel,
} from '@/lib/ai';

const settings = (patch: Partial<AiLessonSettings> = {}): AiLessonSettings => ({
  aiProvider: 'gemini',
  aiModel: 'gemini-3.5-flash-lite',
  aiManualBaseUrl: 'https://api.example.com/v1',
  aiLessonProvider: '',
  aiLessonModel: '',
  aiLessonEffort: '',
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

const picked = (patch: Partial<AiLessonSettings>, models: AiModel[] = []) => {
  const selection = resolveAiLessonSelection(settings(patch), models);
  return selection && [selection.model.id, selection.effort];
};

describe('the lesson provider', () => {
  it('is the AI tab’s unless one is pinned', () => {
    expect(resolveAiLessonProvider(settings()).id).toBe('gemini');
    expect(
      resolveAiLessonProvider(settings({ aiProvider: 'opencode-go' })).id,
    ).toBe('opencode-go');
    expect(
      resolveAiLessonProvider(settings({ aiLessonProvider: 'opencode-go' })).id,
    ).toBe('opencode-go');
    expect(
      resolveAiLessonProvider(settings({ aiLessonProvider: 'retired' })).id,
    ).toBe('gemini');
  });

  it('uses the shared base URL for a manual endpoint', () => {
    expect(
      resolveAiLessonProvider(settings({ aiLessonProvider: 'manual' }))
        .chatBaseUrl,
    ).toBe('https://api.example.com/v1');
  });
});

describe('the lesson model and thinking level', () => {
  it('start at the provider’s suggestion, not at the translation model', () => {
    expect(picked({})).toEqual(['gemini-3.5-flash-lite', 'high']);
  });

  it('keep what the learner chose', () => {
    expect(
      picked({ aiLessonModel: 'gemini-4-hydrogen', aiLessonEffort: 'low' }),
    ).toEqual(['gemini-4-hydrogen', 'low']);
  });

  it('drop a model or level the provider does not list', () => {
    expect(
      picked({ aiLessonModel: 'gone-model', aiLessonEffort: 'max' }),
    ).toEqual(['gemini-3.5-flash-lite', 'high']);
  });

  it('use the default model of a provider with no suggestion', () => {
    expect(
      picked({ aiProvider: 'opencode-go' }, [
        model('glm-5.3', ['low', 'high', 'max']),
        model('deepseek-v4.1-flash', ['none', 'low', 'high', 'max']),
      ]),
    ).toEqual(['deepseek-v4.1-flash', 'high']);
  });

  it.each([
    [['none', 'low', 'max'], 'max'],
    [['low', 'medium'], 'medium'],
    [['none'], ''],
    [[], ''],
  ])('think as hard as %j allows', (efforts, expected) => {
    expect(
      picked({ aiProvider: 'opencode-go', aiLessonModel: 'x' }, [
        model('x', efforts),
      ]),
    ).toEqual(['x', expected]);
  });

  it('keep a typed model while the fetched catalog is unavailable', () => {
    expect(
      picked({ aiProvider: 'opencode-go', aiLessonModel: 'glm-5.3' }),
    ).toEqual(['glm-5.3', '']);
  });

  it('take the manual endpoint’s own Model ID, else the shared one', () => {
    const manual = { aiProvider: 'manual', aiModel: 'shared-model' };
    expect(picked(manual)).toEqual(['shared-model', '']);
    expect(
      picked({ ...manual, aiLessonModel: 'big-model', aiLessonEffort: 'high' }),
    ).toEqual(['big-model', '']);
  });

  it('never send another provider’s model ID to a manual endpoint', () => {
    expect(picked({ aiLessonProvider: 'manual' })).toBeNull();
    expect(
      picked({ aiLessonProvider: 'manual', aiLessonModel: 'big-model' }),
    ).toEqual(['big-model', '']);
  });
});

describe('the lesson config', () => {
  it('needs the lesson provider’s key', () => {
    expect(isAiLessonConfigured(settings(), null)).toBe(false);
    expect(resolveAiLessonConfig(settings(), [], null)).toBeNull();
    expect(isAiLessonConfigured(settings(), 'key')).toBe(true);
    expect(
      isAiLessonConfigured(
        settings({ aiLessonProvider: 'manual', aiLessonModel: 'm' }),
        null,
      ),
    ).toBe(true);
  });

  it('names the provider for the disclosure line and the saved lesson', () => {
    expect(resolveAiLessonConfig(settings(), [], 'key')).toMatchObject({
      providerLabel: 'Google Gemini',
      apiKey: 'key',
      effort: 'high',
      model: { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite' },
    });
  });

  it('reads only the lesson provider’s key and catalog', async () => {
    const getAiKey = vi.fn(async (id: string) => `${id}-key`);
    const fetchImpl = vi.fn(
      async (_url: RequestInfo | URL) =>
        new Response(
          JSON.stringify({
            data: [{ id: 'deepseek-v4.1-flash', type: 'chat' }],
          }),
        ),
    );

    const config = await loadAiLessonConfig({
      settings: settings({ aiLessonProvider: 'opencode-go' }),
      getAiKey,
      fetchImpl,
      sessionId: 's1',
    });

    expect(getAiKey.mock.calls).toEqual([['opencode-go']]);
    expect(String(fetchImpl.mock.calls[0]![0])).toContain('opencode.ai');
    expect(config).toMatchObject({
      apiKey: 'opencode-go-key',
      sessionId: 's1',
      model: { id: 'deepseek-v4.1-flash' },
    });
  });

  it('asks for no catalog without a key, or for a static or manual one', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}'));
    const load = (patch: Partial<AiLessonSettings>, key: string | null) =>
      loadAiLessonConfig({
        settings: settings(patch),
        getAiKey: async () => key,
        fetchImpl,
      });

    expect(await load({ aiLessonProvider: 'opencode-go' }, null)).toBeNull();
    expect(await load({}, 'key')).not.toBeNull();
    expect(
      await load({ aiLessonProvider: 'manual', aiLessonModel: 'm' }, null),
    ).not.toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('treats a failed key read as no key', async () => {
    expect(
      await loadAiLessonConfig({
        settings: settings(),
        getAiKey: async () => {
          throw new Error('keychain locked');
        },
        fetchImpl: async () => new Response('{}'),
      }),
    ).toBeNull();
  });
});

describe('changing a provider', () => {
  const reset = { aiLessonModel: '', aiLessonEffort: '' };

  it('on the AI tab resets a lesson that follows it', () => {
    expect(lessonResetForAiProvider({ aiLessonProvider: '' })).toEqual(reset);
  });

  it('on the AI tab leaves a pinned lesson alone', () => {
    expect(lessonResetForAiProvider({ aiLessonProvider: 'gemini' })).toEqual({});
  });

  it('of the lesson resets its model and level', () => {
    expect(aiLessonProviderPatch('opencode-go')).toEqual({
      aiLessonProvider: 'opencode-go',
      ...reset,
    });
  });
});
