// @vitest-environment happy-dom
/**
 * Mẫu câu in the app shell (#261): it is a practice mode like the others, so
 * the bottom bar is out of its way, and Cài đặt opened from it leads back.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/platform/storage', () => ({
  mobileStorageArea: { remove: vi.fn(async () => undefined) },
}));
// The screens, down to what the shell hands them.
vi.mock('@/screens/Home', async () => {
  const { createElement: h } = await import('react');
  return {
    HomeScreen: (props: {
      onOpenPlayer: (videoId: string, mode: string) => void;
    }) =>
      h(
        'button',
        { onClick: () => props.onOpenPlayer('aaaaaaaaaaa', 'phrases') },
        'open',
      ),
  };
});
vi.mock('@/screens/Player', async () => {
  const { createElement: h } = await import('react');
  return {
    PlayerScreen: (props: {
      mode: string;
      focus: boolean;
      focusRevealed?: boolean;
      onRevealFocus?: () => void;
      onOpenSettings: () => void;
      onModeChange: (mode: string) => void;
    }) =>
      h(
        'div',
        null,
        h(
          'p',
          null,
          `${props.mode} focus=${props.focus} revealed=${props.focusRevealed === true}`,
        ),
        h('button', { onClick: props.onOpenSettings }, 'settings'),
        props.focus && props.focusRevealed !== true
          ? h('button', { onClick: props.onRevealFocus }, 'reveal-focus')
          : null,
        ['watch', 'practice', 'dictation', 'phrases'].map((mode) =>
          h('button', { key: mode, onClick: () => props.onModeChange(mode) }, mode),
        ),
      ),
  };
});
vi.mock('@/screens/Settings', async () => {
  const { createElement: h } = await import('react');
  return {
    SettingsScreen: (props: {
      openAtLesson?: boolean;
      onBack?: () => void;
      onOpenLibrary?: () => void;
    }) =>
      h(
        'div',
        null,
        h('p', null, `lesson=${props.openAtLesson === true}`),
        h('button', { onClick: props.onOpenLibrary }, 'library'),
        props.onBack
          ? h('button', { onClick: props.onBack }, 'back')
          : null,
      ),
  };
});
vi.mock('@/screens/Library', async () => {
  const { createElement: h } = await import('react');
  return {
    LibraryScreen: (props: { onBack: () => void }) =>
      h('button', { onClick: props.onBack }, 'leave library'),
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

async function openFromHome() {
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () =>
    root!.render(
      createElement(AppShell, { storage: createRiffStorage(area) }),
    ),
  );
  await press('open');
}

describe('Mẫu câu in the app shell', () => {
  it('keeps the tab bar, like Xem: it is a list to read', async () => {
    await openFromHome();

    expect(says('phrases focus=false')).toBe(true);
    expect(tabBar()).not.toBeNull();
  });

  it.each(['practice', 'dictation'])(
    'leaves Focus when the learner comes to it from %s',
    async (mode) => {
      await openFromHome();
      await press(mode);
      expect(says(`${mode} focus=true`)).toBe(true);
      expect(tabBar()).toBeNull();

      // In the app the mode tabs need Focus off; the shell takes any change.
      await press('phrases');

      expect(says('phrases focus=false')).toBe(true);
      expect(tabBar()).not.toBeNull();
    },
  );

  it('reveals the bar on an edge tap in Focus and resets on a mode change', async () => {
    await openFromHome();
    await press('practice');
    expect(says('practice focus=true revealed=false')).toBe(true);
    expect(tabBar()).toBeNull();

    await press('reveal-focus');
    expect(says('practice focus=true revealed=true')).toBe(true);
    expect(tabBar()).not.toBeNull();

    await press('dictation');
    expect(says('dictation focus=true revealed=false')).toBe(true);
    expect(tabBar()).toBeNull();
  });

  it.each(['back', 'Android back'])(
    'leads to its settings and, on %s, to the video again',
    async (way) => {
      await openFromHome();
      await press('settings');
      expect(says('lesson=true')).toBe(true);

      if (way === 'back') await press('back');
      else await act(async () => void window.__riffBack!());

      expect(says('phrases focus=false')).toBe(true);
    },
  );

  it('keeps the way back to the video through Tàng Kinh Các', async () => {
    await openFromHome();
    await press('settings');
    await press('library');

    await press('leave library');
    // The link is on the first tab, not at the Mẫu câu group.
    expect(says('lesson=false')).toBe(true);
    await press('back');

    expect(says('phrases focus=false')).toBe(true);
  });
});
