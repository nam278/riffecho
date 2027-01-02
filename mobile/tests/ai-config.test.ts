import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  probeAiConfigured,
  probeAiLessonConfigured,
  resetAiCatalogCache,
  resolveAiTranslateConfig,
  resolveLessonRequestConfig,
} from '@/state/ai-config';

function storageWithKey(key: string | null) {
  return { getAiKey: vi.fn(async () => key) };
}

const geminiSettings = {
  aiProvider: 'gemini',
  aiModel: '',
  aiEffort: '',
  aiManualBaseUrl: '',
};

beforeEach(() => {
  resetAiCatalogCache();
});

describe('resolveAiTranslateConfig', () => {
  it('gemini without a key is not-configured and builds no config', async () => {
    const resolution = await resolveAiTranslateConfig({
      storage: storageWithKey(null),
      settings: geminiSettings,
      sessionId: 's1',
    });
    expect(resolution.configured).toBe(false);
    expect(resolution.failureKind).toBe('not-configured');
    expect(resolution.config).toBeNull();
    expect(resolution.providerLabel).toBe('Google Gemini');
  });

  it('gemini with a key resolves the static default model without network', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('must not fetch a static catalog');
    });
    const resolution = await resolveAiTranslateConfig({
      storage: storageWithKey('secret-key'),
      settings: geminiSettings,
      sessionId: 's1',
      fetchImpl: fetchImpl as never,
    });
    expect(resolution.configured).toBe(true);
    expect(resolution.config?.model.id).toBe('gemini-3.5-flash-lite');
    // No saved effort: the shared resolver sends '' (the AI settings tab
    // persists the catalog default 'low' into settings, like extension).
    expect(resolution.config?.effort).toBe('');
    expect(resolution.config?.apiKey).toBe('secret-key');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('keeps a saved static model and a supported effort', async () => {
    const resolution = await resolveAiTranslateConfig({
      storage: storageWithKey('k'),
      settings: { ...geminiSettings, aiModel: 'gemini-3.8-flash', aiEffort: 'high' },
      sessionId: 's1',
    });
    expect(resolution.config?.model.id).toBe('gemini-3.8-flash');
    expect(resolution.config?.effort).toBe('high');
  });

  it('manual endpoint needs Base URL + Model ID; key is optional', async () => {
    const settings = {
      aiProvider: 'manual',
      aiModel: 'my-model',
      aiEffort: 'low',
      aiManualBaseUrl: 'https://api.example.com/v1',
    };
    const noKey = await resolveAiTranslateConfig({
      storage: storageWithKey(null),
      settings,
      sessionId: 's1',
    });
    expect(noKey.configured).toBe(true);
    expect(noKey.config?.provider.chatBaseUrl).toBe('https://api.example.com/v1');
    expect(noKey.config?.model.id).toBe('my-model');
    expect(noKey.config?.effort).toBe('');
    expect(noKey.config?.apiKey).toBe('');

    const missingUrl = await resolveAiTranslateConfig({
      storage: storageWithKey('k'),
      settings: { ...settings, aiManualBaseUrl: '' },
      sessionId: 's1',
    });
    expect(missingUrl.configured).toBe(false);
    expect(missingUrl.failureKind).toBe('not-configured');
  });

  it('manual endpoint carries the stored key when present', async () => {
    const resolution = await resolveAiTranslateConfig({
      storage: storageWithKey('manual-key'),
      settings: {
        aiProvider: 'manual',
        aiModel: 'm',
        aiEffort: '',
        aiManualBaseUrl: 'http://localhost:1234/v1',
      },
      sessionId: 's1',
    });
    expect(resolution.config?.apiKey).toBe('manual-key');
  });

  it('a failing key read is treated as not configured, never as a key', async () => {
    const resolution = await resolveAiTranslateConfig({
      storage: {
        getAiKey: vi.fn(async () => {
          throw new Error('keychain locked');
        }),
      },
      settings: geminiSettings,
      sessionId: 's1',
    });
    expect(resolution.configured).toBe(false);
    expect(resolution.failureKind).toBe('not-configured');
  });

  it('a failed catalog load is evicted so the next resolve retries', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('offline');
    });
    const input = {
      storage: storageWithKey('k'),
      settings: {
        aiProvider: 'opencode-go',
        aiModel: 'deepseek-v4.1-flash',
        aiEffort: '',
        aiManualBaseUrl: '',
      },
      sessionId: 's1',
      fetchImpl: fetchImpl as never,
    };
    await resolveAiTranslateConfig(input);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    await resolveAiTranslateConfig(input);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('opencode catalog failure falls back to the typed/default model when resolvable', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('offline');
    });
    const resolution = await resolveAiTranslateConfig({
      storage: storageWithKey('k'),
      settings: {
        aiProvider: 'opencode-go',
        aiModel: 'deepseek-v4.1-flash',
        aiEffort: '',
        aiManualBaseUrl: '',
      },
      sessionId: 's1',
      fetchImpl: fetchImpl as never,
    });
    // loadCatalog swallows the failure to []; resolveAiModel then keeps the
    // hand-typed id via manualAiModel (non-static provider).
    expect(resolution.configured).toBe(true);
    expect(resolution.config?.model.id).toBe('deepseek-v4.1-flash');
  });
});

