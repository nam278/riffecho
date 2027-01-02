// @vitest-environment happy-dom
/**
 * Xem transcript list on mobile (issue #276): long lists window their rows
 * and pin the active row; short lists keep the pre-virtual DOM and classes.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { XemTranscript } from '@/screens/XemTranscript';
import type { TranscriptStyle } from '@riff/lib/transcript-style';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const ROW_HEIGHT = 88;
const VIEWPORT_HEIGHT = 400;
const LIST_TOP = 4;

const transcriptStyle: TranscriptStyle = {
  en: { fontFamily: 'inter', fontWeight: 700, italic: false, sizePercent: 100 },
  vi: { fontFamily: 'inter', fontWeight: 500, italic: true, sizePercent: 100 },
};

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

async function renderTranscript(
  props: Partial<React.ComponentProps<typeof XemTranscript>> & {
    segments: ReturnType<typeof makeSegments>;
  },
) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(XemTranscript, {
        activeIndex: 0,
        activeViText: null,
        autoScroll: false,
        onPlay: () => undefined,
        playDisabled: false,
        playing: false,
        playerStatus: 'ready',
        transcriptStyle,
        translations: new Map(),
        videoSeen: true,
        watching: true,
        ...props,
      }),
    );
  });
  return container;
}

function renderedIds(container: HTMLElement): string[] {
  return [...container.querySelectorAll<HTMLElement>('li[data-segment-id]')].map(
    (row) => row.dataset.segmentId ?? '',
  );
}

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(
    function (this: HTMLElement) {
      if (this.tagName === 'LI') return ROW_HEIGHT;
      return 0;
    },
  );
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(
    function (this: HTMLElement) {
      return this.hasAttribute('data-xem-scroll') ? VIEWPORT_HEIGHT : 0;
    },
  );
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(
    function (this: HTMLElement) {
      return this.hasAttribute('data-xem-scroll') ? 360 : 0;
    },
  );
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      if (this.hasAttribute('data-xem-scroll')) return rect(0, VIEWPORT_HEIGHT);
      if (this.tagName === 'OL') return rect(LIST_TOP, ROW_HEIGHT);
      return rect(0, 0);
    },
  );
  Element.prototype.scrollIntoView = () => undefined;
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

describe('XemTranscript virtual window', () => {
  it('renders every row at or below the 80-row threshold', async () => {
    const segments = makeSegments(80);
    const container = await renderTranscript({ segments, activeIndex: 0 });
    expect(container.querySelectorAll('li')).toHaveLength(80);
    const list = container.querySelector('ol') as HTMLElement;
    expect(list.className).toContain('space-y-1.5');
    expect(list.className).toContain('scroll-pb-[var(--tab-bar-clearance)]');
    expect(container.querySelectorAll('li')[1]?.className).toContain(
      '[content-visibility:auto]',
    );
  });

  it('renders only a window and keeps the active row mounted', async () => {
    const segments = makeSegments(200);
    const container = await renderTranscript({ segments, activeIndex: 0 });
    const ids = renderedIds(container);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.length).toBeLessThan(60);
    expect(ids).toContain('seg_0');
    expect(ids).not.toContain('seg_199');
    expect(
      container
        .querySelector('li[data-segment-id="seg_0"]')
        ?.getAttribute('aria-current'),
    ).toBe('true');
  });

  it('keeps the new active row mounted when the video moves far ahead', async () => {
    const segments = makeSegments(200);
    const container = await renderTranscript({ segments, activeIndex: 0 });
    const root = roots.at(-1) as Root;
    await act(async () => {
      root.render(
        createElement(XemTranscript, {
          activeIndex: 120,
          activeViText: null,
          autoScroll: false,
          onPlay: () => undefined,
          playDisabled: false,
          playing: false,
          playerStatus: 'ready',
          segments,
          transcriptStyle,
          translations: new Map(),
          videoSeen: true,
          watching: true,
        }),
      );
    });
    const ids = renderedIds(container);
    expect(ids).toContain('seg_120');
    expect(ids).not.toContain('seg_199');
    expect(
      container
        .querySelector('li[data-segment-id="seg_120"]')
        ?.getAttribute('aria-current'),
    ).toBe('true');
  });

  it('scrolls the pinned active row into view when the video moves far ahead', async () => {
    const segments = makeSegments(200);
    const scrolled: Element[] = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this);
    };
    try {
      const container = await renderTranscript({
        segments,
        activeIndex: 0,
        autoScroll: true,
        playing: true,
        videoSeen: true,
        watching: true,
      });
      scrolled.length = 0;
      const root = roots.at(-1) as Root;
      await act(async () => {
        root.render(
          createElement(XemTranscript, {
            activeIndex: 120,
            activeViText: null,
            autoScroll: true,
            onPlay: () => undefined,
            playDisabled: false,
            playing: true,
            playerStatus: 'ready',
            segments,
            transcriptStyle,
            translations: new Map(),
            videoSeen: true,
            watching: true,
          }),
        );
      });
      const row = container.querySelector('li[data-segment-id="seg_120"]');
      expect(row).not.toBeNull();
      expect(scrolled.some((node) => node === row || row?.contains(node))).toBe(
        true,
      );
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it('plays the right row through its Phát button', async () => {
    const segments = makeSegments(200);
    const onPlay = vi.fn();
    const container = await renderTranscript({
      segments,
      activeIndex: 0,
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

  it('shows the translation for a rendered row', async () => {
    const segments = makeSegments(200);
    const container = await renderTranscript({
      segments,
      activeIndex: 0,
      translations: new Map([['seg_0', 'Câu thứ nhất']]),
    });
    const row = container.querySelector('li[data-segment-id="seg_0"]');
    expect(row?.textContent).toContain('Câu thứ nhất');
  });

  it('reveals a new window when Xem scrolls', async () => {
    const segments = makeSegments(200);
    const container = await renderTranscript({ segments, activeIndex: 0 });
    const scroller = container.querySelector(
      '[data-xem-scroll]',
    ) as HTMLElement;
    expect(renderedIds(container)).not.toContain('seg_100');
    await act(async () => {
      scroller.scrollTop = 100 * (ROW_HEIGHT + 6);
      scroller.dispatchEvent(new Event('scroll'));
      await Promise.resolve();
    });
    const ids = renderedIds(container);
    expect(ids).toContain('seg_100');
    expect(ids).toContain('seg_0');
    expect(ids).not.toContain('seg_20');
  });
});
