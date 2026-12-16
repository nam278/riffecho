import { beforeEach, describe, expect, it, vi } from 'vitest';

const remove = vi.fn(() => Promise.resolve());
let stateListener: ((state: { isActive: boolean }) => void) | null = null;

vi.mock('@capacitor/app', () => ({
  App: {
    addListener: vi.fn(
      (
        _event: string,
        cb: (state: { isActive: boolean }) => void,
      ) => {
        stateListener = cb;
        return Promise.resolve({ remove });
      },
    ),
  },
}));

import { App } from '@capacitor/app';

import { onAppBackground, onAppStateChange } from '@/platform/app-lifecycle';

describe('onAppBackground', () => {
  beforeEach(() => {
    remove.mockClear();
    stateListener = null;
  });

  it('fires only when the app goes to the background', () => {
    const onBackground = vi.fn();
    onAppBackground(onBackground);

    stateListener?.({ isActive: true });
    expect(onBackground).not.toHaveBeenCalled();

    stateListener?.({ isActive: false });
    expect(onBackground).toHaveBeenCalledTimes(1);
  });

  it('passes both background and foreground transitions through onAppStateChange', () => {
    const onChange = vi.fn();
    onAppStateChange(onChange);
    stateListener?.({ isActive: false });
    stateListener?.({ isActive: true });
    expect(onChange.mock.calls).toEqual([[false], [true]]);
  });

  it('unsubscribe removes the native listener', async () => {
    const unsubscribe = onAppBackground(vi.fn());
    unsubscribe();
    await Promise.resolve();
    await Promise.resolve();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('unsubscribe before registration settles still removes once resolved', async () => {
    const registration: {
      resolve: ((handle: { remove: typeof remove }) => void) | null;
    } = { resolve: null };
    vi.mocked(App.addListener).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          registration.resolve = resolve as typeof registration.resolve;
        }) as never,
    );
    const unsubscribe = onAppBackground(vi.fn());
    unsubscribe();
    registration.resolve?.({ remove });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
