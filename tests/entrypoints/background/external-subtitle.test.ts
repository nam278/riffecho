/**
 * External subtitle settings slice: content scripts cannot read the trusted
 * storage area, so the background answers a request and broadcasts the slice
 * to every tab when settings or an AI key change.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  isExternalSubtitleSettingsMessage,
  isSetExternalSubtitleBottomPercentRequest,
  pickExternalSubtitleSettings,
  type ExternalSubtitleSettings,
} from '@/lib/external-subtitle-settings';
import { lookupAiSignature } from '@/lib/lookup-settings';
import { DEFAULT_SETTINGS, INDEX_KEY, aiKey } from '@/lib/storage';

type Listener = (
  message: unknown,
  sender: unknown,
  sendResponse: (response: unknown) => void,
) => boolean | undefined;
type ChangedListener = (
  changes: Record<string, unknown>,
  areaName: string,
) => void;

let messageListener: Listener;
let changedListener: ChangedListener;
let store: Map<string, unknown>;
let sent: Array<{ tabId: number; message: unknown }>;
let tabs: Array<{ id: number; url: string }>;

beforeEach(async () => {
  vi.resetModules();
  store = new Map();
  store.set(INDEX_KEY, {
    version: 1,
    videoIds: [],
    settings: {
      ...structuredClone(DEFAULT_SETTINGS),
      externalSubtitle: false,
      theme: 'dark',
      themeStyle: 'studio',
      lookupEnabled: false,
      lookupPage: true,
    },
  });
  sent = [];
  tabs = [
    { id: 1, url: 'https://films.example/watch/1' },
    { id: 2, url: 'https://films.example/watch/2' },
  ];
  vi.stubGlobal('defineBackground', (main: () => void) => main());
  vi.stubGlobal('chrome', {
    sidePanel: { setPanelBehavior: async () => {} },
    storage: {
      local: {
        get: async (keys?: string | string[] | null) => {
          if (keys === null || keys === undefined) {
            return Object.fromEntries(store);
          }
          const list = typeof keys === 'string' ? [keys] : keys;
          return Object.fromEntries(
            list.filter((key) => store.has(key)).map((key) => [key, store.get(key)]),
          );
        },
        set: async (items: Record<string, unknown>) => {
          for (const [key, value] of Object.entries(items)) {
            store.set(key, structuredClone(value));
          }
        },
        remove: async (keys: string | string[]) => {
          for (const key of [keys].flat()) store.delete(key);
        },
        getBytesInUse: async () => 0,
        setAccessLevel: async () => {},
      },
      onChanged: {
        addListener: (listener: ChangedListener) => {
          changedListener = listener;
        },
      },
    },
    runtime: {
      getURL: (path: string) => `chrome-extension://riff/${path}`,
      onMessage: {
        addListener: (listener: Listener) => {
          messageListener = listener;
        },
      },
    },
    tabs: {
      query: async () => tabs,
      sendMessage: async (tabId: number, message: unknown) => {
        sent.push({ tabId, message });
      },
    },
  });
  await import('@/entrypoints/background');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function request(message: unknown): Promise<unknown> {
  return new Promise((resolve) => {
    messageListener(message, {}, resolve);
  });
}

async function flush(): Promise<void> {
  for (let i = 0; i < 6; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

function externalMessages(): ExternalSubtitleSettings[] {
  return sent
    .map((entry) => entry.message)
    .filter(isExternalSubtitleSettingsMessage)
    .map((message) => message.settings);
}

describe('external subtitle background slice', () => {
  it('answers the settings request with the slice the content script needs', async () => {
    const response = (await request({
      type: 'GET_EXTERNAL_SUBTITLE_SETTINGS',
    })) as { ok: boolean; settings: ExternalSubtitleSettings };

    expect(response.ok).toBe(true);
    expect(response.settings).toMatchObject({
      enabled: false,
      theme: 'dark',
      themeStyle: 'studio',
      style: DEFAULT_SETTINGS.externalSubtitleStyle,
    });
    expect(response.settings.lookup.lookupEnabled).toBe(false);
    expect(response.settings.lookup.lookupPage).toBe(true);
    expect(response.settings.lookup.aiConfigured).toBe(false);
    expect(response.settings).toEqual(
      pickExternalSubtitleSettings(
        {
          ...DEFAULT_SETTINGS,
          externalSubtitle: false,
          theme: 'dark',
          themeStyle: 'studio',
          lookupEnabled: false,
          lookupPage: true,
        },
        lookupAiSignature(DEFAULT_SETTINGS, false),
        false,
      ),
    );
  });

  it('broadcasts to every tab on index changes and dedupes identical slices', async () => {
    changedListener({ [INDEX_KEY]: { newValue: {} } }, 'local');
    await flush();

    expect(sent.length).toBeGreaterThanOrEqual(2);
    expect(new Set(sent.map((entry) => entry.tabId))).toEqual(new Set([1, 2]));
    const first = externalMessages();
    expect(first).toHaveLength(2);
    expect(first[0]?.enabled).toBe(false);
    expect(first[0]?.theme).toBe('dark');

    const before = externalMessages().length;
    changedListener({ [INDEX_KEY]: { newValue: {} } }, 'local');
    await flush();
    expect(externalMessages().length).toBe(before);

    // A real index update changes the slice and broadcasts again.
    store.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: {
        ...structuredClone(DEFAULT_SETTINGS),
        externalSubtitle: true,
        theme: 'light',
      },
    });
    changedListener({ [INDEX_KEY]: { newValue: {} } }, 'local');
    await flush();
    const updated = externalMessages().slice(before);
    expect(updated).toHaveLength(2);
    expect(updated[0]?.enabled).toBe(true);
    expect(updated[0]?.theme).toBe('light');
  });

  it('broadcasts its own style changes and ignores YouTube page style changes', async () => {
    changedListener({ [INDEX_KEY]: { newValue: {} } }, 'local');
    await flush();
    const before = externalMessages().length;

    const current = structuredClone(store.get(INDEX_KEY)) as {
      settings: typeof DEFAULT_SETTINGS;
    };
    current.settings.pageSubtitleStyle = {
      ...current.settings.pageSubtitleStyle,
      en: { ...current.settings.pageSubtitleStyle.en, fontWeight: 900 },
    };
    store.set(INDEX_KEY, current);
    changedListener({ [INDEX_KEY]: { newValue: {} } }, 'local');
    await flush();
    expect(externalMessages().length).toBe(before);

    const next = structuredClone(current);
    next.settings.externalSubtitleStyle = {
      ...next.settings.externalSubtitleStyle,
      en: { ...next.settings.externalSubtitleStyle.en, fontFamily: 'serif' },
    };
    store.set(INDEX_KEY, next);
    changedListener({ [INDEX_KEY]: { newValue: {} } }, 'local');
    await flush();

    const updated = externalMessages().slice(before);
    expect(updated.length).toBeGreaterThanOrEqual(2);
    expect(updated.at(-1)?.style.en.fontFamily).toBe('serif');
    expect(updated.at(-1)?.style.en.fontWeight).toBe(700);
  });

  it('broadcasts again when an AI key change alters the lookup slice', async () => {
    changedListener({ [INDEX_KEY]: { newValue: {} } }, 'local');
    await flush();
    const before = externalMessages().length;
    expect(externalMessages().at(-1)?.lookup.aiConfigured).toBe(false);

    store.set(aiKey('gemini'), 'test-key-only');
    changedListener({ [aiKey('gemini')]: { newValue: 'test-key-only' } }, 'local');
    await flush();

    const updated = externalMessages().slice(before);
    expect(updated.length).toBeGreaterThanOrEqual(2);
    expect(updated.at(-1)?.lookup.aiConfigured).toBe(true);
    expect(updated.at(-1)?.lookup.aiSignature).toContain('key');
  });

  it('reports provider key presence without leaking keys and broadcasts key changes', async () => {
    changedListener({ [INDEX_KEY]: { newValue: {} } }, 'local');
    await flush();
    const before = externalMessages().length;
    expect(externalMessages().at(-1)?.providers).toEqual({
      subdl: false,
      opensubtitles: false,
    });

    store.set('subdl:key', 'secret-subdl-value');
    store.set('opensubtitles:key', 'secret-os-value');
    changedListener(
      {
        'subdl:key': { newValue: 'secret-subdl-value' },
        'opensubtitles:key': { newValue: 'secret-os-value' },
      },
      'local',
    );
    await flush();

    const updated = externalMessages().slice(before);
    expect(updated.length).toBeGreaterThanOrEqual(2);
    expect(updated.at(-1)?.providers).toEqual({
      subdl: true,
      opensubtitles: true,
    });
    expect(JSON.stringify(updated.at(-1))).not.toContain('secret-');

    const response = (await request({
      type: 'GET_EXTERNAL_SUBTITLE_SETTINGS',
    })) as { ok: boolean; settings: ExternalSubtitleSettings };
    expect(response.ok).toBe(true);
    expect(response.settings.providers).toEqual({
      subdl: true,
      opensubtitles: true,
    });
    expect(JSON.stringify(response)).not.toContain('secret-');
  });

  it('updates the external subtitle toggle and style from the popover and broadcasts the slice', async () => {
    const style = {
      ...structuredClone(DEFAULT_SETTINGS.externalSubtitleStyle),
      en: {
        ...DEFAULT_SETTINGS.externalSubtitleStyle.en,
        fontFamily: 'serif',
        fontWeight: 800,
      },
    };
    const styleResponse = await request({
      type: 'SET_EXTERNAL_SUBTITLE_STYLE',
      style,
    });
    expect(styleResponse).toEqual({ ok: true });
    const afterStyle = store.get(INDEX_KEY) as {
      settings: typeof DEFAULT_SETTINGS;
    };
    expect(afterStyle.settings.externalSubtitleStyle).toEqual(style);
    expect(afterStyle.settings.pageSubtitleStyle).toEqual(
      DEFAULT_SETTINGS.pageSubtitleStyle,
    );
    await flush();
    expect(externalMessages().at(-1)?.style.en.fontFamily).toBe('serif');
    expect(externalMessages().at(-1)?.style.en.fontWeight).toBe(800);

    const enabledResponse = await request({
      type: 'SET_EXTERNAL_SUBTITLE_ENABLED',
      enabled: true,
    });
    expect(enabledResponse).toEqual({ ok: true });
    const afterEnabled = store.get(INDEX_KEY) as {
      settings: typeof DEFAULT_SETTINGS;
    };
    expect(afterEnabled.settings.externalSubtitle).toBe(true);
    await flush();
    expect(externalMessages().at(-1)?.enabled).toBe(true);
    expect(externalMessages().at(-1)?.style.en.fontFamily).toBe('serif');
  });

  it('updates the external subtitle bottom percent and broadcasts the slice', async () => {
    const response = await request({
      type: 'SET_EXTERNAL_SUBTITLE_BOTTOM_PERCENT',
      bottomPercent: 25,
    });
    expect(response).toEqual({ ok: true });
    const stored = store.get(INDEX_KEY) as {
      settings: typeof DEFAULT_SETTINGS;
    };
    expect(stored.settings.externalSubtitleBottomPercent).toBe(25);
    expect(stored.settings.pageSubtitleStyle).toEqual(
      DEFAULT_SETTINGS.pageSubtitleStyle,
    );
    await flush();
    expect(externalMessages().at(-1)?.bottomPercent).toBe(25);

    // Page-subtitle style changes still do not broadcast, and the external
    // bottom percent stays independent from the page style.
    const before = externalMessages().length;
    const current = structuredClone(stored);
    current.settings.pageSubtitleStyle = {
      ...current.settings.pageSubtitleStyle,
      en: { ...current.settings.pageSubtitleStyle.en, fontWeight: 900 },
    };
    store.set(INDEX_KEY, current);
    changedListener({ [INDEX_KEY]: { newValue: {} } }, 'local');
    await flush();
    expect(externalMessages().length).toBe(before);
    expect(externalMessages().at(-1)?.bottomPercent).toBe(25);

    // Invalid values are stopped by the message guard before storage.
    for (const bad of [-1, 51, 1.5, '25', undefined]) {
      expect(
        isSetExternalSubtitleBottomPercentRequest({
          type: 'SET_EXTERNAL_SUBTITLE_BOTTOM_PERCENT',
          bottomPercent: bad,
        }),
      ).toBe(false);
    }
  });

  it('rejects an unsafe external subtitle style write without touching storage', async () => {
    const before = structuredClone(store.get(INDEX_KEY));
    const response = await request({
      type: 'SET_EXTERNAL_SUBTITLE_STYLE',
      style: {
        ...structuredClone(DEFAULT_SETTINGS.externalSubtitleStyle),
        extra: true,
      },
    });
    expect(response).toEqual({ ok: false, error: 'invalid' });
    expect(store.get(INDEX_KEY)).toEqual(before);
  });

  it('saves and clears provider keys from the popover without echoing them', async () => {
    const response = await request({
      type: 'SET_EXTERNAL_SUBTITLE_KEY',
      provider: 'subdl',
      key: '  secret-subdl-value  ',
    });
    expect(response).toEqual({ ok: true });
    expect(store.get('subdl:key')).toBe('secret-subdl-value');
    await flush();
    const afterSave = externalMessages().at(-1);
    expect(afterSave?.providers).toEqual({
      subdl: true,
      opensubtitles: false,
    });
    expect(JSON.stringify(response)).not.toContain('secret-subdl-value');
    expect(JSON.stringify(afterSave)).not.toContain('secret-subdl-value');

    const clearResponse = await request({
      type: 'CLEAR_EXTERNAL_SUBTITLE_KEY',
      provider: 'subdl',
    });
    expect(clearResponse).toEqual({ ok: true });
    expect(store.has('subdl:key')).toBe(false);
    await flush();
    expect(externalMessages().at(-1)?.providers).toEqual({
      subdl: false,
      opensubtitles: false,
    });
  });

  it('routes online search and download requests to the provider handlers', async () => {
    await expect(
      request({
        type: 'EXTERNAL_SUBTITLE_SEARCH',
        query: '   ',
        languageFilter: 'en-vi',
      }),
    ).resolves.toEqual({ ok: false, error: 'invalid-query' });

    await expect(
      request({
        type: 'EXTERNAL_SUBTITLE_DOWNLOAD',
        result: {
          provider: 'mysubs',
          id: 'mysubs:1',
          name: 'Evil',
          language: 'en',
          downloads: 1,
          url: 'https://evil.example/sub.srt',
          fileName: 'evil.srt',
          format: 'srt',
        },
      }),
    ).resolves.toEqual({ ok: false, error: 'blocked-host' });
  });

  it('reflects the dedicated external Dịch AI provider without leaking its key', async () => {
    const current = structuredClone(store.get(INDEX_KEY)) as {
      settings: typeof DEFAULT_SETTINGS;
    };
    current.settings.aiProvider = 'gemini';
    current.settings.aiExternalSubtitleProvider = 'opencode-go';
    store.set(INDEX_KEY, current);
    store.set(aiKey('gemini'), 'gemini-key-only');
    changedListener(
      { [INDEX_KEY]: { newValue: {} }, [aiKey('gemini')]: {} },
      'local',
    );
    await flush();

    const beforeKey = externalMessages().at(-1);
    expect(beforeKey?.lookup.aiConfigured).toBe(true);
    expect(beforeKey?.ai).toMatchObject({
      provider: 'opencode-go',
      providerChoice: 'opencode-go',
      configured: false,
      needsKey: true,
      keyConfigured: false,
    });
    const beforeSignature = beforeKey!.ai.signature;

    store.set(aiKey('opencode-go'), 'opencode-secret-only');
    changedListener(
      { [aiKey('opencode-go')]: { newValue: 'opencode-secret-only' } },
      'local',
    );
    await flush();

    const afterKey = externalMessages().at(-1);
    expect(afterKey?.ai).toMatchObject({
      provider: 'opencode-go',
      configured: true,
      needsKey: false,
      keyConfigured: true,
    });
    expect(afterKey?.ai.signature).not.toBe(beforeSignature);
    expect(JSON.stringify(afterKey)).not.toContain('opencode-secret-only');
  });

  it('saves the popover Dịch AI provider/model/effort and broadcasts the slice', async () => {
    store.set(aiKey('gemini'), 'gemini-key');
    const response = await request({
      type: 'SET_EXTERNAL_SUBTITLE_AI',
      provider: 'gemini',
      model: 'gemini-4-hydrogen',
      effort: 'medium',
    });
    expect(response).toEqual({ ok: true });
    const saved = (store.get(INDEX_KEY) as { settings: typeof DEFAULT_SETTINGS })
      .settings;
    expect(saved).toMatchObject({
      aiExternalSubtitleProvider: 'gemini',
      aiExternalSubtitleModel: 'gemini-4-hydrogen',
      aiExternalSubtitleEffort: 'medium',
      // Independent from the AI tab and Mẫu câu.
      aiProvider: DEFAULT_SETTINGS.aiProvider,
      aiModel: DEFAULT_SETTINGS.aiModel,
      aiLessonProvider: '',
    });
    await flush();
    expect(externalMessages().at(-1)?.ai).toMatchObject({
      providerChoice: 'gemini',
      modelChoice: 'gemini-4-hydrogen',
      effortChoice: 'medium',
      configured: true,
    });

    const trimmed = await request({
      type: 'SET_EXTERNAL_SUBTITLE_AI',
      provider: '',
      model: '  opencode-model  ',
      effort: 'low',
    });
    expect(trimmed).toEqual({ ok: true });
    expect(
      (store.get(INDEX_KEY) as { settings: typeof DEFAULT_SETTINGS }).settings
        .aiExternalSubtitleModel,
    ).toBe('opencode-model');
  });

  it('loads the Dịch AI model catalog lazily through the background', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            data: [
              {
                id: 'deepseek-v4.1-flash',
                type: 'chat',
                name: 'DeepSeek V4.1 Flash',
                capabilities: {
                  reasoning: { supported: true, effort: ['low', 'high', 'max'] },
                },
              },
            ],
          }),
        ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const gemini = (await request({
      type: 'EXTERNAL_SUBTITLE_AI_CATALOG',
      provider: 'gemini',
    })) as { ok: true; models: Array<{ id: string }> };
    expect(gemini.ok).toBe(true);
    expect(gemini.models.map((model) => model.id)).toEqual([
      'gemini-3.5-flash-lite',
      'gemini-3.8-flash',
      'gemini-4-hydrogen',
    ]);
    expect(fetchMock).not.toHaveBeenCalled();

    await expect(
      request({
        type: 'EXTERNAL_SUBTITLE_AI_CATALOG',
        provider: 'manual',
      }),
    ).resolves.toEqual({ ok: true, models: [] });
    expect(fetchMock).not.toHaveBeenCalled();

    const opencode = (await request({
      type: 'EXTERNAL_SUBTITLE_AI_CATALOG',
      provider: 'opencode-go',
    })) as { ok: true; models: Array<{ id: string }> };
    expect(opencode.ok).toBe(true);
    expect(opencode.models.map((model) => model.id)).toEqual([
      'deepseek-v4.1-flash',
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
