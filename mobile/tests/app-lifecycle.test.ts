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

import { onAppBackground } from '@/platform/app-lifecycle';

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

  it('unsubscribe removes the native listener', async () => {
    const unsubscribe = onAppBackground(vi.fn());
    unsubscribe();
    await Promise.resolve();
    await Promise.resolve();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
