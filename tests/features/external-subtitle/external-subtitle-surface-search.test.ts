// @vitest-environment happy-dom
/**
 * External-subtitle popover search input (#285/#288): never auto-filled from
 * the page title/og:title; it starts empty and only reflects manual typing.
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

beforeEach(() => {
  document.title = 'The Wrong Auto Title | MovieSite';
  const og = document.createElement('meta');
  og.setAttribute('property', 'og:title');
  og.setAttribute('content', 'The Wrong Og Title');
  document.head.append(og);
  const site = document.createElement('meta');
  site.setAttribute('property', 'og:site_name');
  site.setAttribute('content', 'MovieSite');
  document.head.append(site);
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
});

afterEach(async () => {
  if (root !== null) {
    await act(async () => root?.unmount());
    root = null;
  }
  container?.remove();
  container = null;
  document.head.replaceChildren();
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

describe('ExternalSubtitleSurface search input', () => {
  it('starts empty even when the page has title and og:title and only takes manual typing', async () => {
    const video = document.createElement('video');
    document.body.append(video);
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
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
          video,
        }),
      );
    });
    await settle();

    await act(async () => {
      document
        .querySelector<HTMLElement>('[aria-label="Phụ đề"]')
        ?.click();
    });
    await settle();

    const input = container.querySelector<HTMLInputElement>(
      'input[aria-label="Tên phim để tìm phụ đề"]',
    );
    expect(input).not.toBeNull();
    expect(input?.placeholder).toBe('Nhập tên phim…');
    expect(input?.value).toBe('');

    const set = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!;
    await act(async () => {
      set.call(input, 'Manual Movie');
      input!.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(input?.value).toBe('Manual Movie');
  });
});
