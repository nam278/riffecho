// @vitest-environment happy-dom
/**
 * External-subtitle style draft (#287): edits update the preview/overlay
 * immediately, persist debounced, coalesce rapid slider ticks and never let a
 * stale broadcast overwrite a newer local edit.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  EXTERNAL_SUBTITLE_BOTTOM_SAVE_ERROR,
  EXTERNAL_SUBTITLE_STYLE_SAVE_ERROR,
  useExternalSubtitleStyleDraft,
} from '@/features/external-subtitle/hooks/useExternalSubtitleStyleDraft';
import {
  createDefaultPageSubtitleStyle,
  type PageSubtitleStyle,
} from '@/lib/page-subtitle-style';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

type Latest = ReturnType<typeof useExternalSubtitleStyleDraft>;

let root: Root | null = null;
let container: HTMLElement | null = null;
let latest: Latest;

type DraftOptions = {
  remoteBottomPercent?: number;
  saveBottomPercent?: (value: number) => Promise<boolean>;
};

function Probe({
  remoteStyle,
  saveStyle,
  delayMs = 150,
  remoteBottomPercent,
  saveBottomPercent,
}: {
  remoteStyle: PageSubtitleStyle;
  saveStyle: (style: PageSubtitleStyle) => Promise<boolean>;
  delayMs?: number;
  remoteBottomPercent?: number;
  saveBottomPercent?: (value: number) => Promise<boolean>;
}) {
  latest = useExternalSubtitleStyleDraft({
    remoteStyle,
    saveStyle,
    delayMs,
    remoteBottomPercent,
    saveBottomPercent,
  });
  return null;
}

function style(overrides: Partial<PageSubtitleStyle> = {}): PageSubtitleStyle {
  return { ...createDefaultPageSubtitleStyle(), ...overrides };
}

async function render(
  remoteStyle: PageSubtitleStyle,
  saveStyle: (style: PageSubtitleStyle) => Promise<boolean>,
  options: DraftOptions = {},
) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(Probe, { remoteStyle, saveStyle, ...options }));
  });
}

async function rerender(
  remoteStyle: PageSubtitleStyle,
  saveStyle: (style: PageSubtitleStyle) => Promise<boolean>,
  options: DraftOptions = {},
) {
  await act(async () => {
    root?.render(createElement(Probe, { remoteStyle, saveStyle, ...options }));
  });
}

async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(async () => {
  if (root !== null) {
    await act(async () => root?.unmount());
    root = null;
  }
  container?.remove();
  container = null;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('useExternalSubtitleStyleDraft', () => {
  it('updates the preview immediately and debounces persistence', async () => {
    const saveStyle = vi.fn(async () => true);
    const initial = style();
    await render(initial, saveStyle);

    const next = style();
    next.en = { ...next.en, italic: true };
    await act(async () => {
      latest.changeStyle(next);
    });

    expect(latest.style.en.italic).toBe(true);
    expect(saveStyle).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(149);
    });
    expect(saveStyle).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    await flushMicrotasks();
    expect(saveStyle).toHaveBeenCalledTimes(1);
    expect(saveStyle).toHaveBeenCalledWith(next);
    expect(latest.error).toBeNull();
  });

  it('coalesces rapid slider ticks into the last style', async () => {
    const saveStyle = vi.fn(async () => true);
    await render(style(), saveStyle);

    const first = style();
    first.en = { ...first.en, sizePercent: 110 };
    const second = style();
    second.en = { ...second.en, sizePercent: 125 };

    await act(async () => {
      latest.changeStyle(first);
      vi.advanceTimersByTime(80);
      latest.changeStyle(second);
      vi.advanceTimersByTime(149);
    });
    expect(saveStyle).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    await flushMicrotasks();
    expect(saveStyle).toHaveBeenCalledTimes(1);
    expect(saveStyle).toHaveBeenCalledWith(second);
  });

  it('keeps a newer local edit when a stale broadcast or save response arrives', async () => {
    let resolveFirst: (ok: boolean) => void = () => {};
    const saveStyle = vi
      .fn<(style: PageSubtitleStyle) => Promise<boolean>>()
      .mockImplementationOnce(
        () =>
          new Promise<boolean>((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockResolvedValue(true);
    const initial = style();
    await render(initial, saveStyle);

    const first = style();
    first.en = { ...first.en, sizePercent: 120 };
    await act(async () => {
      latest.changeStyle(first);
      vi.advanceTimersByTime(150);
    });
    await flushMicrotasks();
    expect(saveStyle).toHaveBeenCalledTimes(1);

    const second = style();
    second.en = { ...second.en, sizePercent: 140 };
    await act(async () => {
      latest.changeStyle(second);
      vi.advanceTimersByTime(150);
    });
    // Still the first request in flight; the newer edit waits for it.
    expect(saveStyle).toHaveBeenCalledTimes(1);
    expect(latest.style.en.sizePercent).toBe(140);

    // The first save broadcasts while the newer draft is pending: keep it.
    await rerender(first, saveStyle);
    expect(latest.style.en.sizePercent).toBe(140);

    await act(async () => {
      resolveFirst(true);
    });
    await flushMicrotasks();
    await act(async () => {
      vi.advanceTimersByTime(0);
    });
    await flushMicrotasks();
    expect(saveStyle).toHaveBeenCalledTimes(2);
    expect(saveStyle).toHaveBeenLastCalledWith(second);
  });

  it('adopts a remote style change when nothing is pending', async () => {
    const saveStyle = vi.fn(async () => true);
    await render(style(), saveStyle);
    const remote = style();
    remote.vi = { ...remote.vi, fontFamily: 'serif' };

    await rerender(remote, saveStyle);
    expect(latest.style.vi.fontFamily).toBe('serif');
    expect(saveStyle).not.toHaveBeenCalled();
  });

  it('reports a save failure without losing the local draft', async () => {
    const saveStyle = vi.fn(async () => false);
    await render(style(), saveStyle);
    const next = style();
    next.vi = { ...next.vi, fontWeight: 600 };

    await act(async () => {
      latest.changeStyle(next);
      vi.advanceTimersByTime(150);
    });
    await flushMicrotasks();

    expect(latest.error).toBe(EXTERNAL_SUBTITLE_STYLE_SAVE_ERROR);
    expect(latest.style.vi.fontWeight).toBe(600);
  });

  it('debounces and saves the bottom percent independently, including reset to 0', async () => {
    const saveStyle = vi.fn(async () => true);
    const saveBottomPercent = vi.fn(async () => true);
    await render(style(), saveStyle, {
      remoteBottomPercent: 0,
      saveBottomPercent,
    });
    expect(latest.bottomPercent).toBe(0);

    await act(async () => {
      latest.changeBottomPercent(25);
    });
    expect(latest.bottomPercent).toBe(25);
    expect(saveBottomPercent).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(149);
    });
    expect(saveBottomPercent).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    await flushMicrotasks();
    expect(saveBottomPercent).toHaveBeenCalledWith(25);
    expect(saveStyle).not.toHaveBeenCalled();
    expect(latest.bottomError).toBeNull();

    await act(async () => {
      latest.changeBottomPercent(0);
      vi.advanceTimersByTime(150);
    });
    await flushMicrotasks();
    expect(saveBottomPercent).toHaveBeenLastCalledWith(0);
  });

  it('adopts a remote bottom percent only when nothing is pending and reports failure', async () => {
    const saveStyle = vi.fn(async () => true);
    const saveBottomPercent = vi
      .fn<(value: number) => Promise<boolean>>()
      .mockResolvedValue(false);
    await render(style(), saveStyle, {
      remoteBottomPercent: 10,
      saveBottomPercent,
    });
    expect(latest.bottomPercent).toBe(10);

    await rerender(style(), saveStyle, {
      remoteBottomPercent: 20,
      saveBottomPercent,
    });
    expect(latest.bottomPercent).toBe(20);

    await act(async () => {
      latest.changeBottomPercent(30);
      vi.advanceTimersByTime(150);
    });
    await flushMicrotasks();
    expect(latest.bottomError).toBe(EXTERNAL_SUBTITLE_BOTTOM_SAVE_ERROR);
    expect(latest.bottomPercent).toBe(30);
  });
});
