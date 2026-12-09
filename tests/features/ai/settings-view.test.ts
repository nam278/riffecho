import { describe, expect, it } from 'vitest';

import {
  aiSettingsView,
  liveTranscriptCardHint,
  liveTranscriptDisclosure,
  resolveAiSelection,
  speakingSettingsView,
  ttsModelOptions,
  type SpeakingSettingsInput,
} from '@/features/ai/settings-view';
import type { AiModel } from '@/lib/ai';
import { DEVICE_SPEECH_UNSUPPORTED_COPY } from '@/lib/device-speech';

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

function speakingInput(
  overrides: Partial<SpeakingSettingsInput> = {},
): SpeakingSettingsInput {
  return {
    preferAi: false,
    availability: 'available',
    installing: false,
    installSupported: true,
    installFailed: false,
    geminiKeyConfigured: false,
    geminiKeyReadFailed: false,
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
      }),
    ).toEqual({
      showCatalog: false,
      showModelIdInput: false,
      showUsage: false,
      showEffort: false,
      showTts: false,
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
      }),
    ).toEqual({
      showCatalog: true,
      showModelIdInput: false,
      showUsage: true,
      showEffort: true,
      showTts: false,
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
      }),
    ).toEqual({
      showCatalog: true,
      showModelIdInput: false,
      showUsage: false,
      showEffort: true,
      showTts: true,
    });
  });

  it('shows the Google TTS controls only for a TTS-capable provider', () => {
    const base = {
      isManual: false,
      hasUsage: false,
      modelsStatus: 'ready' as const,
      modelCount: 3,
      effortCount: 3,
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
        }),
      ).toMatchObject({ showModelIdInput: true, showCatalog: true });
    }
  });
});

describe('speakingSettingsView', () => {
  it('defaults to the on-device engine and keeps the live model hidden', () => {
    expect(speakingSettingsView(speakingInput())).toMatchObject({
      engine: 'device',
      showLiveModel: false,
      device: {
        status: 'available',
        label: 'Đã có gói tiếng Anh',
        showInstall: false,
        installDisabled: false,
      },
      gemini: {
        keyConfigured: false,
        keyReadFailed: false,
        showKeyAction: true,
      },
    });
  });

  it('explains that the device engine keeps audio on the machine', () => {
    const view = speakingSettingsView(speakingInput());

    expect(view.preferAiHint).toContain('âm thanh không rời máy');
    expect(view.preferAiHint).toContain('Google Gemini');
    expect(view.preferAiHint).toContain('key');
  });

  it('switches to Gemini and shows the live model when Ưu tiên AI is on', () => {
    expect(
      speakingSettingsView(speakingInput({ preferAi: true })),
    ).toMatchObject({
      engine: 'gemini',
      showLiveModel: true,
    });
  });

  it('offers the English pack download only from a click on a missing pack', () => {
    expect(
      speakingSettingsView(speakingInput({ availability: 'downloadable' }))
        .device,
    ).toMatchObject({
      status: 'downloadable',
      showInstall: true,
      installDisabled: false,
    });
    expect(
      speakingSettingsView(
        speakingInput({ availability: 'downloadable', installing: true }),
      ).device.installDisabled,
    ).toBe(true);
    expect(
      speakingSettingsView(
        speakingInput({ availability: 'downloadable', installSupported: false }),
      ).device.showInstall,
    ).toBe(false);
  });

  it('shows a checking state until the pack probe settles', () => {
    const device = speakingSettingsView(
      speakingInput({ availability: null }),
    ).device;

    expect(device).toMatchObject({
      status: null,
      label: 'Đang kiểm tra gói tiếng Anh…',
      showInstall: false,
      installDisabled: true,
      installError: null,
    });
  });

  it('keeps the install click and surfaces a failed download', () => {
    const device = speakingSettingsView(
      speakingInput({ availability: 'downloadable', installFailed: true }),
    ).device;

    expect(device.showInstall).toBe(true);
    expect(device.installDisabled).toBe(false);
    expect(device.installError).toBe(
      'Không tải được gói tiếng Anh; thử lại sau.',
    );
  });

  it('drops the failed install line once the pack is installed', () => {
    const device = speakingSettingsView(
      speakingInput({ availability: 'available', installFailed: true }),
    ).device;

    expect(device.installError).toBeNull();
    expect(speakingSettingsView(speakingInput()).device.installError).toBeNull();
  });

  it('never offers a download on an unsupported or ready engine', () => {
    for (const availability of ['available', 'downloading', 'unsupported'] as const) {
      expect(
        speakingSettingsView(speakingInput({ availability })).device.showInstall,
      ).toBe(false);
    }
  });

  it.each([
    ['available', 'Đã có gói tiếng Anh'],
    ['downloadable', 'Chưa tải gói tiếng Anh'],
    ['downloading', 'Đang tải gói tiếng Anh…'],
    ['unavailable', 'Chưa dùng được gói tiếng Anh'],
    ['unsupported', 'Chưa hỗ trợ trên máy'],
  ] as const)('labels the %s pack status', (availability, label) => {
    expect(
      speakingSettingsView(speakingInput({ availability })).device.label,
    ).toBe(label);
  });

  it('names the missing Google Gemini step at the AI tab', () => {
    const view = speakingSettingsView(speakingInput());

    expect(view.gemini.hint).toContain('chọn Google Gemini ở tab AI');
    expect(view.gemini.showKeyAction).toBe(true);
  });

  it('shows the stored Gemini key without asking again', () => {
    const view = speakingSettingsView(
      speakingInput({ geminiKeyConfigured: true }),
    );

    expect(view.gemini).toMatchObject({
      keyConfigured: true,
      keyReadFailed: false,
      showKeyAction: false,
    });
    expect(view.gemini.hint).toContain('Đã có key');
  });

  it('never claims a key exists when reading it failed', () => {
    const view = speakingSettingsView(
      speakingInput({ geminiKeyConfigured: false, geminiKeyReadFailed: true }),
    );

    expect(view.gemini).toMatchObject({
      keyConfigured: false,
      keyReadFailed: true,
      showKeyAction: false,
    });
    expect(view.gemini.hint).toContain('Không đọc được');
  });
});

