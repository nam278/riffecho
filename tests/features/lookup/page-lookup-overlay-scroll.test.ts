// @vitest-environment happy-dom
/**
 * Scrolling the page (or any scroller) must keep an open lookup card and the
 * sentence explanation offer in place; only outside gestures, Escape,
 * navigation or an explicit close dismiss them.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PageLookupOverlay } from '@/features/lookup/components/PageLookupOverlay';
import type { PageLookupSettings } from '@/lib/lookup-settings';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const SENTENCE = 'Climate talks resume today in the capital.';
const SETTINGS: PageLookupSettings = {
  lookupEnabled: true,
  lookupSelection: true,
  lookupDoubleClick: true,
  lookupAutoOpen: true,
  lookupPage: true,
  pauseVideoOnLookup: true,
  theme: 'light',
  themeStyle: 'notebook',
  translationEnabled: false,
  translationSource: 'auto',
  preferAiOverOnDevice: false,
  aiSignature: 'gemini|model|low|key',
  aiConfigured: true,
};

let root: Root | null = null;
let container: HTMLElement | null = null;

beforeEach(() => {
  if (typeof window.matchMedia !== 'function') {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  }
});

afterEach(async () => {
  if (root !== null) {
    await act(async () => root?.unmount());
  }
  root = null;
  container?.remove();
  container = null;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function renderOverlay(): Promise<void> {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(
      createElement(PageLookupOverlay, { settings: SETTINGS, enabled: true }),
    );
  });
}

function selectSentence(element: HTMLElement): void {
  const range = {
    getClientRects: () => [{ left: 10, top: 10, right: 220, bottom: 24 }],
  };
  vi.spyOn(window, 'getSelection').mockReturnValue({
    isCollapsed: false,
    toString: () => SENTENCE,
    anchorNode: element,
    focusNode: element,
    getRangeAt: () => range,
  } as unknown as Selection);
}

describe('PageLookupOverlay scroll dismissal', () => {
  it('keeps the lookup card open when the page scrolls', async () => {
    await renderOverlay();
    const paragraph = document.createElement('p');
    paragraph.textContent = SENTENCE;
    document.body.appendChild(paragraph);
    selectSentence(paragraph);

    await act(async () => {
      paragraph.dispatchEvent(
        new PointerEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 10 }),
      );
      document.dispatchEvent(
        new MouseEvent('mouseup', {
          bubbles: true,
          button: 0,
          detail: 2,
          clientX: 10,
          clientY: 10,
        }),
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    // The sentence-like selection opened the explanation offer.
    expect(document.querySelector('[data-sentence-explain]')).not.toBeNull();

    await act(async () => {
      document.dispatchEvent(new Event('scroll'));
      window.dispatchEvent(new Event('scroll'));
      paragraph.dispatchEvent(new Event('scroll'));
    });

    expect(document.querySelector('[data-sentence-explain]')).not.toBeNull();
  });

  it('keeps an open lookup card in place when the page scrolls', async () => {
    const settings = { ...SETTINGS, aiConfigured: false };
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root?.render(
        createElement(PageLookupOverlay, { settings, enabled: true }),
      );
    });
    const paragraph = document.createElement('p');
    paragraph.textContent = 'renewable';
    document.body.appendChild(paragraph);
    const range = {
      getClientRects: () => [{ left: 10, top: 10, right: 80, bottom: 24 }],
    };
    vi.spyOn(window, 'getSelection').mockReturnValue({
      isCollapsed: false,
      toString: () => 'renewable',
      anchorNode: paragraph,
      focusNode: paragraph,
      getRangeAt: () => range,
    } as unknown as Selection);
    vi.stubGlobal('chrome', {
      runtime: { sendMessage: vi.fn(async () => ({ ok: true })) },
    });

    await act(async () => {
      paragraph.dispatchEvent(
        new PointerEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 10 }),
      );
      document.dispatchEvent(
        new MouseEvent('mouseup', {
          bubbles: true,
          button: 0,
          detail: 2,
          clientX: 10,
          clientY: 10,
        }),
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(document.querySelector('[data-lookup-card-id]')).not.toBeNull();

    await act(async () => {
      document.dispatchEvent(new Event('scroll'));
      window.dispatchEvent(new Event('scroll'));
    });

    expect(document.querySelector('[data-lookup-card-id]')).not.toBeNull();
  });
});
