// @vitest-environment happy-dom
/**
 * A video without sentences in Tiếp tục học and Gần đây (mobile spec §6.2):
 * it is told by minutes, opens in Xem and can be deleted.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createRiffStorage, type StorageAreaLike } from '@riff/lib/storage';

const env = vi.hoisted(() => ({ area: null as unknown }));
vi.mock('@/platform/storage', () => ({
  get mobileStorageArea() {
    return env.area;
  },
}));
vi.mock('@/platform/vi-translation', () => ({
  clearViTranslationCacheForVideo: async () => undefined,
}));
vi.mock('@/platform/speech-synthesis', () => ({
  speakOnDevice: async () => undefined,
  stopOnDeviceSpeech: () => undefined,
}));
vi.mock('@/platform/tts-playback', () => ({
  unlockAudioContext: () => null,
  playBase64Audio: async () => ({ stop: () => undefined }),
}));

import { HomeScreen } from '@/screens/Home';
import { putWatchOnly, updateWatchOnly } from '@/state/watch-only';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

function memoryArea(): StorageAreaLike {
  const data = new Map<string, unknown>();
  return {
    get: async (keys) =>
      Object.fromEntries(
        (keys === null || keys === undefined ? [...data.keys()] : [keys].flat())
          .filter((key) => data.has(key as string))
          .map((key) => [key, data.get(key as string)]),
      ),
    set: async (items) => {
      for (const [key, value] of Object.entries(items)) data.set(key, value);
    },
    remove: async (keys) => {
      for (const key of [keys].flat()) data.delete(key);
    },
  };
}

let root: Root | null = null;
let container: HTMLDivElement;

async function settle() {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
}

async function keep(videoId: string, title: string, openedAt: number) {
  const area = env.area as StorageAreaLike;
  await putWatchOnly(area, {
    videoId,
    title,
    channel: 'Kênh A',
    durationMs: 600_000,
    thumbnailUrl: '',
    captionGap: 'no-captions',
    lastOpenedAt: openedAt,
    checkedAt: openedAt,
  });
  await updateWatchOnly(area, videoId, (video) => ({
    ...video,
    positionMs: 185_000,
  }));
}

beforeEach(async () => {
  env.area = memoryArea();
  await keep('aaaaaaaaaaa', 'Newest', 2);
  await keep('bbbbbbbbbbb', 'Older', 1);
});

afterEach(async () => {
  await act(async () => root?.unmount());
  document.body.innerHTML = '';
});

async function renderHome(
  onOpenPlayer = vi.fn(),
  practiceMode: 'dictation' | 'phrases' = 'dictation',
) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  const storage = createRiffStorage(memoryArea());
  await storage.updateSettings({ practiceMode });
  await act(async () => {
    root?.render(createElement(HomeScreen, { storage, onOpenPlayer }));
  });
  await settle();
  return onOpenPlayer;
}

const button = (label: string) =>
  container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);

async function click(node: Element | null | undefined) {
  expect(node).toBeTruthy();
  await act(async () => (node as HTMLButtonElement).click());
  await settle();
}

describe('recents of videos without sentences', () => {
  it('tell the minute reached, with no sentence count', async () => {
    await renderHome();

    expect(button('Mở video Newest')?.textContent).toContain('3:05 / 10:00 · Xem');
    expect(button('Mở video Older')?.textContent).toContain('3:05 / 10:00 · Kênh A');
    expect(container.textContent).not.toContain('Câu ');
    expect(
      container.querySelector('[data-slot="progress"]')?.getAttribute(
        'aria-valuenow',
      ),
    ).toBe('31');
  });

  it('open in Xem', async () => {
    const onOpenPlayer = await renderHome();

    await click(button('Mở video Older'));

    expect(onOpenPlayer.mock.calls).toEqual([['bbbbbbbbbbb', 'watch']]);
  });

  it('say and open Mẫu câu when that was the last mode', async () => {
    const onOpenPlayer = await renderHome(vi.fn(), 'phrases');

    expect(button('Mở video Newest')?.textContent).toContain(
      '3:05 / 10:00 · Mẫu câu',
    );
    await click(button('Mở video Older'));

    expect(onOpenPlayer.mock.calls).toEqual([['bbbbbbbbbbb', 'phrases']]);
  });

  it('are deleted without talk of captions', async () => {
    await renderHome();

    await click(button('Xoá Newest'));
    expect(container.textContent).toContain(
      'Xoá video này cùng chỗ đang xem?',
    );
    await click(
      [...container.querySelectorAll('button')].find(
        (node) => node.textContent === 'Xoá',
      ),
    );

    expect(button('Mở video Newest')).toBeNull();
    expect(button('Mở video Older')).toBeTruthy();
  });
});
