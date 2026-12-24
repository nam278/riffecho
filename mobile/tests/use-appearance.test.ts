// @vitest-environment happy-dom
/**
 * The status bar follows the APP theme (#system bars): applying the
 * appearance also restyles the native bars from the stored theme.
 */
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

const setSystemBarsStyle = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@/platform/system-bars', () => ({ setSystemBarsStyle }));

import { useAppearance } from '@/state/use-appearance';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

describe('useAppearance system bars', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('restyles the bars when the stored and edited theme apply', async () => {
    const storage = {
      getIndex: async () => ({
        settings: { theme: 'light', themeStyle: 'notebook' },
      }),
    } as never;
    let setTheme: (theme: 'dark') => void = () => undefined;
    function Probe() {
      setTheme = useAppearance(storage, 'home').setTheme;
      return null;
    }
    const root = createRoot(document.createElement('div'));
    await act(async () => {
      root.render(createElement(Probe));
    });
    expect(setSystemBarsStyle).toHaveBeenLastCalledWith('light', false);

    await act(async () => {
      setTheme('dark');
    });
    expect(setSystemBarsStyle).toHaveBeenLastCalledWith('dark', true);

    await act(async () => {
      root.unmount();
    });
  });

  it('follows the device again when dark switches back to system', async () => {
    // Like the iOS window override: the media query reports the override
    // while one is set, and the device appearance once it is cleared.
    const deviceDark = false;
    let matches = deviceDark;
    const listeners = new Set<(event: { matches: boolean }) => void>();
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        get matches() {
          return matches;
        },
        addEventListener: (
          _name: string,
          listener: (event: { matches: boolean }) => void,
        ) => listeners.add(listener),
        removeEventListener: (
          _name: string,
          listener: (event: { matches: boolean }) => void,
        ) => listeners.delete(listener),
      })),
    );
    setSystemBarsStyle.mockImplementation(async (...args: unknown[]) => {
      const [theme, dark] = args as [string, boolean];
      const next = theme === 'system' ? deviceDark : dark;
      await Promise.resolve();
      if (next !== matches) {
        matches = next;
        listeners.forEach((listener) => listener({ matches }));
      }
      return undefined;
    });

    const storage = {
      getIndex: async () => ({
        settings: { theme: 'dark', themeStyle: 'notebook' },
      }),
    } as never;
    let setTheme: (theme: 'system') => void = () => undefined;
    function Probe() {
      setTheme = useAppearance(storage, 'home').setTheme;
      return null;
    }
    const root = createRoot(document.createElement('div'));
    await act(async () => {
      root.render(createElement(Probe));
    });
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    await act(async () => {
      setTheme('system');
    });
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(setSystemBarsStyle).toHaveBeenLastCalledWith('system', false);

    await act(async () => {
      root.unmount();
    });
  });
});
