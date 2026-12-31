// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { TtsSettingsController } from '@/features/ai/hooks/useTtsSettings';

type FakeSettings = {
  aiProvider: string;
  aiManualBaseUrl: string;
  aiTtsEnabled: boolean;
  aiTtsVoice: string;
  aiTtsModel: string;
  kittenTtsVoice: string;
};

type StorageListener = (
  changes: Record<string, { newValue?: unknown }>,
  areaName: string,
) => void;

const fake = vi.hoisted(() => {
  const settings: Record<string, unknown> = {};
  const patches: Array<Record<string, unknown>> = [];
  const listeners: StorageListener[] = [];
  const delay = () => new Promise((resolve) => setTimeout(resolve, 0));
  return {
    settings,
    patches,
    listeners,
    storage: {
      getIndex: async () => {
        await delay();
        return { settings: { ...settings } };
      },
      updateSettings: async (patch: Record<string, unknown>) => {
        patches.push({ ...patch });
        Object.assign(settings, patch);
      },
    },
  };
});

vi.mock('@/lib/storage', () => ({
  getRiffStorage: () => fake.storage,
  INDEX_KEY: 'riff:index',
}));

import { useTtsSettings } from '@/features/ai/hooks/useTtsSettings';

let latest: TtsSettingsController | null = null;

function Probe() {
  latest = useTtsSettings();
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
    expect(latest).not.toBeNull();
  });
  await flush();
  return root;
}

function setStoredSettings(overrides: Partial<FakeSettings> = {}) {
  Object.assign(fake.settings, {
    aiProvider: 'gemini',
    aiManualBaseUrl: '',
    aiTtsEnabled: true,
    aiTtsVoice: 'Puck',
    aiTtsModel: 'gemini-3.8-flash-tts',
    kittenTtsVoice: 'Martha',
    ...overrides,
  });
  fake.patches.length = 0;
}

/** Fire the captured chrome.storage.onChanged listener like a settings write. */
async function fireIndexChange(settings: Record<string, unknown>) {
  await act(async () => {
    for (const listener of fake.listeners) {
      listener(
        { 'riff:index': { newValue: { settings } } },
        'local',
      );
    }
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
    true;
  fake.listeners.length = 0;
  setStoredSettings();
  vi.stubGlobal('chrome', {
    storage: {
      onChanged: {
        addListener: (listener: StorageListener) => {
          fake.listeners.push(listener);
        },
        removeListener: (listener: StorageListener) => {
          const at = fake.listeners.indexOf(listener);
          if (at >= 0) fake.listeners.splice(at, 1);
        },
      },
    },
  });
});

describe('useTtsSettings', () => {
  it('loads the stored TTS settings and resolves unknown voice/model', async () => {
    setStoredSettings({ aiTtsVoice: 'retired-voice', aiTtsModel: 'retired-tts' });
    const root = await mount();

    expect(latest?.ttsEnabled).toBe(true);
    expect(latest?.ttsVoice).toBe('Kore');
    expect(latest?.ttsModel).toBe('gemini-3.8-flash-lite-tts');
    expect(latest?.kittenVoice).toBe('Martha');

    await act(async () => root.unmount());
  });

  it('defaults to off with the Kore voice on the Flash-Lite model', async () => {
    setStoredSettings({
      aiTtsEnabled: false,
      aiTtsVoice: 'Kore',
      aiTtsModel: 'gemini-3.8-flash-lite-tts',
    });
    const root = await mount();

    expect(latest?.ttsEnabled).toBe(false);
    expect(latest?.ttsVoice).toBe('Kore');
    expect(latest?.ttsModel).toBe('gemini-3.8-flash-lite-tts');
    expect(latest?.kittenVoice).toBe('Martha');

    await act(async () => root.unmount());
  });

  it('resolves an unknown stored Kitten voice to Eleanor', async () => {
    setStoredSettings({ kittenTtsVoice: 'retired-voice' });
    const root = await mount();
    expect(latest?.kittenVoice).toBe('Eleanor');
    await act(async () => root.unmount());
  });

  it('persists toggle, voice and model through the same storage keys', async () => {
    const root = await mount();

    await act(async () => {
      latest?.setTtsEnabled(false);
    });
    await act(async () => {
      latest?.chooseTtsVoice('Zephyr');
    });
    await act(async () => {
      latest?.chooseTtsModel('gemini-3.8-flash-lite-tts');
    });
    await act(async () => {
      latest?.chooseKittenVoice('Serena');
    });
    await flush();

    expect(fake.patches).toContainEqual({ aiTtsEnabled: false });
    expect(fake.patches).toContainEqual({ aiTtsVoice: 'Zephyr' });
    expect(fake.patches).toContainEqual({
      aiTtsModel: 'gemini-3.8-flash-lite-tts',
    });
    expect(fake.patches).toContainEqual({ kittenTtsVoice: 'Serena' });
    expect(fake.settings.aiTtsEnabled).toBe(false);
    expect(fake.settings.aiTtsVoice).toBe('Zephyr');
    expect(fake.settings.kittenTtsVoice).toBe('Serena');
    expect(latest?.ttsEnabled).toBe(false);
    expect(latest?.ttsVoice).toBe('Zephyr');
    expect(latest?.kittenVoice).toBe('Serena');

    await act(async () => root.unmount());
  });

  it('resolves an unknown voice/model choice back to the defaults', async () => {
    const root = await mount();

    await act(async () => {
      latest?.chooseTtsVoice('renamed-voice');
      latest?.chooseTtsModel('retired-tts');
      latest?.chooseKittenVoice('retired-voice');
    });
    await flush();

    expect(latest?.ttsVoice).toBe('Kore');
    expect(latest?.ttsModel).toBe('gemini-3.8-flash-lite-tts');
    expect(latest?.kittenVoice).toBe('Eleanor');
    expect(fake.patches).toContainEqual({ aiTtsVoice: 'Kore' });
    expect(fake.patches).toContainEqual({
      aiTtsModel: 'gemini-3.8-flash-lite-tts',
    });
    expect(fake.patches).toContainEqual({ kittenTtsVoice: 'Eleanor' });

    await act(async () => root.unmount());
  });

  it('ignores the AI provider: controls load regardless of the AI-tab choice (#232)', async () => {
    setStoredSettings({ aiProvider: 'opencode-go' });
    const root = await mount();

    expect(latest?.ttsEnabled).toBe(true);
    expect(latest?.ttsVoice).toBe('Puck');
    expect(latest?.ttsModel).toBe('gemini-3.8-flash-tts');
    expect(latest).not.toHaveProperty('supportsTts');

    await act(async () => root.unmount());
  });

  it('follows TTS writes while provider switches pass through harmlessly', async () => {
    const root = await mount();
    expect(latest?.ttsEnabled).toBe(true);

    await fireIndexChange({
      ...fake.settings,
      aiProvider: 'opencode-go',
      aiTtsEnabled: false,
    });
    expect(latest?.ttsEnabled).toBe(false);

    await fireIndexChange({
      ...fake.settings,
      aiProvider: 'gemini',
      aiTtsEnabled: true,
    });
    expect(latest?.ttsEnabled).toBe(true);

    await act(async () => root.unmount());
  });

  it('ignores unrelated storage writes', async () => {
    const root = await mount();

    await act(async () => {
      for (const listener of fake.listeners) {
        listener({ 'game:dictation': { newValue: {} } }, 'local');
      }
    });

    expect(latest?.ttsEnabled).toBe(true);

    await act(async () => root.unmount());
  });
});
