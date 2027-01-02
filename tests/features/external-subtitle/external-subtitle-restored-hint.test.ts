// @vitest-environment happy-dom
/**
 * Saved-subtitle restore hint (#291): the popover shows a short status line
 * when the track came from the saved page record, and clears it once the
 * content script reports a user change.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ExternalSubtitleSurface } from '@/features/external-subtitle/components/ExternalSubtitleSurface';
import { pickExternalSubtitleSettings } from '@/lib/external-subtitle-settings';
import { DEFAULT_SETTINGS } from '@/lib/storage';
import type { ExternalSubtitleTrack } from '@/lib/external-subtitle';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let root: Root | null = null;
let container: HTMLElement | null = null;
let video: HTMLVideoElement | null = null;

const track: ExternalSubtitleTrack = {
  name: 'movie.en.srt',
  cues: [{ startMs: 1_000, endMs: 2_000, text: 'Hello there' }],
};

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

async function renderSurface(restoredFromSaved: boolean): Promise<void> {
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
        restoredFromSaved,
        saveError: null,
        secondaryTrack: null,
        settings: pickExternalSubtitleSettings(DEFAULT_SETTINGS),
        shadowRoot: null,
        track,
        video: video!,
      }),
    );
  });
  await settle();
}

describe('ExternalSubtitleSurface restored hint', () => {
  it('shows “Đã khôi phục phụ đề đã lưu” when restored and clears it on change', async () => {
    await renderSurface(true);
    await act(async () => {
      document.querySelector<HTMLElement>('[aria-label="Phụ đề"]')?.click();
    });
    await settle();
    const status = [...container!.querySelectorAll('[role="status"]')].find(
      (node) => node.textContent?.includes('Đã khôi phục phụ đề đã lưu'),
    );
    expect(status).toBeTruthy();

    await renderSurface(false);
    expect(container!.textContent).not.toContain(
      'Đã khôi phục phụ đề đã lưu',
    );
  });
});
