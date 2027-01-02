// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAiConfig } from '@/features/ai/hooks/useAiConfig';
import { DEFAULT_SETTINGS, INDEX_KEY, aiKey } from '@/lib/storage';

/** One area for the file: the panel keeps the first storage it opened. */
const env = vi.hoisted(() => ({
  data: {} as Record<string, unknown>,
  listeners: new Set<(changes: object, areaName: string) => void>(),
}));

const area = {
  get: async (keys?: string | string[] | null) =>
    Object.fromEntries(
      (keys == null ? Object.keys(env.data) : [keys].flat())
        .filter((key) => key in env.data)
        .map((key) => [key, structuredClone(env.data[key])]),
    ),
  set: async (items: Record<string, unknown>) => {
    const changes = Object.fromEntries(
      Object.entries(items).map(([key, value]) => [
        key,
        { oldValue: env.data[key], newValue: structuredClone(value) },
      ]),
    );
    Object.assign(env.data, structuredClone(items));
    for (const listener of env.listeners) listener(changes, 'local');
  },
  remove: async () => undefined,
};

let config: ReturnType<typeof useAiConfig>;
let root: Root;

function Probe() {
  config = useAiConfig({ enabled: true });
  return null;
}

const flush = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });

const write = async (items: Record<string, unknown>) => {
  await act(async () => area.set(items));
  await flush();
};

const changeSettings = (patch: object) =>
  write({
    [INDEX_KEY]: {
      version: 1,
      videoIds: [],
      settings: {
        ...(env.data[INDEX_KEY] as { settings: object }).settings,
        ...patch,
      },
    },
  });

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
    true;
  env.data = {
    [INDEX_KEY]: { version: 1, videoIds: [], settings: DEFAULT_SETTINGS },
    [aiKey('gemini')]: 'gemini-key',
  };
  vi.stubGlobal('chrome', {
    storage: {
      local: area,
      onChanged: {
        addListener: (listener: never) => env.listeners.add(listener),
        removeListener: (listener: never) => env.listeners.delete(listener),
      },
    },
  });
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () => root.render(createElement(Probe)));
  await flush();
});

afterEach(async () => {
  await act(async () => root.unmount());
  env.listeners.clear();
  vi.unstubAllGlobals();
});

describe('the panel’s AI config and lessons', () => {
  it('hands out the lesson’s own model', async () => {
    await expect(config.getLessonConfig()).resolves.toMatchObject({
      model: { id: 'gemini-3.5-flash-lite' },
      effort: 'high',
      apiKey: 'gemini-key',
      sessionId: config.sessionId,
    });
  });

  it.each([
    { aiLessonModel: 'gemini-4-hydrogen' },
    { aiLessonEffort: 'medium' },
    { aiLessonProvider: 'opencode-go' },
  ])('keeps the translation revision when %j changes', async (patch) => {
    const { revision, lessonRevision } = config;

    await changeSettings(patch);

    expect(config.revision).toBe(revision);
    expect(config.lessonRevision).toBeGreaterThan(lessonRevision);
  });

  it('bumps the translation revision for a translation setting', async () => {
    const { revision } = config;

    await changeSettings({ aiModel: 'gemini-3.8-flash' });

    expect(config.revision).toBeGreaterThan(revision);
  });

  it('can use a key saved for the lesson provider at once', async () => {
    await changeSettings({ aiLessonProvider: 'opencode-go' });
    const { revision, lessonRevision } = config;
    await expect(config.probeLessonConfigured()).resolves.toEqual({
      configured: false,
      providerLabel: 'OpenCode Go',
    });

    await write({ [aiKey('opencode-go')]: 'go-key' });

    expect(config.revision).toBe(revision);
    expect(config.lessonRevision).toBeGreaterThan(lessonRevision);
    await expect(config.probeLessonConfigured()).resolves.toEqual({
      configured: true,
      providerLabel: 'OpenCode Go',
    });
  });

  it('bumps the translation revision for the translation provider’s key', async () => {
    const { revision } = config;

    await write({ [aiKey('gemini')]: 'new-key' });

    expect(config.revision).toBeGreaterThan(revision);
  });
});
