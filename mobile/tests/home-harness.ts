/**
 * Driving Home in happy-dom: render, type, tap, read. The `vi.mock` calls
 * stay in each test file.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { expect, vi } from 'vitest';

import { createRiffStorage, type StorageAreaLike } from '@riff/lib/storage';

import { HomeScreen } from '@/screens/Home';
import type { BrowseMemory } from '@/state/browse';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

export const INPUT = 'Link YouTube hoặc từ khoá tìm kiếm';

const roots: Root[] = [];

export function fakeStorage() {
  const settings = {
    lookupEnabled: true,
    aiBtwEnabled: false,
    aiProvider: 'gemini',
    aiModel: '',
    aiEffort: '',
    aiManualBaseUrl: '',
    practiceMode: 'watch',
  };
  return {
    getIndex: vi.fn(async () => ({ videoIds: [], settings })),
    getAiKey: vi.fn(async () => null),
    getVideo: vi.fn(async () => null),
  } as never;
}

export function memoryArea(): StorageAreaLike {
  const data = new Map<string, unknown>();
  return {
    get: async (keys) => {
      const wanted =
        keys === null || keys === undefined
          ? [...data.keys()]
          : [keys].flat().map(String);
      return Object.fromEntries(
        wanted.filter((key) => data.has(key)).map((key) => [key, data.get(key)]),
      );
    },
    set: async (items) => {
      for (const [key, value] of Object.entries(items)) data.set(key, value);
    },
    remove: async (keys) => {
      for (const key of [keys].flat()) data.delete(key);
    },
    getBytesInUse: async () => 0,
  } as StorageAreaLike;
}

export async function settle(): Promise<void> {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
}

export async function renderHome(
  memory?: BrowseMemory,
  onOpenPlayer: (...args: never[]) => void = () => undefined,
  storage: unknown = fakeStorage(),
) {
  return render(
    createElement(HomeScreen, {
      storage: storage as never,
      onOpenPlayer: onOpenPlayer as never,
      memory,
    }),
  );
}

export async function unmountAll() {
  while (roots.length > 0) {
    const root = roots.pop() as Root;
    await act(async () => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
}

export async function typeAndSubmit(container: HTMLElement, text: string) {
  const input = container.querySelector<HTMLInputElement>(
    `[aria-label="${INPUT}"]`,
  ) as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(input),
    'value',
  )?.set;
  await act(async () => {
    setter?.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => {
    input
      .closest('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await settle();
}

export async function click(element: Element | null | undefined) {
  expect(element ?? null).not.toBeNull();
  await act(async () => {
    (element as HTMLElement).click();
  });
  await settle();
}

export const button = (container: HTMLElement, label: string) =>
  container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
export const byText = (container: HTMLElement, text: string) =>
  [...container.querySelectorAll('button')].find(
    (node) => node.textContent?.trim() === text,
  );
export const labels = (container: HTMLElement) =>
  [...container.querySelectorAll('button[aria-label^="Mở "]')].map((node) =>
    node.getAttribute('aria-label'),
  );
export const alertText = (container: HTMLElement) =>
  container.querySelector('[role="alert"]')?.textContent ?? '';
export const status = (container: HTMLElement) =>
  container.querySelector('[role="status"]')?.textContent ?? '';
/** Mount any element and wait for it to settle. */
export async function render(element: React.ReactElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(element);
  });
  await settle();
  return container;
}

export const ok = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200 });

export const fail = () => new Response('nope', { status: 500 });

/** A reply held until the test releases it. */
export function held() {
  let release: (value: unknown) => void = () => undefined;
  const reply = new Promise((resolve) => {
    release = resolve;
  });
  return { reply: () => reply, release };
}

/** A real store over memory, for tests that need saved videos. */
export function memoryStorage() {
  return createRiffStorage(memoryArea());
}
