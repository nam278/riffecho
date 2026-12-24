// @vitest-environment happy-dom
/**
 * An on-screen keyboard that shrinks only the visual viewport (iOS): every
 * bottom sheet keeps to what is left of the screen (mobile spec §6.8).
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BottomSheet } from '@/app/BottomSheet';

import { parts } from './support-sheet';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const SCREEN = 852;
const viewport = Object.assign(new EventTarget(), {
  height: SCREEN,
  offsetTop: 0,
  scale: 1,
});
/** The layout viewport, which iOS leaves alone and Android shrinks. */
let layout = SCREEN;
const original = window.visualViewport;
let root: Root | null = null;

beforeEach(() => {
  Object.assign(viewport, { height: SCREEN, offsetTop: 0, scale: 1 });
  layout = SCREEN;
  Object.defineProperty(window, 'visualViewport', {
    configurable: true,
    value: viewport,
  });
  Object.defineProperty(document.documentElement, 'clientHeight', {
    configurable: true,
    get: () => layout,
  });
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  Object.defineProperty(window, 'visualViewport', {
    configurable: true,
    value: original,
  });
  delete (document.documentElement as { clientHeight?: number }).clientHeight;
});

async function open(onClose = vi.fn()) {
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () =>
    root!.render(
      createElement(BottomSheet, {
        onClose,
        title: 'Hỏi AI',
        children: createElement('textarea'),
      }),
    ),
  );
}

async function move(
  patch: Partial<Pick<typeof viewport, 'height' | 'offsetTop' | 'scale'>>,
  type: 'resize' | 'scroll' = 'resize',
) {
  Object.assign(viewport, patch);
  await act(async () => {
    viewport.dispatchEvent(new Event(type));
  });
}

const held = () => {
  const { top, height, bottom } = parts().layer.style;
  return { top, height, bottom };
};
const FREE = { top: '', height: '', bottom: '' };
const KEYBOARD = { height: 486, offsetTop: 366 };

describe('a bottom sheet and the keyboard', () => {
  it('is left alone while nothing covers the screen', async () => {
    await open();
    expect(held()).toEqual(FREE);
  });

  it('keeps to the visible part as the keyboard comes, pans and goes', async () => {
    await open();
    await move(KEYBOARD);
    expect(held()).toEqual({ top: '366px', height: '486px', bottom: 'auto' });

    await move({ offsetTop: 300 }, 'scroll');
    expect(held().top).toBe('300px');

    await move({ height: SCREEN, offsetTop: 0 });
    expect(held()).toEqual(FREE);
  });

  it('starts there when opened with the keyboard already up', async () => {
    Object.assign(viewport, KEYBOARD);
    await open();
    expect(held().height).toBe('486px');
  });

  it('is left alone where the keyboard shrinks the screen itself', async () => {
    await open();
    layout = 486;
    await move({ height: 486 });
    expect(held()).toEqual(FREE);
  });

  it('does not chase a pinched zoom', async () => {
    await open();
    await move({ height: 426, offsetTop: 100, scale: 2 });
    expect(held()).toEqual(FREE);
  });

  it('does not move while it is closing', async () => {
    await open();
    await move(KEYBOARD);
    await act(async () => parts().close.click());
    // The field losing focus puts the keyboard away under the leaving sheet.
    await move({ height: SCREEN, offsetTop: 0 });
    expect(held().height).toBe('486px');
  });

  it('measures its height from the sheet layer, not the screen', async () => {
    await open();
    expect(parts().layer.className).toContain('[container-type:size]');
    expect(parts().panel.className).toContain('max-h-[85%]');
    expect(parts().panel.className).not.toContain('dvh');
  });

  it('lets go of the viewport when it closes', async () => {
    const remove = vi.spyOn(viewport, 'removeEventListener');
    await open();
    await act(async () => root!.unmount());
    root = null;
    expect(remove.mock.calls.map(([type]) => type)).toContain('scroll');
  });
});
