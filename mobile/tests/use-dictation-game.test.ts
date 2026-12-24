// @vitest-environment happy-dom
/**
 * The React binding of the shared game store (ticket H1): what reaches
 * storage with the game on and off, and what the screens get back.
 */
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { describe, expect, it } from 'vitest';

import {
  createRiffStorage,
  DICTATION_GAME_KEY,
  DICTATION_GAME_PLAY_KEY,
  type StorageAreaLike,
} from '@riff/lib/storage';
import type { DictationResult } from '@riff/lib/dictation';
import {
  createDefaultDictationGamePlay,
  createDefaultDictationGameProfile,
} from '@riff/lib/dictation-game';

import {
  useDictationGame,
  type DictationGameView,
} from '@/state/use-dictation-game';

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

function memoryStorage() {
  const data: Record<string, unknown> = {};
  const listeners = new Set<(changes: Record<string, unknown>) => void>();
  const area: StorageAreaLike = {
    get: async (keys) => {
      const wanted = typeof keys === 'string' ? [keys] : (keys ?? []);
      return Object.fromEntries(
        (wanted as string[])
          .filter((key) => key in data)
          .map((key) => [key, data[key]]),
      );
    },
    set: async (items) => {
      Object.assign(data, items);
      for (const listener of listeners) listener(items);
    },
    remove: async () => {},
    onChanged: {
      addListener: (listener) => listeners.add(listener),
      removeListener: (listener) => listeners.delete(listener),
    },
  };
  return { data, storage: createRiffStorage(area) };
}

const settle = () =>
  act(async () => {
    for (let index = 0; index < 20; index += 1) await Promise.resolve();
  });

async function mount(enabled: boolean) {
  const { data, storage } = memoryStorage();
  const view = {} as { current: DictationGameView };
  function Probe({ on }: { on: boolean }) {
    view.current = useDictationGame(storage, on);
    return null;
  }
  const root = createRoot(document.createElement('div'));
  const render = async (on: boolean) => {
    await act(async () => root.render(createElement(Probe, { on })));
    await settle();
  };
  await render(enabled);
  return { data, storage, view, render };
}

describe('useDictationGame (mobile)', () => {
  it('loads the game, counts a check and writes both keys', async () => {
    const { data, view } = await mount(true);
    expect(view.current.profile?.journey.tribulation).toBe(0);

    act(() => view.current.onChecked('v1', 's1', PERFECT));
    await settle();

    expect(view.current.profile?.journey.tribulation).toBe(1);
    expect(view.current.play?.rage).toBe(20);
    expect(view.current.reward?.ngoId).toBe('ngo-1');
    expect(Object.keys(data).sort()).toEqual([
      DICTATION_GAME_KEY,
      DICTATION_GAME_PLAY_KEY,
    ]);
  });

  it('counts nothing while off but still applies a hidden command', async () => {
    const { data, view, render } = await mount(false);
    expect(view.current.profile).toBeNull();

    act(() => view.current.onChecked('v1', 's1', PERFECT, 'sentence'));
    await settle();
    expect(data).toEqual({});

    act(() => view.current.onChecked('v1', 's1', PERFECT, 'volume'));
    await settle();
    await render(true);

    expect(view.current.profile?.journey.runs).toBe(1);
    expect(view.current.profile?.totalSentences).toBe(0);
  });

  it('resolves Thỉnh Kinh and Xoá hành trình by what was saved', async () => {
    const { view } = await mount(true);

    await act(async () => {
      await expect(view.current.prestige()).resolves.toBe(false);
    });
    await act(async () => {
      await expect(view.current.resetGame()).resolves.toBe(true);
    });
  });

  it('follows a write from another page', async () => {
    const { view, storage } = await mount(true);

    await act(async () => {
      await storage.updateDictationGame(() => ({
        profile: {
          ...createDefaultDictationGameProfile(1),
          level: 9,
        },
        play: createDefaultDictationGamePlay(),
      }));
    });
    await settle();

    expect(view.current.profile?.level).toBe(9);
  });
});
