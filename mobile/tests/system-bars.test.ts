import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  hide: vi.fn(async () => undefined),
  show: vi.fn(async () => undefined),
  native: { value: true },
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => mocks.native.value },
  SystemBars: { hide: mocks.hide, show: mocks.show },
}));

import { setSystemBarsHidden } from '@/platform/system-bars';

describe('setSystemBarsHidden', () => {
  beforeEach(() => {
    mocks.hide.mockClear();
    mocks.show.mockClear();
    mocks.hide.mockResolvedValue(undefined);
    mocks.show.mockResolvedValue(undefined);
    mocks.native.value = true;
  });

  it('hides and shows the native system bars', async () => {
    await setSystemBarsHidden(true);
    await setSystemBarsHidden(false);
    expect(mocks.hide).toHaveBeenCalledTimes(1);
    expect(mocks.show).toHaveBeenCalledTimes(1);
  });

  it('is a no-op on the web/test platform', async () => {
    mocks.native.value = false;
    await setSystemBarsHidden(true);
    await setSystemBarsHidden(false);
    expect(mocks.hide).not.toHaveBeenCalled();
    expect(mocks.show).not.toHaveBeenCalled();
  });

  it('swallows native failures so fullscreen still works', async () => {
    mocks.hide.mockRejectedValue(new Error('unavailable'));
    mocks.show.mockRejectedValue(new Error('unavailable'));
    await expect(setSystemBarsHidden(true)).resolves.toBeUndefined();
    await expect(setSystemBarsHidden(false)).resolves.toBeUndefined();
  });
});
