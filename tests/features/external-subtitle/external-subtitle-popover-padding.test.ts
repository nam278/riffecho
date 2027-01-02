// @vitest-environment happy-dom
/**
 * External-subtitle popover padding (#287/#290): the popover scrolls one
 * padded content wrapper (so the bottom padding is part of the scrollable
 * area) and the settings view does not shrink inside it.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ExternalSubtitleSurface } from '@/features/external-subtitle/components/ExternalSubtitleSurface';
import { pickExternalSubtitleSettings } from '@/lib/external-subtitle-settings';
import { DEFAULT_SETTINGS } from '@/lib/storage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let root: Root | null = null;
let container: HTMLElement | null = null;
let video: HTMLVideoElement | null = null;

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    media: '',
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }));
  vi.stubGlobal('chrome', {
    runtime: { sendMessage: vi.fn(async () => ({ ok: true })) },
  });
  video = document.createElement('video');
  document.body.append(video);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  if (root !== null) {
    await act(async () => root?.unmount());
    root = null;
  }
  container?.remove();
  container = null;
  video?.remove();
  video = null;
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

async function settle(): Promise<void> {
  for (let i = 0; i < 4; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

describe('ExternalSubtitleSurface popover padding', () => {
  it('keeps padding inside the scrollable content in both views', async () => {
    await act(async () => {
      root?.render(
        createElement(ExternalSubtitleSurface, {
          aiConfigured: false,
          aiMode: false,
          aiSignature: '',
          offsetSeconds: 0,
          secondaryOffsetSeconds: 0,
          onAiModeChange: () => {},
          onOffsetChange: () => {},
          onRemoveTrack: () => {},
          onTrackChange: () => {},
          saveError: null,
          secondaryTrack: null,
          settings: pickExternalSubtitleSettings(DEFAULT_SETTINGS),
          shadowRoot: null,
          track: null,
          video: video!,
        }),
      );
    });
    await settle();
    await act(async () => {
      document.querySelector<HTMLElement>('[aria-label="Phụ đề"]')?.click();
    });
    await settle();

    const popover = container!.querySelector<HTMLElement>(
      '#riff-external-subtitle-popover',
    );
    expect(popover).not.toBeNull();
    const content = popover!.querySelector<HTMLElement>(
      '[data-riff-external-subtitle-popover-content]',
    );
    expect(content).not.toBeNull();
    expect(popover!.className).toContain('overflow-y-auto');
    expect(content!.className).toContain('p-3');
    expect(content!.className).toContain('pb-3.5');

    await act(async () => {
      container!
        .querySelector<HTMLElement>('[aria-label="Cài đặt phụ đề ngoài"]')
        ?.click();
    });
    await settle();
    const settings = container!.querySelector<HTMLElement>(
      '[aria-label="Cài đặt phụ đề ngoài"][role="region"]',
    );
    expect(settings).not.toBeNull();
    expect(settings!.className).toContain('shrink-0');
    expect(settings!.className).not.toContain('min-h-0');
    expect(settings!.className).not.toContain('flex-1');
    expect(
      content!.querySelector('[aria-label="Cài đặt phụ đề ngoài"][role="region"]'),
    ).not.toBeNull();
  });
});
