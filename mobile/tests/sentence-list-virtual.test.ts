// @vitest-environment happy-dom
/**
 * Virtual window for long transcripts on mobile Luyện/Nghe chép (issue #276):
 * lists above 80 rows render a window + the current row instead of every
 * row; short lists keep the plain DOM and content-visibility classes.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SentenceList } from '@/screens/SentenceList';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const ROW_HEIGHT = 60;
const VIEWPORT_HEIGHT = 400;
const LIST_TOP = 40;

const roots: Root[] = [];

function makeSegments(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: `seg_${index}`,
    startMs: index * 1_000,
    endMs: index * 1_000 + 900,
    text: `row ${index}`,
  }));
}

function rect(top: number, height: number): DOMRect {
  return {
    x: 0,
    y: top,
    top,
    left: 0,
    right: 360,
    bottom: top + height,
    width: 360,
    height,
    toJSON: () => ({}),
  } as DOMRect;
}

async function renderList(
  props: Partial<React.ComponentProps<typeof SentenceList>> & {
    segments: readonly {
      id: string;
      startMs: number;
      endMs: number;
      text: string;
    }[];
  },
) {
  const scroller = document.createElement('div');
  scroller.setAttribute('data-sentence-scroll', '');
  const container = document.createElement('div');
  scroller.appendChild(container);
  document.body.appendChild(scroller);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(SentenceList, {
        currentIndex: 0,
        onPlay: () => undefined,
        ...props,
      }),
    );
  });
  return { container, scroller };
}

function renderedIds(container: HTMLElement): string[] {
  return [...container.querySelectorAll<HTMLElement>('li[data-segment-id]')].map(
    (row) => row.dataset.segmentId ?? '',
  );
}

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(
    function (this: HTMLElement) {
      return this.tagName === 'LI' ? ROW_HEIGHT : 0;
    },
  );
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(
    function (this: HTMLElement) {
      return this.hasAttribute('data-sentence-scroll') ? VIEWPORT_HEIGHT : 0;
    },
  );
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(
    function (this: HTMLElement) {
      return this.hasAttribute('data-sentence-scroll') ? 360 : 0;
    },
  );
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      if (this.hasAttribute('data-sentence-scroll')) {
        return rect(0, VIEWPORT_HEIGHT);
      }
      if (this.tagName === 'UL') return rect(LIST_TOP, ROW_HEIGHT);
      return rect(0, 0);
    },
  );
});

afterEach(async () => {
  while (roots.length > 0) {
    const root = roots.pop() as Root;
    await act(async () => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('SentenceList virtual window', () => {
  it('renders every row at or below the 80-row threshold', async () => {
    const segments = makeSegments(80);
    const { container } = await renderList({ segments, currentIndex: 0 });
    expect(container.querySelectorAll('li')).toHaveLength(80);
    const list = container.querySelector('ul') as HTMLElement;
    expect(list.style.height).toBe('');
    expect(
      container.querySelectorAll('li')[1]?.className,
    ).toContain('[content-visibility:auto]');
  });

  it('renders only a window and keeps the current row mounted', async () => {
    const segments = makeSegments(200);
    const { container } = await renderList({ segments, currentIndex: 120 });
    const ids = renderedIds(container);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.length).toBeLessThan(60);
    expect(ids).toContain('seg_120');
    expect(ids).not.toContain('seg_199');
    const current = container.querySelector(
      'li[data-segment-id="seg_120"]',
    );
    expect(current?.getAttribute('aria-current')).toBe('true');
    expect(current?.className).not.toContain('[content-visibility:auto]');
  });

  it('renders concealed queue rows without leaking sentence text', async () => {
    const segments = makeSegments(200);
    const { container } = await renderList({
      segments,
      currentIndex: 0,
      concealed: true,
    });
    const ids = renderedIds(container);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.length).toBeLessThan(60);
    expect(ids).toContain('seg_0');
    expect(container.textContent).not.toContain('row 0');
    expect(container.textContent).not.toContain('row 1');
  });

  it('scrolls the pinned current row into view', async () => {
    const segments = makeSegments(200);
    const scrolled: Element[] = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this);
    };
    try {
      await renderList({ segments, currentIndex: 120 });
      expect(
        scrolled.some(
          (node) =>
            node.closest('li')?.dataset.segmentId === 'seg_120',
        ),
      ).toBe(true);
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it('plays the right row through its Phát button', async () => {
    const segments = makeSegments(200);
    const onPlay = vi.fn();
    const { container } = await renderList({
      segments,
      currentIndex: 0,
      onPlay,
    });
    const button = container.querySelector<HTMLButtonElement>(
      '[data-segment-id="seg_1"] button[aria-label="Phát câu 2"]',
    );
    expect(button).not.toBeNull();
    await act(async () => {
      button?.click();
    });
    expect(onPlay).toHaveBeenCalledWith(1);
  });

  it('reveals a new window when the list scrolls', async () => {
    const segments = makeSegments(200);
    const { container, scroller } = await renderList({
      segments,
      currentIndex: 0,
      concealed: true,
    });
    expect(renderedIds(container)).not.toContain('seg_100');
    await act(async () => {
      scroller.scrollTop = 100 * (ROW_HEIGHT + 6);
      scroller.dispatchEvent(new Event('scroll'));
      await Promise.resolve();
    });
    const ids = renderedIds(container);
    expect(ids).toContain('seg_100');
    expect(ids).not.toContain('seg_20');
  });
});
