// @vitest-environment happy-dom
/**
 * The list area above the pinned practice card (ticket I1). On a short panel
 * the card can take all of it, and what is left must not take the focus.
 */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { PanelContent } from '@/app/sidepanel/components/panel-content';
import type { PanelController } from '@/app/sidepanel/use-panel-controller';
import { PRACTICE_MODE_CAPABILITIES } from '@/lib/modes';

type Resize = (entries: { contentRect: { height: number } }[]) => void;
let resize: Resize | null = null;

beforeAll(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(() => {
  vi.unstubAllGlobals();
  resize = null;
  document.body.innerHTML = '';
});

describe('the panel content', () => {
  it.each([
    ['while the video is being written', false],
    ['once the video is done', true],
  ])('keeps room for the recap only %s', async (_name, complete) => {
    const panel = {
      autoScrollPreference: { enabled: false },
      btw: { enabled: false },
      dictation: { complete },
      lookup: { cards: [] },
      lookupPreference: { enabled: true },
      modeCapabilities: PRACTICE_MODE_CAPABILITIES.dictation,
      session: {},
      view: { status: 'no-video' },
    } as unknown as PanelController;
    const root = createRoot(document.body.appendChild(document.createElement('div')));
    await act(async () =>
      root.render(
        createElement(PanelContent, {
          panel,
          failureAlert: null,
          manualPanel: null,
        }),
      ),
    );

    // The attribute is what gives the area its minimum height.
    expect(document.querySelector('main')!.hasAttribute('data-recap')).toBe(complete);

    await act(async () => root.unmount());
  });

  it('is inert only while the pinned card leaves it no height', async () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: Resize) {
          resize = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    const panel = {
      autoScrollPreference: { enabled: false },
      btw: { enabled: false },
      dictation: {},
      lookup: { cards: [] },
      lookupPreference: { enabled: true },
      modeCapabilities: PRACTICE_MODE_CAPABILITIES.practice,
      session: {},
      view: { status: 'no-video' },
    } as unknown as PanelController;
    const root = createRoot(document.body.appendChild(document.createElement('div')));
    await act(async () =>
      root.render(
        createElement(PanelContent, {
          panel,
          failureAlert: null,
          manualPanel: null,
        }),
      ),
    );
    const main = document.querySelector('main')!;
    const sized = (height: number) =>
      act(async () => resize!([{ contentRect: { height } }]));

    expect(main.querySelector('input')).not.toBeNull();
    expect(main.hasAttribute('inert')).toBe(false);
    await sized(0);
    expect(main.hasAttribute('inert')).toBe(true);
    await sized(320);
    expect(main.hasAttribute('inert')).toBe(false);

    await act(async () => root.unmount());
  });
});
