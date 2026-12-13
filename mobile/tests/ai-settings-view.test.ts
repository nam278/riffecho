import { describe, expect, it } from 'vitest';

import {
  GEMINI_PROVIDER,
  OPENCODE_GO_PROVIDER,
  staticAiModel,
  type AiModel,
} from '@riff/lib/ai';

import {
  aiModelPrice,
  aiSettingsView,
  effortLabel,
  manualEndpointErrorCopy,
  pickEffortFor,
  resolveAiSelection,
} from '@/state/ai-settings-view';

const geminiModels = (GEMINI_PROVIDER.staticModels ?? []).map((model) =>
  staticAiModel(GEMINI_PROVIDER, model),
);

const opencodeModel: AiModel = {
  id: 'deepseek-v4.1-flash',
  name: 'DeepSeek V4.1 Flash',
  providerId: 'opencode-go',
  efforts: ['none', 'low', 'high', 'max'],
  baseUrl: OPENCODE_GO_PROVIDER.chatBaseUrl,
  inputPrice: null,
  outputPrice: null,
};

describe('resolveAiSelection', () => {
  it('keeps a saved catalog model and a supported effort', () => {
    expect(
      resolveAiSelection({
        models: geminiModels,
        modelId: 'gemini-3.8-flash',
        effort: 'high',
      }),
    ).toEqual({ modelId: 'gemini-3.8-flash', effort: 'high' });
  });

  it('falls back to the provider default for a stale id in a non-empty catalog', () => {
    expect(
      resolveAiSelection({
        models: geminiModels,
        modelId: 'model-cua-provider-khac',
        effort: 'low',
        defaultModelId: 'gemini-3.5-flash-lite',
      }),
    ).toEqual({ modelId: 'gemini-3.5-flash-lite', effort: 'low' });
  });

  it('empty saved id follows the catalog default', () => {
    const selection = resolveAiSelection({
      models: geminiModels,
      modelId: '',
      effort: 'cao-lạ',
      defaultModelId: 'gemini-3.8-flash',
    });
    expect(selection.modelId).toBe('gemini-3.8-flash');
    expect(selection.effort).toBe('low');
  });

  it('keeps a hand-typed id only when the catalog is empty, clearing effort', () => {
    expect(
      resolveAiSelection({ models: [], modelId: 'model-tu-go', effort: 'low' }),
    ).toEqual({ modelId: 'model-tu-go', effort: '' });
  });
});

describe('pickEffortFor', () => {
  it('keeps supported effort, else prefers low, never silent none', () => {
    expect(pickEffortFor(opencodeModel, 'max')).toBe('max');
    expect(pickEffortFor(opencodeModel, 'medium')).toBe('low');
    expect(pickEffortFor(null, 'low')).toBe('');
    expect(pickEffortFor({ ...opencodeModel, efforts: [] }, 'low')).toBe('');
  });
});

describe('aiSettingsView', () => {
  it('manual providers get neither catalog nor effort controls', () => {
    expect(
      aiSettingsView({
        isManual: true,
        modelsStatus: 'ready',
        modelCount: 0,
        effortCount: 3,
      }),
    ).toEqual({ showCatalog: false, showModelIdInput: false, showEffort: false });
  });

  it('failed or empty catalogs offer the manual ID input', () => {
    const base = { isManual: false, modelCount: 0, effortCount: 0 };
    expect(aiSettingsView({ ...base, modelsStatus: 'error' }).showModelIdInput).toBe(true);
    expect(aiSettingsView({ ...base, modelsStatus: 'ready' }).showModelIdInput).toBe(true);
    expect(aiSettingsView({ ...base, modelsStatus: 'loading' }).showModelIdInput).toBe(false);
    expect(
      aiSettingsView({ ...base, modelsStatus: 'ready', modelCount: 2, effortCount: 2 }),
    ).toEqual({ showCatalog: true, showModelIdInput: false, showEffort: true });
  });
});

describe('copy helpers', () => {
  it('effort labels match the extension', () => {
    expect(effortLabel('none')).toBe('Tắt');
    expect(effortLabel('low')).toBe('Thấp');
    expect(effortLabel('max')).toBe('Tối đa');
    expect(effortLabel('weird')).toBe('weird');
  });

  it('price copy degrades to chưa rõ giá', () => {
    expect(aiModelPrice(opencodeModel)).toBe('Chưa rõ giá');
    expect(
      aiModelPrice({ ...opencodeModel, inputPrice: 0.5, outputPrice: 1.5 }),
    ).toBe('vào $0.5 · ra $1.5 / 1M token');
  });

  it('manual endpoint errors are actionable; null stays null', () => {
    expect(manualEndpointErrorCopy('insecure')).toContain('HTTPS');
    expect(manualEndpointErrorCopy('credentials')).toContain('API key');
    expect(manualEndpointErrorCopy(null)).toBeNull();
  });
});
