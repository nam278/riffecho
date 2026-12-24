// @vitest-environment happy-dom
/**
 * Hành trình's tier block opens the card collection of its quyển, and the
 * way back hands the focus to the block (mobile spec §6.6).
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/platform/storage', () => ({
  mobileStorageArea: { remove: vi.fn(async () => undefined) },
}));

import {
  createDefaultDictationGamePlay,
  createDefaultDictationGameProfile,
} from '@riff/lib/dictation-game';
import { createRiffStorage, type StorageAreaLike } from '@riff/lib/storage';

import { AppShell } from '@/app/AppShell';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let root: Root | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

/** A journey in its second quyển. */
function memoryArea(): StorageAreaLike {
  const base = createDefaultDictationGameProfile(0);
  const data: Record<string, unknown> = {
    'game:dictation': {
      ...base,
      journey: { ...base.journey, runs: 1, ngos: ['ngo-1', 'q2-ngo-1'] },
    },
    'game:play': {
      ...createDefaultDictationGamePlay(),
      tiers: { 'q2-ngo-1': 'epic' },
    },
  };
  return {
    get: async (keys?: string | string[] | null) =>
      Object.fromEntries(
        (keys == null ? Object.keys(data) : [keys].flat())
          .filter((key) => key in data)
          .map((key) => [key, structuredClone(data[key])]),
      ),
    set: async (items: Record<string, unknown>) => {
      Object.assign(data, items);
    },
    remove: async () => undefined,
  } as unknown as StorageAreaLike;
}

const button = (text: string) =>
  [...document.querySelectorAll('button')].find(
    (node) => node.textContent?.trim() === text,
  )!;
const press = async (element: Element) => {
  await act(async () => (element as HTMLElement).click());
  await settle();
};
const block = () =>
  document.querySelector<HTMLElement>('[data-testid="tier-counts"]');

describe('Hành trình to the cards and back', () => {
  it('opens the Ngộ tab of the quyển and focuses the block on the way back', async () => {
    const storage = createRiffStorage(memoryArea());
    root = createRoot(document.body.appendChild(document.createElement('div')));
    await act(async () => root!.render(createElement(AppShell, { storage })));
    await settle();
    await press(button('Hành trình'));
    expect(block()!.textContent).toContain('Cực phẩm 1');

    await press(block()!);

    expect(button('Ngộ').getAttribute('aria-pressed')).toBe('true');
    expect(button('Quyển 2').getAttribute('aria-pressed')).toBe('true');
    expect(document.body.textContent).toContain('Đã có 1/81 thẻ');

    await press(document.querySelector('[aria-label="Quay lại"]')!);

    expect(document.activeElement).toBe(block());

    // Coming in by the tab afterwards takes no focus.
    await press(button('Học'));
    await press(button('Hành trình'));
    expect(document.activeElement).not.toBe(block());
  });
});
