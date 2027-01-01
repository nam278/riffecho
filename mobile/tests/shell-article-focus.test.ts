// @vitest-environment happy-dom
/**
 * Trình duyệt dịch keeps the bottom tabs when an article opens; its Focus
 * button tucks them away on request, like Học's Focus control.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/platform/storage', () => ({
  mobileStorageArea: { remove: vi.fn(async () => undefined) },
}));
vi.mock('@/screens/Home', async () => {
  const { createElement: h } = await import('react');
  return { HomeScreen: () => h('p', null, 'home') };
});
vi.mock('@/screens/ReaderHome', async () => {
  const { createElement: h } = await import('react');
  return {
    ReaderHomeScreen: (props: { onOpenArticle: (url: string) => void }) =>
      h(
        'button',
        {
          onClick: () => props.onOpenArticle('https://example.org/story'),
        },
        'open-article',
      ),
  };
});
vi.mock('@/screens/Article', async () => {
  const { createElement: h } = await import('react');
  return {
    ArticleScreen: (props: {
      focus: boolean;
      focusRevealed?: boolean;
      onFocusChange: (focus: boolean) => void;
      onRevealFocus?: () => void;
      onBack: () => void;
    }) =>
      h(
        'div',
        null,
        h(
          'p',
          null,
          `article focus=${props.focus} revealed=${props.focusRevealed === true}`,
        ),
        h(
          'button',
          { onClick: () => props.onFocusChange(!props.focus) },
          'toggle-focus',
        ),
        props.focus && props.focusRevealed !== true
          ? h('button', { onClick: props.onRevealFocus }, 'reveal-focus')
          : null,
        h('button', { onClick: props.onBack }, 'leave-article'),
      ),
  };
});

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

const area = {
  get: async () => ({}),
  set: async () => undefined,
  remove: async () => undefined,
} as unknown as StorageAreaLike;

const press = async (text: string) => {
  const node = [...document.querySelectorAll('button')].find(
    (button) => button.textContent?.trim() === text,
  );
  expect(node).toBeTruthy();
  await act(async () => {
    node!.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
};
const says = (text: string) => document.body.textContent!.includes(text);
const tabBar = () => document.querySelector('[data-tab-bar]');

async function openArticle() {
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () =>
    root!.render(
      createElement(AppShell, { storage: createRiffStorage(area) }),
    ),
  );
  await press('Trình duyệt');
  await press('open-article');
}

describe('Trình duyệt dịch article in the app shell', () => {
  it('keeps the bottom tabs when an article opens', async () => {
    await openArticle();

    expect(says('article focus=false')).toBe(true);
    expect(tabBar()).not.toBeNull();
  });

  it('hides the tabs only after the Focus button is pressed, and resets on leave', async () => {
    await openArticle();

    await press('toggle-focus');
    expect(says('article focus=true')).toBe(true);
    expect(tabBar()).toBeNull();

    await press('toggle-focus');
    expect(says('article focus=false')).toBe(true);
    expect(tabBar()).not.toBeNull();

    await press('toggle-focus');
    await press('leave-article');
    await press('open-article');
    expect(says('article focus=false')).toBe(true);
    expect(tabBar()).not.toBeNull();
  });

  it('keeps the tabs hidden in Focus until an edge tap reveals the chrome', async () => {
    await openArticle();
    await press('toggle-focus');
    expect(says('article focus=true revealed=false')).toBe(true);
    expect(tabBar()).toBeNull();

    await press('reveal-focus');
    expect(says('article focus=true revealed=true')).toBe(true);
    expect(tabBar()).not.toBeNull();

    // Leaving resets both Focus and the transient reveal.
    await press('leave-article');
    await press('open-article');
    expect(says('article focus=false revealed=false')).toBe(true);
    expect(tabBar()).not.toBeNull();
  });
});
