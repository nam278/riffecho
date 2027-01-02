// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AiSettingsController } from '@/features/ai/hooks/useAiSettings';

type FakeSettings = {
  aiProvider: string;
  aiModel: string;
  aiEffort: string;
  aiManualBaseUrl: string;
};

const fake = vi.hoisted(() => {
  const settings: Record<string, unknown> = {};
  const patches: Array<Record<string, unknown>> = [];
  const delay = () => new Promise((resolve) => setTimeout(resolve, 0));
  return {
    settings,
    patches,
    storage: {
      // Storage reads land after the (microtask) static Gemini catalog,
      // matching the real chrome.storage timing on mount.
      getIndex: async () => {
        await delay();
        return { settings: { ...settings } };
      },
      updateSettings: async (patch: Record<string, unknown>) => {
        patches.push({ ...patch });
        Object.assign(settings, patch);
      },
      getAiKey: async () => null,
      setAiKey: async () => undefined,
    },
  };
});

vi.mock('@/lib/storage', () => ({
  getRiffStorage: () => fake.storage,
  INDEX_KEY: 'riff:index',
  isAiKeyStorageKey: (key: string) => key.startsWith('ai:key:'),
  aiKey: (provider: string) => `ai:key:${provider}`,
}));

import { useAiSettings } from '@/features/ai/hooks/useAiSettings';

const OPENCODE_CATALOG = {
  data: [
    {
      id: 'deepseek-v4.1-flash',
      type: 'chat',
      name: 'DeepSeek V4.1 Flash',
      capabilities: { reasoning: { supported: true, effort: ['low', 'high', 'max'] } },
    },
    {
      id: 'glm-5.3',
      type: 'chat',
      name: 'GLM 5.3',
      capabilities: { reasoning: { supported: true, effort: ['low', 'high', 'max'] } },
    },
  ],
};

let latest: AiSettingsController | null = null;

function Probe() {
  latest = useAiSettings();
  return null;
}

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
}

async function mount(): Promise<Root> {
  latest = null;
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(createElement(Probe));
  });
  await vi.waitFor(() => {
    expect(latest?.modelsStatus).toBe('ready');
    expect(latest?.providerId).toBe(fake.settings.aiProvider);
  });
  await flush();
  return root;
}

function setStoredSettings(overrides: Partial<FakeSettings> = {}) {
  Object.assign(fake.settings, {
    aiProvider: 'opencode-go',
    aiModel: 'glm-5.3',
    aiEffort: 'max',
    aiManualBaseUrl: '',
    ...overrides,
  });
  fake.patches.length = 0;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
    true;
  setStoredSettings();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => OPENCODE_CATALOG,
    })),
  );
});

describe('switching the AI tab’s provider', () => {
  it.each([
    ['', { aiLessonModel: '', aiLessonEffort: '' }],
    ['gemini', { aiLessonModel: 'gemini-4-hydrogen', aiLessonEffort: 'low' }],
  ])(
    'with lesson provider %j leaves the lesson at %j',
    async (aiLessonProvider, expected) => {
      Object.assign(fake.settings, {
        aiLessonProvider,
        aiLessonModel: 'gemini-4-hydrogen',
        aiLessonEffort: 'low',
      });
      const root = await mount();

      await act(async () => latest!.selectProvider('gemini'));
      await flush();

      expect(fake.settings).toMatchObject({ aiProvider: 'gemini', ...expected });
      await act(async () => root.unmount());
    },
  );

  it.each([
    ['', { aiExternalSubtitleModel: '', aiExternalSubtitleEffort: '' }],
    [
      'gemini',
      { aiExternalSubtitleModel: 'glm-5.3', aiExternalSubtitleEffort: 'high' },
    ],
  ])(
    'with external subtitle provider %j leaves its config at %j',
    async (aiExternalSubtitleProvider, expected) => {
      Object.assign(fake.settings, {
        aiExternalSubtitleProvider,
        aiExternalSubtitleModel: 'glm-5.3',
        aiExternalSubtitleEffort: 'high',
      });
      const root = await mount();

      await act(async () => latest!.selectProvider('gemini'));
      await flush();

      expect(fake.settings).toMatchObject({
        aiProvider: 'gemini',
        ...expected,
      });
      await act(async () => root.unmount());
    },
  );
});

describe('useAiSettings persistence', () => {
  it('keeps the saved OpenCode Go model/effort on mount', async () => {
    const root = await mount();

    expect(latest?.providerId).toBe('opencode-go');
    expect(latest?.modelId).toBe('glm-5.3');
    expect(latest?.effort).toBe('max');
    expect(fake.settings.aiModel).toBe('glm-5.3');
    expect(fake.settings.aiEffort).toBe('max');
    expect(fake.patches).not.toContainEqual(
      expect.objectContaining({ aiModel: 'gemini-3.5-flash-lite' }),
    );
    expect(fake.patches).not.toContainEqual(
      expect.objectContaining({ aiModel: 'deepseek-v4.1-flash' }),
    );

    await act(async () => root.unmount());
  });

  it('persists a changed effort and keeps it after remount', async () => {
    const root = await mount();

    await act(async () => {
      latest?.chooseEffort('high');
    });
    await flush();
    expect(fake.settings.aiEffort).toBe('high');
    expect(latest?.effort).toBe('high');

    await act(async () => root.unmount());
    await mount();

    expect(latest?.modelId).toBe('glm-5.3');
    expect(latest?.effort).toBe('high');
    expect(fake.settings.aiEffort).toBe('high');
  });
});

describe('the endpoint saved elsewhere', () => {
  it('shows on the AI tab, as when the Mẫu câu group saves it', async () => {
    const listeners = new Set<(changes: object, area: string) => void>();
    vi.stubGlobal('chrome', {
      storage: {
        onChanged: {
          addListener: listeners.add.bind(listeners),
          removeListener: listeners.delete.bind(listeners),
        },
      },
    });
    const root = await mount();

    fake.settings.aiManualBaseUrl = 'http://localhost:1234/v1';
    await act(async () => {
      for (const listener of [...listeners]) {
        listener({ 'riff:index': {} }, 'local');
      }
    });
    await flush();

    expect(latest!.manualBaseUrl).toBe('http://localhost:1234/v1');
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });
});
