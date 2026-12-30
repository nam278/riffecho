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
  usageMeterCopy,
  usageMeterLabel,
  usageResetCopy,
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
  it('manual providers get neither catalog, usage nor effort controls', () => {
    expect(
      aiSettingsView({
        isManual: true,
        hasUsage: false,
        modelsStatus: 'ready',
        modelCount: 0,
        effortCount: 3,
      }),
    ).toEqual({
      showCatalog: false,
      showModelIdInput: false,
      showUsage: false,
      showEffort: false,
    });
  });

  it('shows the usage card for OpenCode with models', () => {
    expect(
      aiSettingsView({
        isManual: false,
        hasUsage: true,
        modelsStatus: 'ready',
        modelCount: 3,
        effortCount: 4,
      }),
    ).toEqual({
      showCatalog: true,
      showModelIdInput: false,
      showUsage: true,
      showEffort: true,
    });
  });

  it('hides usage for Gemini but keeps the catalog and effort', () => {
    expect(
      aiSettingsView({
        isManual: false,
        hasUsage: false,
        modelsStatus: 'ready',
        modelCount: 3,
        effortCount: 3,
      }),
    ).toEqual({
      showCatalog: true,
      showModelIdInput: false,
      showUsage: false,
      showEffort: true,
    });
  });

  it('failed or empty catalogs offer the manual ID input', () => {
    const base = {
      isManual: false,
      hasUsage: false,
      modelCount: 0,
      effortCount: 0,
    };
    expect(aiSettingsView({ ...base, modelsStatus: 'error' }).showModelIdInput).toBe(true);
    expect(aiSettingsView({ ...base, modelsStatus: 'ready' }).showModelIdInput).toBe(true);
    expect(aiSettingsView({ ...base, modelsStatus: 'loading' }).showModelIdInput).toBe(false);
    expect(
      aiSettingsView({ ...base, modelsStatus: 'ready', modelCount: 2, effortCount: 2 }),
    ).toEqual({
      showCatalog: true,
      showModelIdInput: false,
      showUsage: false,
      showEffort: true,
    });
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

  it('labels the Go usage windows and reset countdowns like the extension', () => {
    const now = Date.parse('2026-12-30T00:00:00Z');
    expect(usageMeterLabel('rolling')).toBe('5 giờ');
    expect(usageMeterLabel('weekly')).toBe('Tuần');
    expect(usageMeterLabel('monthly')).toBe('Tháng');

    const inMinutes = new Date(now + 30 * 60_000).toISOString();
    const inHours = new Date(now + 3 * 60 * 60_000).toISOString();
    const inDays = new Date(now + 2 * 24 * 60 * 60_000).toISOString();
    expect(usageResetCopy(inMinutes, now)).toBe('Đặt lại sau 30 phút');
    expect(usageResetCopy(inHours, now)).toBe('Đặt lại sau 3 giờ');
    expect(usageResetCopy(inDays, now)).toBe('Đặt lại sau 2 ngày');
    expect(usageResetCopy(new Date(now - 1).toISOString(), now)).toBe(
      'Sắp đặt lại',
    );
    expect(usageResetCopy('not-a-date', now)).toBeNull();
    expect(usageResetCopy(null, now)).toBeNull();
  });

  it('formats usage meters with percent and status', () => {
    expect(
      usageMeterCopy({
        percent: 40,
        resetsAt: new Date(Date.now() + 30 * 60_000).toISOString(),
        status: 'ok',
      }),
    ).toMatch(/^40% · Đặt lại sau \d+ phút$/);
    expect(
      usageMeterCopy({ percent: 100, resetsAt: null, status: 'rate-limited' }),
    ).toBe('100%');
  });
});
