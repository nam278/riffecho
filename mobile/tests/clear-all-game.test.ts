// @vitest-environment happy-dom
/**
 * Cài đặt → Xoá toàn bộ dữ liệu also empties what the game holds in memory:
 * the journey, the play state and the sentences already counted.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => {
  const data: Record<string, unknown> = {};
  const area = {
    get: async (keys?: string | string[] | null) =>
      Object.fromEntries(
        (keys == null ? Object.keys(data) : [keys].flat())
          .filter((key) => key in data)
          .map((key) => [key, structuredClone(data[key])]),
      ),
    set: async (items: Record<string, unknown>) => {
      Object.assign(data, structuredClone(items));
    },
    remove: async (keys: string | string[]) => {
      for (const key of [keys].flat()) delete data[key];
    },
    getBytesInUse: async () => 0,
  };
  return { data, area, game: null as unknown };
});

vi.mock('@/platform/storage', () => ({ mobileStorageArea: env.area }));
vi.mock('@/platform/native-http', () => ({
  nativeFetch: async () => {
    throw new Error('no network in test');
  },
}));
vi.mock('@/platform/vi-translation', () => ({
  clearViTranslationCaches: async () => undefined,
  clearViTranslationCacheForVideo: async () => true,
}));
vi.mock('@/platform/background-audio', () => ({
  requestBackgroundAudioNotificationPermission: async () => true,
}));
vi.mock('@/platform/gemini-live', () => ({
  probeGeminiKey: async () => 'missing',
}));
vi.mock('@/platform/mic-permission', () => ({
  checkMicPermission: async () => 'prompt',
}));
vi.mock('@/platform/speech-engine', () => ({
  osSpeechAvailability: async () => 'available',
}));
// The real hook, with what it returned kept for the test.
vi.mock('@/state/use-dictation-game', async (original) => {
  const actual =
    await original<typeof import('@/state/use-dictation-game')>();
  return {
    useDictationGame: (
      ...args: Parameters<typeof actual.useDictationGame>
    ) => {
      const view = actual.useDictationGame(...args);
      env.game = view;
      return view;
    },
  };
});

import type { DictationResult } from '@riff/lib/dictation';
import {
  createDefaultDictationGamePlay,
  createDefaultDictationGameProfile,
} from '@riff/lib/dictation-game';
import { createRiffStorage, type StorageAreaLike } from '@riff/lib/storage';

import { AppShell } from '@/app/AppShell';
import { knownChannel, rememberChannel } from '@/state/channel-ids';
import type { DictationGameView } from '@/state/use-dictation-game';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const PERFECT = {
  correct: 4,
  near: 0,
  missing: 0,
  wrong: 0,
  total: 4,
  extras: [],
} as unknown as DictationResult;

let root: Root | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

const settle = async () => {
  for (let i = 0; i < 4; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
};
const press = async (text: string) => {
  const button = [...document.querySelectorAll('button')].find(
    (node) => node.textContent?.trim() === text,
  );
  expect(button, text).toBeDefined();
  await act(async () => button!.click());
  await settle();
};
const game = () => env.game as DictationGameView;
const check = async () => {
  await act(async () => game().onChecked('video', 'seg_0', PERFECT));
  await settle();
};

describe('Xoá toàn bộ dữ liệu', () => {
  it('forgets the journey, the play state and what was counted', async () => {
    const profile = createDefaultDictationGameProfile(0);
    env.data['game:dictation'] = {
      ...profile,
      level: 5,
      xp: 40,
      journey: { ...profile.journey, tribulation: 2, ngos: ['ngo-1', 'ngo-2'] },
    };
    env.data['game:play'] = {
      ...createDefaultDictationGamePlay(),
      rage: 70,
      tiers: { 'ngo-1': 'epic' },
    };
    const storage = createRiffStorage(env.area as unknown as StorageAreaLike);
    root = createRoot(document.body.appendChild(document.createElement('div')));
    await act(async () => root!.render(createElement(AppShell, { storage })));
    await settle();
    await check();
    expect(game().reward).not.toBeNull();

    rememberChannel('abcdefghijk', `UC${'c'.repeat(22)}`);
    await press('Cài đặt');
    await press('Xoá toàn bộ dữ liệu');
    await press('Xoá vĩnh viễn');
    expect(knownChannel('abcdefghijk')).toBeNull();

    expect(game().profile).toMatchObject({
      level: 1,
      xp: 0,
      journey: { tribulation: 0, ngos: [] },
    });
    expect(game().play).toEqual(createDefaultDictationGamePlay());
    expect(game().reward).toBeNull();

    // The sentence counted before the wipe counts again.
    await check();
    expect(game().profile?.journey.tribulation).toBe(1);
  });
});
