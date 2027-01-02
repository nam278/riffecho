/**
 * External subtitle settings slice: content scripts cannot read the trusted
 * storage area, so the background answers a request and broadcasts the slice
 * to every tab when settings or an AI key change.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  isExternalSubtitleSettingsMessage,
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
      style: DEFAULT_SETTINGS.pageSubtitleStyle,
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
});
