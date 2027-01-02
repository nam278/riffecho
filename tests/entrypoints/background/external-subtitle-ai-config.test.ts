/**
 * Background external-subtitle Dịch AI config (#288): the external provider,
 * model, effort and key resolve independently from the AI tab and lesson
 * config, with static catalogs/manual endpoints fetching nothing.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_SETTINGS, type Settings } from '@/lib/storage';

const state = vi.hoisted(() => ({
  settings: null as Settings | null,
  keys: new Map<string, string | null>(),
  getAiKey: vi.fn(async (id: string) => state.keys.get(id) ?? null),
}));

vi.mock('@/lib/storage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/storage')>()),
  getRiffStorage: () => ({
    getIndex: async () => ({
      version: 1,
      videoIds: [],
      settings: state.settings!,
    }),
    getAiKey: state.getAiKey,
  }),
}));

function settings(overrides: Partial<Settings> = {}): Settings {
  return {
    ...DEFAULT_SETTINGS,
    aiProvider: 'gemini',
    aiModel: 'gemini-3.5-flash-lite',
    aiEffort: 'low',
    ...overrides,
  };
}

function opencodeCatalog(ids: string[] = ['deepseek-v4.1-flash']) {
  return {
    data: ids.map((id) => ({
      id,
      type: 'chat',
      capabilities: { reasoning: { supported: true, effort: ['low', 'high', 'max'] } },
    })),
  };
}

async function loadResolver() {
  vi.resetModules();
  return import('@/entrypoints/background/ai-request-config');
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  state.getAiKey.mockClear();
  state.keys = new Map();
  state.settings = settings();
  fetchMock = vi.fn(async () =>
    new Response(JSON.stringify(opencodeCatalog(['deepseek-v4.1-flash', 'glm-5.3']))),
  );
  vi.stubGlobal('fetch', fetchMock);
});

describe('resolveBackgroundExternalSubtitleAiConfig', () => {
  it('uses a pinned external provider/model/effort independently of the AI tab', async () => {
    state.settings = settings({
      aiProvider: 'gemini',
      aiModel: 'gemini-4-hydrogen',
      aiEffort: 'low',
      aiExternalSubtitleProvider: 'opencode-go',
      aiExternalSubtitleModel: 'glm-5.3',
      aiExternalSubtitleEffort: 'max',
    });
    state.keys.set('gemini', 'gemini-key');
    state.keys.set('opencode-go', 'opencode-key');
    const { resolveBackgroundExternalSubtitleAiConfig } = await loadResolver();

    const config = await resolveBackgroundExternalSubtitleAiConfig();

    expect(config).toMatchObject({
      provider: { id: 'opencode-go' },
      model: { id: 'glm-5.3' },
      effort: 'max',
      apiKey: 'opencode-key',
    });
    expect(state.getAiKey.mock.calls).toEqual([['opencode-go']]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]![0])).toContain('opencode.ai');
  });

  it('follows the AI tab provider with the provider suggestion and translation default effort', async () => {
    state.settings = settings({
      aiProvider: 'opencode-go',
      aiModel: 'glm-5.3',
      aiEffort: 'max',
    });
    state.keys.set('opencode-go', 'opencode-key');
    const { resolveBackgroundExternalSubtitleAiConfig } = await loadResolver();

    const config = await resolveBackgroundExternalSubtitleAiConfig();

    expect(config).toMatchObject({
      provider: { id: 'opencode-go' },
      model: { id: 'deepseek-v4.1-flash' },
      effort: 'low',
      apiKey: 'opencode-key',
    });
  });

  it('resolves a static provider without fetching and keeps a valid effort', async () => {
    state.settings = settings({
      aiExternalSubtitleProvider: 'gemini',
      aiExternalSubtitleModel: 'gemini-4-hydrogen',
      aiExternalSubtitleEffort: 'medium',
    });
    state.keys.set('gemini', 'gemini-key');
    const { resolveBackgroundExternalSubtitleAiConfig } = await loadResolver();

    const config = await resolveBackgroundExternalSubtitleAiConfig();

    expect(config).toMatchObject({
      provider: { id: 'gemini' },
      model: { id: 'gemini-4-hydrogen' },
      effort: 'medium',
      apiKey: 'gemini-key',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uses the shared manual endpoint with its own Model ID and no key', async () => {
    state.settings = settings({
      aiManualBaseUrl: 'https://api.example.com/v1',
      aiExternalSubtitleProvider: 'manual',
      aiExternalSubtitleModel: 'local-model',
    });
    const { resolveBackgroundExternalSubtitleAiConfig } = await loadResolver();

    const config = await resolveBackgroundExternalSubtitleAiConfig();

    expect(config).toMatchObject({
      provider: { id: 'manual', chatBaseUrl: 'https://api.example.com/v1' },
      model: { id: 'local-model' },
      effort: '',
      apiKey: '',
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(state.getAiKey).toHaveBeenCalledWith('manual');
  });

  it('returns null when the external provider has no key even if another provider does', async () => {
    state.settings = settings({
      aiProvider: 'gemini',
      aiExternalSubtitleProvider: 'opencode-go',
    });
    state.keys.set('gemini', 'gemini-key');
    const { resolveBackgroundExternalSubtitleAiConfig } = await loadResolver();

    await expect(resolveBackgroundExternalSubtitleAiConfig()).resolves.toBeNull();
    expect(state.getAiKey).toHaveBeenCalledWith('opencode-go');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('falls back to the default model when the fetched catalog fails', async () => {
    state.settings = settings({ aiProvider: 'opencode-go' });
    state.keys.set('opencode-go', 'opencode-key');
    fetchMock.mockRejectedValue(new TypeError('offline'));
    const { resolveBackgroundExternalSubtitleAiConfig } = await loadResolver();

    const config = await resolveBackgroundExternalSubtitleAiConfig();

    expect(config).toMatchObject({
      provider: { id: 'opencode-go' },
      model: { id: 'deepseek-v4.1-flash' },
      effort: '',
      apiKey: 'opencode-key',
    });
  });
});

describe('loadBackgroundExternalSubtitleAiCatalog', () => {
  it('returns static models without fetching and empty models for manual', async () => {
    const { loadBackgroundExternalSubtitleAiCatalog } = await loadResolver();

    const gemini = await loadBackgroundExternalSubtitleAiCatalog('gemini');
    const manual = await loadBackgroundExternalSubtitleAiCatalog('manual');

    expect(gemini.error).toBeNull();
    expect(gemini.models.map((model) => model.id)).toEqual([
      'gemini-3.5-flash-lite',
      'gemini-3.8-flash',
      'gemini-4-hydrogen',
    ]);
    expect(manual).toEqual({ models: [], error: null });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fetches a dynamic provider catalog lazily and maps errors', async () => {
    const { loadBackgroundExternalSubtitleAiCatalog } = await loadResolver();
    const loaded = await loadBackgroundExternalSubtitleAiCatalog('opencode-go');
    expect(loaded.error).toBeNull();
    expect(loaded.models.map((model) => model.id)).toContain('glm-5.3');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.resetModules();
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    const { loadBackgroundExternalSubtitleAiCatalog: loadAgain } =
      await loadResolver();
    await expect(loadAgain('opencode-go')).resolves.toEqual({
      models: [],
      error: 'network',
    });
  });

  it('rejects an unknown provider id', async () => {
    const { loadBackgroundExternalSubtitleAiCatalog } = await loadResolver();
    await expect(loadBackgroundExternalSubtitleAiCatalog('retired')).resolves.toEqual(
      { models: [], error: 'no-model' },
    );
  });
});
