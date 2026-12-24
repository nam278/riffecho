/**
 * The `#launch` screen of index.html (mobile spec §8.8): it carries on from
 * the native launch screen until the first screen has its content. It is up
 * for as long as the element is in the page, and nothing brings it back.
 */
import { useEffect } from 'react';

import { whenUncovered } from '@/platform/system-bars';
import { prefersReducedMotion } from '@/app/reduced-motion';

/** A start that takes longer than this shows whatever the app has. */
export const LAUNCH_LIMIT_MS = 12_000;
/** The native side gives up its cover after 10 s; past this, stop asking. */
const UNCOVER_LIMIT_MS = 11_000;
/** Past the fade in index.html, should `transitionend` never come. */
const REMOVE_AFTER_MS = 300;

let waiting: (() => void)[] = [];

const launchScreen = () => document.getElementById('launch');

const leaving = (screen: HTMLElement) => screen.classList.contains('is-done');

const isLaunching = () => {
  const screen = launchScreen();
  return screen !== null && !leaving(screen);
};

const runHeld = () => {
  for (const task of waiting.splice(0)) task();
};

/** Runs `task` now, or once the launch screen starts to leave. */
export function afterLaunch(task: () => void): void {
  if (isLaunching()) waiting.push(task);
  else task();
}

/**
 * Takes the launch screen away. It fades only once it is what the learner
 * sees: a fade begun under the native cover would jump. `now` skips that
 * wait, for a start that failed or took too long.
 */
export async function finishLaunch({ now = false } = {}): Promise<void> {
  // Gone already, perhaps by the page's own last resort: nothing is held.
  if (!isLaunching()) return runHeld();
  if (!now) {
    await Promise.race([
      whenUncovered(),
      new Promise((resolve) => window.setTimeout(resolve, UNCOVER_LIMIT_MS)),
    ]);
  }
  const screen = launchScreen();
  if (screen === null || leaving(screen)) return runHeld();
  screen.classList.add('is-done');
  document.getElementById('root')?.removeAttribute('inert');
  runHeld();
  if (prefersReducedMotion()) {
    screen.remove();
    return;
  }
  const fallback = window.setTimeout(() => screen.remove(), REMOVE_AFTER_MS);
  screen.addEventListener('transitionend', (event) => {
    if (event.target !== screen) return;
    window.clearTimeout(fallback);
    screen.remove();
  });
}

const nextFrame = () =>
  new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));

/**
 * `target` with its reads and writes counted, so the start can tell when the
 * first screen has what it asked for without that screen saying so.
 */
export function watchStorage<T extends object>(
  target: T,
): { storage: T; quiet: () => Promise<void> } {
  let pending = 0;
  const settled = () => {
    pending -= 1;
  };
  const wrapped = new Map<PropertyKey, unknown>();
  const storage = new Proxy(target, {
    get(_, key) {
      const value: unknown = Reflect.get(target, key, target);
      if (typeof value !== 'function') return value;
      let method = wrapped.get(key);
      if (method === undefined) {
        method = (...args: unknown[]) => {
          const result: unknown = Reflect.apply(value, target, args);
          if (result instanceof Promise) {
            pending += 1;
            result.then(settled, settled);
          }
          return result;
        };
        wrapped.set(key, method);
      }
      return method;
    },
  });
  /** Nothing asked and unanswered for two frames: what came is painted. */
  const quiet = async () => {
    let still = 0;
    while (still < 2 && isLaunching()) {
      await nextFrame();
      still = pending === 0 ? still + 1 : 0;
    }
  };
  return { storage, quiet };
}

/** Ends the launch screen on the first content, or at the time limit. */
export function useLaunch(quiet: () => Promise<void>): void {
  useEffect(() => {
    if (!isLaunching()) return;
    const limit = window.setTimeout(
      () => void finishLaunch({ now: true }),
      LAUNCH_LIMIT_MS,
    );
    void Promise.all([quiet(), document.fonts?.ready]).then(() =>
      finishLaunch(),
    );
    return () => window.clearTimeout(limit);
  }, [quiet]);
}
