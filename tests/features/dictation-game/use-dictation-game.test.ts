// @vitest-environment happy-dom
/**
 * The extension's binding of the shared game store (ticket H1): a panel shows
 * what another page writes.
 */
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { describe, expect, it, vi } from 'vitest';

import {
  useDictationGame,
  type DictationGameController,
} from '@/features/dictation-game/hooks/useDictationGame';
import {
  createDefaultDictationGamePlay,
  createDefaultDictationGameProfile,
  type DictationGameState,
} from '@/lib/dictation-game';
import type * as Storage from '@/lib/storage';
import type { StorageAreaLike } from '@/lib/storage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const shared = vi.hoisted(() => ({
  storage: null as unknown,
}));

vi.mock('@/lib/storage', async (load) => ({
  ...(await load<typeof Storage>()),
  getRiffStorage: () => shared.storage,
}));

function memoryArea(): StorageAreaLike {
  const data: Record<string, unknown> = {};
  const listeners = new Set<(changes: Record<string, unknown>) => void>();
  return {
    get: async (keys) =>
      Object.fromEntries(
        ((typeof keys === 'string' ? [keys] : (keys ?? [])) as string[])
          .filter((key) => key in data)
          .map((key) => [key, data[key]]),
      ),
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
}

const settle = () =>
  act(async () => {
    for (let index = 0; index < 20; index += 1) await Promise.resolve();
  });

describe('useDictationGame (extension)', () => {
  it('follows a write from another page', async () => {
    const { createRiffStorage } = await import('@/lib/storage');
    const area = memoryArea();
    shared.storage = createRiffStorage(area);
    const view = {} as { current: DictationGameController };
    function Probe() {
      view.current = useDictationGame({ enabled: true });
      return null;
    }
    const root = createRoot(document.createElement('div'));
    await act(async () => root.render(createElement(Probe)));
    await settle();
    expect(view.current.profile?.level).toBe(1);

    const other = createRiffStorage(area);
    const next: DictationGameState = {
      profile: { ...createDefaultDictationGameProfile(1), level: 9 },
      play: createDefaultDictationGamePlay(),
    };
    await act(async () => {
      await other.updateDictationGame(() => next);
    });
    await settle();

    expect(view.current.profile?.level).toBe(9);
    await act(async () => root.unmount());
  });
});