describe('probeAiConfigured', () => {
  it('decides configured from key presence alone (no catalog)', async () => {
    await expect(
      probeAiConfigured({ storage: storageWithKey('k'), settings: geminiSettings }),
    ).resolves.toMatchObject({ configured: true, failureKind: null });
    await expect(
      probeAiConfigured({ storage: storageWithKey(null), settings: geminiSettings }),
    ).resolves.toMatchObject({
      configured: false,
      failureKind: 'not-configured',
    });
    await expect(
      probeAiConfigured({
        storage: storageWithKey('k'),
        settings: {
          aiProvider: 'opencode-go',
          aiModel: '',
          aiEffort: '',
          aiManualBaseUrl: '',
        },
      }),
    ).resolves.toMatchObject({ configured: true });
  });

  it('manual probe follows Base URL + Model ID, key optional', async () => {
    const base = {
      aiProvider: 'manual',
      aiModel: 'm',
      aiEffort: '',
      aiManualBaseUrl: 'https://api.example.com/v1',
    };
    await expect(
      probeAiConfigured({ storage: storageWithKey(null), settings: base }),
    ).resolves.toMatchObject({ configured: true });
    await expect(
      probeAiConfigured({
        storage: storageWithKey(null),
        settings: { ...base, aiManualBaseUrl: '' },
      }),
    ).resolves.toMatchObject({ configured: false });
  });
});

describe('the lesson config', () => {
  const lessonSettings = {
    ...geminiSettings,
    aiLessonProvider: '',
    aiLessonModel: '',
    aiLessonEffort: '',
  };

  it('is the lesson’s own model and level', async () => {
    await expect(
      resolveLessonRequestConfig({
        storage: storageWithKey('k'),
        settings: { ...lessonSettings, aiModel: 'gemini-3.5-flash-lite' },
        sessionId: 's1',
      }),
    ).resolves.toMatchObject({
      model: { id: 'gemini-3.5-flash-lite' },
      effort: 'high',
      apiKey: 'k',
      sessionId: 's1',
      providerLabel: 'Google Gemini',
    });
  });

  it('is judged for the pinned lesson provider, with its key', async () => {
    const storage = {
      getAiKey: vi.fn(async (id: string) =>
        id === 'opencode-go' ? 'go-key' : null,
      ),
    };
    const settings = { ...lessonSettings, aiLessonProvider: 'opencode-go' };

    await expect(
      probeAiLessonConfigured({ storage, settings }),
    ).resolves.toEqual({ configured: true, providerLabel: 'OpenCode Go' });
    await expect(
      probeAiLessonConfigured({ storage, settings: lessonSettings }),
    ).resolves.toEqual({ configured: false, providerLabel: 'Google Gemini' });
  });
});
