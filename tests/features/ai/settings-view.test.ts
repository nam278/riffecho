import { describe, expect, it } from 'vitest';

import {
  aiSettingsView,
  liveTranscriptionSettingsView,
  resolveAiSelection,
  ttsModelOptions,
  type LiveTranscriptionSettingsInput,
} from '@/features/ai/settings-view';
import type { AiModel } from '@/lib/ai';

function model(overrides: Partial<AiModel> = {}): AiModel {
  return {
    id: 'deepseek-v4.1-flash',
    name: 'DeepSeek V4.1 Flash',
    providerId: 'opencode-go',
    efforts: ['low', 'high', 'max'],
    baseUrl: 'https://opencode.ai/inference/go/openai/v1',
    inputPrice: 0.15,
    outputPrice: 0.6,
    ...overrides,
  };
}

const MODELS = [
  model(),
  model({ id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro', efforts: ['high', 'max'] }),
  model({ id: 'plain-model', name: 'Plain', efforts: [] }),
];

function liveInput(
  overrides: Partial<LiveTranscriptionSettingsInput> = {},
): LiveTranscriptionSettingsInput {
  return {
    aiProvider: 'gemini',
    aiLiveProvider: 'selected',
    aiLiveModel: 'gemini-3.5-transcribe-live',
    liveKeyConfigured: true,
    ...overrides,
  };
}

describe('resolveAiSelection', () => {
  it('picks the default model and effort when none is saved', () => {
    expect(
      resolveAiSelection({ models: MODELS, modelId: '', effort: '' }),
    ).toEqual({ modelId: 'deepseek-v4.1-flash', effort: 'low' });
  });

  it('keeps a saved model and supported effort', () => {
    expect(
      resolveAiSelection({
        models: MODELS,
        modelId: 'deepseek-v4-pro',
        effort: 'max',
      }),
    ).toEqual({ modelId: 'deepseek-v4-pro', effort: 'max' });
  });

  it('moves to the first supported effort when the saved one is gone', () => {
    expect(
      resolveAiSelection({
        models: MODELS,
        modelId: 'deepseek-v4-pro',
        effort: 'low',
      }),
    ).toEqual({ modelId: 'deepseek-v4-pro', effort: 'high' });
  });

  it('does not silently choose off when the saved low is gone', () => {
    const pro = model({
      id: 'deepseek-v4-pro',
      efforts: ['none', 'high', 'max'],
    });
    expect(
      resolveAiSelection({
        models: [pro],
        modelId: 'deepseek-v4-pro',
        effort: 'low',
      }),
    ).toEqual({ modelId: 'deepseek-v4-pro', effort: 'high' });
  });

  it('clears effort for models without reasoning', () => {
    expect(
      resolveAiSelection({
        models: MODELS,
        modelId: 'plain-model',
        effort: 'low',
      }),
    ).toEqual({ modelId: 'plain-model', effort: '' });
  });

  it('keeps a manual model ID when the catalog is empty', () => {
    expect(
      resolveAiSelection({
        models: [],
        modelId: '  custom-model  ',
        effort: 'low',
      }),
    ).toEqual({ modelId: 'custom-model', effort: '' });
  });

  it('drops a stale model when the catalog no longer lists it', () => {
    expect(
      resolveAiSelection({
        models: MODELS,
        modelId: 'custom-model',
        effort: 'low',
      }),
    ).toEqual({ modelId: 'deepseek-v4.1-flash', effort: 'low' });
  });

  it('uses the provider default model when one is supplied', () => {
    expect(
      resolveAiSelection({
        models: MODELS,
        modelId: '',
        effort: '',
        defaultModelId: 'deepseek-v4-pro',
      }),
    ).toEqual({ modelId: 'deepseek-v4-pro', effort: 'high' });
  });

  it('falls back to the first catalog model when the default is missing', () => {
    const fallback = model({
      id: 'another-model',
      efforts: ['high'],
    });
    expect(
      resolveAiSelection({ models: [fallback], modelId: '', effort: '' }),
    ).toEqual({ modelId: 'another-model', effort: 'high' });
  });
});

describe('aiSettingsView', () => {
  it('hides catalog, usage and effort for the manual provider', () => {
    expect(
      aiSettingsView({
        isManual: true,
        hasUsage: false,
        supportsTts: false,
        modelsStatus: 'ready',
        modelCount: 0,
        effortCount: 0,
        live: liveInput({
          aiProvider: 'manual',
          aiLiveProvider: 'selected',
        }),
      }),
    ).toEqual({
      showCatalog: false,
      showModelIdInput: false,
      showUsage: false,
      showEffort: false,
      showTts: false,
      showLive: true,
      liveModelEnabled: false,
      liveModelId: 'gemini-3.5-transcribe-live',
      liveHint:
        'Tự cấu hình (OpenAI-compatible) không có nghe trực tiếp; chọn Google Gemini ở Provider nghe trực tiếp để dùng.',
    });
  });

  it('shows the catalog and usage for OpenCode with models', () => {
    expect(
      aiSettingsView({
        isManual: false,
        hasUsage: true,
        supportsTts: false,
        modelsStatus: 'ready',
        modelCount: 3,
        effortCount: 4,
        live: liveInput({ aiProvider: 'opencode-go' }),
      }),
    ).toEqual({
      showCatalog: true,
      showModelIdInput: false,
      showUsage: true,
      showEffort: true,
      showTts: false,
      showLive: true,
      liveModelEnabled: false,
      liveModelId: 'gemini-3.5-transcribe-live',
      liveHint:
        'OpenCode Go không có nghe trực tiếp; chọn Google Gemini ở Provider nghe trực tiếp để dùng.',
    });
  });

  it('hides usage for Gemini but keeps the catalog and effort', () => {
    expect(
      aiSettingsView({
        isManual: false,
        hasUsage: false,
        supportsTts: true,
        modelsStatus: 'ready',
        modelCount: 3,
        effortCount: 3,
        live: liveInput(),
      }),
    ).toEqual({
      showCatalog: true,
      showModelIdInput: false,
      showUsage: false,
      showEffort: true,
      showTts: true,
      showLive: true,
      liveModelEnabled: true,
      liveModelId: 'gemini-3.5-transcribe-live',
      liveHint: 'Nghe trực tiếp bằng Google Gemini.',
    });
  });

  it('shows the Google TTS controls only for a TTS-capable provider', () => {
    const base = {
      isManual: false,
      hasUsage: false,
      modelsStatus: 'ready' as const,
      modelCount: 3,
      effortCount: 3,
      live: liveInput(),
    };
    expect(aiSettingsView({ ...base, supportsTts: true }).showTts).toBe(true);
    expect(aiSettingsView({ ...base, supportsTts: false }).showTts).toBe(false);
    expect(
      aiSettingsView({
        ...base,
        isManual: true,
        supportsTts: false,
      }).showTts,
    ).toBe(false);
  });

  it('offers a manual model ID when the catalog is empty or failed', () => {
    for (const modelsStatus of ['ready', 'error'] as const) {
      expect(
        aiSettingsView({
          isManual: false,
          hasUsage: false,
          supportsTts: false,
          modelsStatus,
          modelCount: 0,
          effortCount: 0,
          live: liveInput(),
        }),
      ).toMatchObject({ showModelIdInput: true, showCatalog: true });
    }
  });
});

describe('liveTranscriptionSettingsView', () => {
  it('follows a Gemini main provider when selected', () => {
    expect(liveTranscriptionSettingsView(liveInput())).toEqual({
      modelId: 'gemini-3.5-transcribe-live',
      modelEnabled: true,
      hint: 'Nghe trực tiếp bằng Google Gemini.',
    });
  });

  it('marks selected live unavailable for an unsupported main provider', () => {
    const view = liveTranscriptionSettingsView(
      liveInput({ aiProvider: 'opencode-go' }),
    );

    expect(view).toMatchObject({
      modelEnabled: false,
    });
    expect(view.hint).toContain('OpenCode Go không có nghe trực tiếp');
    expect(view.hint).toContain('Google Gemini');
  });

  it('pins Gemini even when the main provider cannot listen', () => {
    const view = liveTranscriptionSettingsView(
      liveInput({ aiProvider: 'opencode-go', aiLiveProvider: 'gemini' }),
    );

    expect(view).toMatchObject({
      modelEnabled: true,
      hint: 'Nghe trực tiếp bằng Google Gemini.',
    });
  });

  it('asks for the Gemini key through the main provider list', () => {
    const view = liveTranscriptionSettingsView(
      liveInput({
        aiProvider: 'opencode-go',
        aiLiveProvider: 'gemini',
        liveKeyConfigured: false,
      }),
    );

    expect(view.modelEnabled).toBe(true);
    expect(view.hint).toContain('chưa có API key');
    expect(view.hint).toContain('Provider AI');
    expect(view.hint).toContain('chọn Google Gemini');
  });

  it('points at the key field when live and main resolve to the same provider', () => {
    for (const aiLiveProvider of ['selected', 'gemini'] as const) {
      const view = liveTranscriptionSettingsView(
        liveInput({
          aiProvider: 'gemini',
          aiLiveProvider,
          liveKeyConfigured: false,
        }),
      );

      expect(view.modelEnabled).toBe(true);
      expect(view.hint).toContain('nhập key Google Gemini ở trên');
      expect(view.hint).not.toContain('chọn Google Gemini ở Provider AI');
    }
  });

  it('treats an unknown provider as selected and a stale model as the default', () => {
    const view = liveTranscriptionSettingsView(
      liveInput({
        aiProvider: 'opencode-go',
        aiLiveProvider: 'future-live',
        aiLiveModel: 'retired-live-model',
      }),
    );

    expect(view).toMatchObject({
      modelEnabled: false,
      modelId: 'gemini-3.5-transcribe-live',
    });
    expect(view.hint).toContain('OpenCode Go không có nghe trực tiếp');
  });
});

describe('aiSettingsView live flags', () => {
  const base = {
    isManual: false,
    hasUsage: false,
    supportsTts: false,
    modelsStatus: 'ready' as const,
    modelCount: 3,
    effortCount: 3,
  };

  it('shows the live controls disabled when selected follows an unsupported provider', () => {
    const view = aiSettingsView({
      ...base,
      live: liveInput({ aiProvider: 'opencode-go' }),
    });

    expect(view.showLive).toBe(true);
    expect(view.liveModelEnabled).toBe(false);
  });

  it('keeps the live controls enabled when Gemini is pinned', () => {
    const view = aiSettingsView({
      ...base,
      live: liveInput({
        aiProvider: 'opencode-go',
        aiLiveProvider: 'gemini',
      }),
    });

    expect(view.showLive).toBe(true);
    expect(view.liveModelEnabled).toBe(true);
  });

  it('resolves a stale live model in the settings flags', () => {
    const view = aiSettingsView({
      ...base,
      live: liveInput({ aiLiveModel: 'retired-live-model' }),
    });

    expect(view.liveModelId).toBe('gemini-3.5-transcribe-live');
  });
});

describe('ttsModelOptions', () => {
  it('lists both TTS models with the default visibly marked', () => {
    const options = ttsModelOptions();

    expect(options.map((option) => option.value)).toEqual([
      'gemini-3.8-flash-lite-tts',
      'gemini-3.8-flash-tts',
    ]);
    expect(options[0]).toMatchObject({
      value: 'gemini-3.8-flash-lite-tts',
      label: expect.stringContaining('Flash-Lite'),
      hint: expect.stringContaining('Mặc định'),
    });
    expect(options[1]?.hint).toContain('Chất lượng');
  });
});
