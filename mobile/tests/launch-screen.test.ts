// @vitest-environment happy-dom
/** The launch screen in the page (mobile spec §8.8): when it goes, and how. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const native = vi.hoisted(() => ({
  platform: 'web',
  uncover: null as null | (() => void),
  styled: [] as string[],
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => native.platform !== 'web',
    getPlatform: () => native.platform,
  },
  registerPlugin: () => ({
    setStyle: async () => {},
    whenUncovered: () =>
      new Promise<void>((resolve) => {
        native.uncover = resolve;
      }),
  }),
  SystemBars: {
    setStyle: async ({ style }: { style: string }) => {
      native.styled.push(style);
    },
    hide: async () => {},
    show: async () => {},
  },
  SystemBarsStyle: { Default: 'DEFAULT', Dark: 'DARK', Light: 'LIGHT' },
}));

let launch: typeof import('@/app/launch-screen');
let LaunchGuard: typeof import('@/app/LaunchGuard').LaunchGuard;
let root: Root | null = null;
let reduced = false;

const screen = () => document.getElementById('launch');
const behind = () => document.getElementById('root')!;
const tick = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

beforeEach(async () => {
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'requestAnimationFrame',
      'cancelAnimationFrame',
    ],
  });
  vi.resetModules();
  native.platform = 'web';
  native.uncover = null;
  native.styled = [];
  reduced = false;
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduced && query.includes('reduced-motion'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  document.body.innerHTML =
    '<div id="root" inert></div><div id="launch"></div>';
  launch = await import('@/app/launch-screen');
  LaunchGuard = (await import('@/app/LaunchGuard')).LaunchGuard;
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A storage whose one read answers when told to. */
function slowStorage() {
  let answer = () => {};
  const storage = {
    getIndex: () =>
      new Promise<void>((resolve) => {
        answer = resolve;
      }),
  };
  return { storage, answer: () => act(async () => answer()) };
}

async function start(child: () => null) {
  root = createRoot(behind());
  await act(async () =>
    root!.render(createElement(LaunchGuard, null, createElement(child))),
  );
}

/** The app as it starts: a first screen that reads, under the guard. */
async function startApp() {
  const slow = slowStorage();
  const watched = launch.watchStorage(slow.storage);
  const { useEffect } = await import('react');
  await start(function FirstScreen() {
    useEffect(() => void watched.storage.getIndex(), []);
    launch.useLaunch(watched.quiet);
    return null;
  });
  return slow;
}

describe('the launch screen', () => {
  it('stays while the first screen is still reading', async () => {
    await startApp();
    await tick(3000);

    expect(screen()).not.toBeNull();
    expect(behind().hasAttribute('inert')).toBe(true);
  });

  it('fades once the first content is in, then leaves for good', async () => {
    const slow = await startApp();
    await slow.answer();
    await tick(50);

    expect(screen()?.classList.contains('is-done')).toBe(true);
    expect(behind().hasAttribute('inert')).toBe(false);

    await tick(400);
    expect(screen()).toBeNull();

    // Coming back from the background brings nothing back.
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await launch.finishLaunch();
    expect(screen()).toBeNull();
  });

  it('never leaves the learner stuck when the start hangs', async () => {
    await startApp();
    await tick(launch.LAUNCH_LIMIT_MS + 500);

    expect(screen()).toBeNull();
    expect(behind().hasAttribute('inert')).toBe(false);
  });

  it('runs the script’s last resort: a sentence where the app never came', async () => {
    const page = readFileSync(resolve(__dirname, '../index.html'), 'utf8');
    const script = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)][0]![1]!;
    const run = () => new Function(script)();

    run();
    await tick(20_000);
    expect(screen()).toBeNull();
    expect(behind().hasAttribute('inert')).toBe(false);
    expect(behind().querySelector('[role="alert"]')?.textContent).toContain(
      'RiffEcho gặp lỗi',
    );

    // An app that did come is left alone.
    document.body.innerHTML = '<div id="root"><main>app</main></div>';
    run();
    await tick(20_000);
    expect(behind().textContent).toBe('app');
  });

  it('goes and says so when the start crashes', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await start(() => {
      throw new Error('boom');
    });
    await tick(500);

    expect(screen()).toBeNull();
    expect(behind().querySelector('[role="alert"]')?.textContent).toContain(
      'RiffEcho gặp lỗi. Hãy đóng hẳn app rồi mở lại.',
    );
  });

  it('is removed at once, without a fade, under reduced motion', async () => {
    reduced = true;
    await launch.finishLaunch();

    expect(screen()).toBeNull();
  });

  it('waits for the native cover to go before it fades', async () => {
    native.platform = 'ios';
    void launch.finishLaunch();
    await tick(200);
    expect(screen()?.classList.contains('is-done')).toBe(false);

    await act(async () => native.uncover!());
    expect(screen()?.classList.contains('is-done')).toBe(true);
  });

  it('runs what it held back even when the page took the screen away', async () => {
    const task = vi.fn();
    launch.afterLaunch(task);
    screen()!.remove();
    await launch.finishLaunch();

    expect(task).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['dark', 'DARK'],
    ['system', 'DEFAULT'],
  ])('leaves the launch bar icons until it is gone, then the app’s (%s)', async (theme, style) => {
    native.platform = 'android';
    const { useAppearance } = await import('@/state/use-appearance');
    const storage = {
      getIndex: async () => ({
        settings: { theme, themeStyle: 'notebook' },
      }),
    };
    await start(function Themed() {
      useAppearance(storage as never, 'home');
      return null;
    });
    await tick(100);
    expect(native.styled).toEqual([]);

    const done = launch.finishLaunch();
    await act(async () => native.uncover!());
    await done;
    expect(native.styled.at(-1)).toBe(style);
  });
});
