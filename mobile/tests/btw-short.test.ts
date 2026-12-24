// @vitest-environment happy-dom
/**
 * Hỏi AI when space is short (large text, landscape, keyboard): the middle
 * scrolls as one. happy-dom lays nothing out, so the sizes are told.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { BtwSheet } from '@/screens/BtwSheet';

import { parts } from './support-sheet';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let root: Root | null = null;
/** What the middle of the sheet has to show its parts in. */
let room = 1000;
let resized: (() => void)[] = [];
const realObserver = globalThis.ResizeObserver;

beforeEach(() => {
  resized = [];
  globalThis.ResizeObserver = class {
    constructor(callback: () => void) {
      resized.push(callback);
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get(this: HTMLElement) {
      return this.hasAttribute('data-sheet-body') ? room : 0;
    },
  });
  // Every block in the middle is 80px tall.
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get(this: HTMLElement) {
      return this.parentElement?.hasAttribute('data-sheet-body') ? 80 : 0;
    },
  });
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  globalThis.ResizeObserver = realObserver;
  delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight;
  delete (HTMLElement.prototype as { offsetHeight?: number }).offsetHeight;
});

async function open() {
  root = createRoot(document.body.appendChild(document.createElement('div')));
  const noop = () => {};
  await act(async () =>
    root!.render(
      createElement(BtwSheet, {
        conversation: {
          messages: [],
          status: 'idle',
          failure: null,
          failedPractice: null,
          draft: '',
          context: 'none',
          locked: false,
          practice: { video: true, start: noop },
        } as never,
        canRiff: true,
        canVideo: true,
        providerLabel: 'Gemini',
        triggerRef: { current: null },
        onClose: noop,
        onDraftChange: noop,
        onContextChange: noop,
        onSend: noop,
        onStop: noop,
        onNewChat: noop,
      }),
    ),
  );
}

const log = () => document.querySelector<HTMLElement>('[role="region"]')!;
const note = () =>
  Array.from(document.querySelectorAll('p')).find((node) =>
    node.textContent?.startsWith('Gửi câu hỏi, lịch sử và ngữ cảnh'),
  )!;

describe('Hỏi AI when space is short', () => {
  it('keeps the chat scrolling by itself where there is room', async () => {
    await open();

    expect(log().className).toContain('overflow-y-auto');
    expect(parts().footer!.contains(note())).toBe(true);
  });

  it('lets the whole middle scroll as one where there is none', async () => {
    room = 100;
    await open();

    expect(log().className).not.toContain('overflow-y-auto');
    expect(log().className).toContain('shrink-0');
    // The footnote makes room for the middle, staying above the field.
    expect(parts().body.contains(note())).toBe(true);
    expect(parts().footer!.contains(document.querySelector('textarea'))).toBe(
      true,
    );
    room = 1000;
  });

  it('follows the screen as the keyboard comes and goes', async () => {
    await open();
    await act(async () => {
      room = 100;
      resized.forEach((callback) => callback());
    });
    expect(log().className).not.toContain('overflow-y-auto');

    await act(async () => {
      room = 1000;
      resized.forEach((callback) => callback());
    });
    expect(log().className).toContain('overflow-y-auto');
  });

  it('does not flip back and forth where the heights round apart', async () => {
    await open();
    const resize = async (height: number) => {
      await act(async () => {
        room = height;
        resized.forEach((callback) => callback());
      });
    };
    const short = () => !log().className.includes('overflow-y-auto');
    await resize(100);
    // Every block but the chat is 80px; the empty chat asks for nothing.
    const needed = 80 * (parts().body.children.length - 1);

    await resize(needed + 2);
    expect(short()).toBe(true);
    await resize(needed + 5);
    expect(short()).toBe(false);
    room = 1000;
  });

  it('counts only what a small chat holds, not a full one', async () => {
    let held = 100;
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get: () => held,
    });
    // Room for the three other blocks (no CSS hides the live line here) and
    // 100px of chat: enough for a chat of that much.
    room = 80 * 3 + 100;
    await open();
    expect(log().className).toContain('overflow-y-auto');

    // The same room for a chat that goes on is a peephole.
    held = 2000;
    await act(async () => resized.forEach((callback) => callback()));
    expect(log().className).not.toContain('overflow-y-auto');
    room = 1000;
    delete (HTMLElement.prototype as { scrollHeight?: number }).scrollHeight;
  });

  it('may use the whole height of a short screen', async () => {
    await open();

    expect(parts().panel.className).toContain(
      '[@container(max-height:500px)]:max-h-',
    );
  });
});
