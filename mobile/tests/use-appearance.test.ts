// @vitest-environment happy-dom
/**
 * The status bar follows the APP theme (#system bars): applying the
 * appearance also restyles the native bars from the stored theme.
 */
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { describe, expect, it, vi } from 'vitest';

const setSystemBarsStyle = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@/platform/system-bars', () => ({ setSystemBarsStyle }));

import { useAppearance } from '@/state/use-appearance';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

describe('useAppearance system bars', () => {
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
});
