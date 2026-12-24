import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  hide: vi.fn(async () => undefined),
  show: vi.fn(async () => undefined),
  setStyle: vi.fn(async () => undefined),
  appAppearance: vi.fn(async () => undefined),
  registered: [] as string[],
  native: { value: true },
  platform: { value: 'ios' },
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => mocks.native.value,
    getPlatform: () => mocks.platform.value,
  },
  registerPlugin: (name: string) => {
    mocks.registered.push(name);
    return { setStyle: mocks.appAppearance };
  },
  SystemBars: {
    hide: mocks.hide,
    show: mocks.show,
    setStyle: mocks.setStyle,
  },
  SystemBarsStyle: { Dark: 'DARK', Light: 'LIGHT', Default: 'DEFAULT' },
}));

import {
  setSystemBarsHidden,
  setSystemBarsStyle,
} from '@/platform/system-bars';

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

describe('setSystemBarsStyle', () => {
  beforeEach(() => {
    mocks.setStyle.mockClear();
    mocks.setStyle.mockResolvedValue(undefined);
    mocks.appAppearance.mockClear();
    mocks.appAppearance.mockResolvedValue(undefined);
    mocks.native.value = true;
    mocks.platform.value = 'ios';
  });

  it('follows the app theme, not the device appearance', async () => {
    // App light on a dark device still needs dark status text.
    await setSystemBarsStyle('light', false);
    await setSystemBarsStyle('dark', true);
    expect(mocks.setStyle.mock.calls).toEqual([
      [{ style: 'LIGHT' }],
      [{ style: 'DARK' }],
    ]);
  });

  it('leaves the `system` theme to the device', async () => {
    await setSystemBarsStyle('system', true);
    await setSystemBarsStyle('system', false);
    expect(mocks.setStyle.mock.calls).toEqual([
      [{ style: 'DEFAULT' }],
      [{ style: 'DEFAULT' }],
    ]);
  });

  it('is a no-op on the web/test platform', async () => {
    mocks.native.value = false;
    await setSystemBarsStyle('light', false);
    expect(mocks.setStyle).not.toHaveBeenCalled();
  });

  it('swallows native failures', async () => {
    mocks.setStyle.mockRejectedValue(new Error('unavailable'));
    await expect(setSystemBarsStyle('dark', true)).resolves.toBeUndefined();
  });

  it('overrides the whole iOS window appearance, system clearing it', async () => {
    expect(mocks.registered).toContain('AppAppearance');
    await setSystemBarsStyle('light', false);
    await setSystemBarsStyle('dark', true);
    await setSystemBarsStyle('system', true);
    expect(mocks.appAppearance.mock.calls).toEqual([
      [{ style: 'light' }],
      [{ style: 'dark' }],
      [{ style: 'system' }],
    ]);
  });

  it('leaves the window alone on Android (status bar style only)', async () => {
    mocks.platform.value = 'android';
    await setSystemBarsStyle('dark', true);
    expect(mocks.setStyle).toHaveBeenCalledTimes(1);
    expect(mocks.appAppearance).not.toHaveBeenCalled();
  });

  it('keeps each native call independent of the other failing', async () => {
    mocks.setStyle.mockRejectedValue(new Error('unavailable'));
    await setSystemBarsStyle('dark', true);
    expect(mocks.appAppearance).toHaveBeenCalledTimes(1);
    mocks.appAppearance.mockRejectedValue(new Error('unimplemented'));
    await expect(setSystemBarsStyle('light', false)).resolves.toBeUndefined();
  });
});
