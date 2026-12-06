import { describe, expect, it } from 'vitest';

import {
  AI_PROVIDERS,
  DEFAULT_AI_PROVIDER_ID,
  GEMINI_DEFAULT_MODEL_ID,
  GEMINI_PROVIDER,
  MANUAL_AI_PROVIDER,
  OPENCODE_DEFAULT_MODEL_ID,
  OPENCODE_GO_PROVIDER,
  manualAiModel,
  manualAiRequestConfig,
  providerSupportsLiveTranscription,
  providerSupportsTts,
  resolveAiProvider,
} from '@/lib/ai';

describe('resolveAiProvider', () => {
  it('lists Gemini first as the default provider', () => {
    expect(AI_PROVIDERS.map((provider) => provider.id)).toEqual([
      'gemini',
      'opencode-go',
      'manual',
    ]);
    expect(DEFAULT_AI_PROVIDER_ID).toBe('gemini');
  });

  it('exposes Gemini through the OpenAI-compatible surface with a curated catalog', () => {
    expect(GEMINI_PROVIDER).toMatchObject({
      id: 'gemini',
      label: 'Google Gemini',
      defaultModelId: GEMINI_DEFAULT_MODEL_ID,
      chatBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
      modelsUrl:
        'https://generativelanguage.googleapis.com/v1beta/openai/models',
      requiresKey: true,
    });
    expect(GEMINI_PROVIDER.usageUrl).toBeUndefined();
    expect(GEMINI_PROVIDER.sessionHeader).toBeUndefined();
    expect(GEMINI_PROVIDER.staticModels?.map((model) => model.id)).toEqual([
      'gemini-3.5-flash-lite',
      'gemini-3.8-flash',
      'gemini-4-hydrogen',
    ]);
    expect(
      GEMINI_PROVIDER.staticModels?.every(
        (model) =>
          model.efforts.includes('low') && !model.efforts.includes('none'),
      ),
    ).toBe(true);
  });

  it('keeps DeepSeek as the OpenCode catalog default', () => {
    expect(OPENCODE_GO_PROVIDER.defaultModelId).toBe(
      OPENCODE_DEFAULT_MODEL_ID,
    );
    expect(OPENCODE_DEFAULT_MODEL_ID).toBe('deepseek-v4.1-flash');
  });

  it('declares live transcription and native TTS only on the Gemini preset', () => {
    expect(GEMINI_PROVIDER.liveTranscription).toBe('gemini-live');
    expect(GEMINI_PROVIDER.tts).toBe('gemini-native');

    expect(OPENCODE_GO_PROVIDER.liveTranscription).toBeUndefined();
    expect(OPENCODE_GO_PROVIDER.tts).toBeUndefined();
    expect(MANUAL_AI_PROVIDER.liveTranscription).toBeUndefined();
    expect(MANUAL_AI_PROVIDER.tts).toBeUndefined();
  });

  it('gates live transcription on the declared transport, not a provider id', () => {
    expect(providerSupportsLiveTranscription(GEMINI_PROVIDER)).toBe(true);
    expect(providerSupportsLiveTranscription(OPENCODE_GO_PROVIDER)).toBe(false);
    expect(providerSupportsLiveTranscription(MANUAL_AI_PROVIDER)).toBe(false);
    expect(
      providerSupportsLiveTranscription({
        ...GEMINI_PROVIDER,
        liveTranscription: undefined,
      }),
    ).toBe(false);

    expect(providerSupportsTts(GEMINI_PROVIDER)).toBe(true);
    expect(providerSupportsTts(OPENCODE_GO_PROVIDER)).toBe(false);
    expect(providerSupportsTts(MANUAL_AI_PROVIDER)).toBe(false);
    expect(
      providerSupportsTts({ ...GEMINI_PROVIDER, tts: undefined }),
    ).toBe(false);
  });

  it('resolves the Gemini preset from settings', () => {
    expect(resolveAiProvider({ aiProvider: 'gemini' })).toMatchObject({
      id: GEMINI_PROVIDER.id,
      label: GEMINI_PROVIDER.label,
    });
  });

  it('injects the saved manual base URL', () => {
    const provider = resolveAiProvider({
      aiProvider: 'manual',
      aiManualBaseUrl: '  https://api.example.com/v1  ',
    });

    expect(provider).toMatchObject({
      id: MANUAL_AI_PROVIDER.id,
      label: 'Tự cấu hình (OpenAI-compatible)',
      chatBaseUrl: 'https://api.example.com/v1',
      requiresKey: false,
    });
    expect(provider.usageUrl).toBeUndefined();
  });

  it('has no base URL until the learner saves one', () => {
    expect(resolveAiProvider({ aiProvider: 'manual' }).chatBaseUrl).toBe('');
  });

  it('falls back to Gemini for a stale provider id', () => {
    expect(resolveAiProvider({ aiProvider: 'retired' }).id).toBe(
      GEMINI_PROVIDER.id,
    );
  });

  it('builds a manual request with an optional key and no effort', () => {
    const provider = resolveAiProvider({
      aiProvider: 'manual',
      aiManualBaseUrl: 'https://api.example.com/v1',
    });

    expect(manualAiRequestConfig(provider, ' local-model ', '')).toMatchObject({
      provider: { chatBaseUrl: 'https://api.example.com/v1' },
      model: { id: 'local-model', efforts: [] },
      effort: '',
      apiKey: '',
    });
    expect(manualAiRequestConfig(provider, 'local-model', ' key ')).toMatchObject({
      apiKey: ' key ',
    });
  });

  it('refuses a manual request without an endpoint or model', () => {
    const provider = resolveAiProvider({ aiProvider: 'manual' });
    expect(manualAiRequestConfig(provider, 'model', null)).toBeNull();
    expect(
      manualAiRequestConfig(
        resolveAiProvider({
          aiProvider: 'manual',
          aiManualBaseUrl: 'https://api.example.com/v1',
        }),
        '   ',
        null,
      ),
    ).toBeNull();
    expect(
      manualAiRequestConfig(OPENCODE_GO_PROVIDER, 'model', null),
    ).toBeNull();
  });

  it('builds a manual model with no effort capability', () => {
    const provider = resolveAiProvider({
      aiProvider: 'manual',
      aiManualBaseUrl: 'http://localhost:1234/v1',
    });
    const model = manualAiModel(provider, 'local-model');

    expect(model).toMatchObject({
      id: 'local-model',
      providerId: 'manual',
      efforts: [],
      baseUrl: 'http://localhost:1234/v1',
    });
  });
});