describe('liveTranscriptDisclosure', () => {
  it('keeps the device disclosure on the machine', () => {
    const copy = liveTranscriptDisclosure('device');

    expect(copy).toContain('âm thanh chỉ ở trên máy');
    expect(copy).not.toContain('Google');
    expect(copy).toContain('không lưu âm thanh hay bản chép');
  });

  it('names Google Gemini only when the AI engine is chosen', () => {
    const copy = liveTranscriptDisclosure('gemini');

    expect(copy).toContain('Google Gemini');
    expect(copy).toContain('gửi trực tiếp');
    expect(copy).toContain('không lưu âm thanh hay bản chép');
  });
});

describe('liveTranscriptCardHint', () => {
  it('points a missing English pack at Settings → Nói', () => {
    expect(
      liveTranscriptCardHint({
        engine: 'device',
        supported: true,
        availability: 'downloadable',
      }),
    ).toBe('Máy nghe cần gói tiếng Anh — tải trong Cài đặt → Nói.');
  });

  it('explains an unsupported on-device engine', () => {
    expect(
      liveTranscriptCardHint({
        engine: 'device',
        supported: false,
        availability: null,
      }),
    ).toBe(DEVICE_SPEECH_UNSUPPORTED_COPY);
  });

  it('explains a pack download already in progress', () => {
    expect(
      liveTranscriptCardHint({
        engine: 'device',
        supported: true,
        availability: 'downloading',
      }),
    ).toBe('Đang tải gói tiếng Anh cho Máy nghe…');
  });

  it('points an unreadable pack status at Settings → Nói', () => {
    expect(
      liveTranscriptCardHint({
        engine: 'device',
        supported: true,
        availability: 'unavailable',
      }),
    ).toBe(
      'Chưa kiểm tra được gói tiếng Anh trên máy — mở Cài đặt → Nói để thử tải lại.',
    );
  });

  it('stays quiet when the device pack is ready or unknown', () => {
    expect(
      liveTranscriptCardHint({
        engine: 'device',
        supported: true,
        availability: 'available',
      }),
    ).toBeNull();
    expect(
      liveTranscriptCardHint({
        engine: 'device',
        supported: true,
        availability: null,
      }),
    ).toBeNull();
  });

  it('leaves Gemini copy to the disclosure and runtime error', () => {
    expect(
      liveTranscriptCardHint({
        engine: 'gemini',
        supported: true,
        availability: null,
      }),
    ).toBeNull();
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
