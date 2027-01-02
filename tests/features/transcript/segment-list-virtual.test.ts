// @vitest-environment happy-dom
/**
 * Virtual window for long transcripts on the extension (issue #276):
 * lists above 80 rows render a window + pinned rows instead of every row;
 * short lists keep the plain DOM.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SegmentList } from '@/features/transcript/components/SegmentList';
import type { Segment } from '@/lib/messages';
import type { Progress } from '@/lib/storage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const ROW_HEIGHT = 82;
const VIEWPORT_HEIGHT = 400;
const LIST_TOP = 40;

const progress: Progress = {
  activeSegmentId: null,
  loopMarks: [],
  riffState: {},
  lastOpenedAt: 0,
};

const roots: Root[] = [];

function makeSegments(count: number): Segment[] {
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
    right: 320,
    bottom: top + height,
    width: 320,
    height,
    toJSON: () => ({}),
  } as DOMRect;
}

class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  readonly targets = new Set<Element>();
  constructor(
    private readonly callback: IntersectionObserverCallback,
    readonly options?: IntersectionObserverInit,
  ) {
    FakeIntersectionObserver.instances.push(this);
  }
  observe(target: Element) {
    this.targets.add(target);
  }
  unobserve(target: Element) {
    this.targets.delete(target);
  }
  disconnect() {
    this.targets.clear();
  }
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
  fire(entries: Array<{ target: Element; isIntersecting: boolean }>) {
    this.callback(
      entries.map(
        (entry) =>
          ({
            target: entry.target,
            isIntersecting: entry.isIntersecting,
          }) as IntersectionObserverEntry,
      ),
      this as unknown as IntersectionObserver,
    );
  }
}

async function renderList(
  props: Partial<React.ComponentProps<typeof SegmentList>> & {
    segments: Segment[];
  },
  setupViewport?: (viewport: HTMLElement) => void,
) {
  const viewport = document.createElement('div');
  viewport.setAttribute('data-slot', 'scroll-area-viewport');
  const container = document.createElement('div');
  viewport.appendChild(container);
  document.body.appendChild(viewport);
  setupViewport?.(viewport);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(SegmentList, {
        activeId: null,
        progress,
        onSelect: () => undefined,
        ...props,
      }),
    );
  });
  return { container, viewport, root };
}

function renderedIds(container: HTMLElement): string[] {
  return [...container.querySelectorAll<HTMLElement>('li[data-segment-id]')].map(
    (row) => row.dataset.segmentId ?? '',
  );
}

beforeEach(() => {
  FakeIntersectionObserver.instances = [];
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(
    function (this: HTMLElement) {
      return this.tagName === 'LI' ? ROW_HEIGHT : 0;
    },
  );
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(
    function (this: HTMLElement) {
      return this.getAttribute('data-slot') === 'scroll-area-viewport'
        ? VIEWPORT_HEIGHT
        : 0;
    },
  );
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(
    function (this: HTMLElement) {
      return this.getAttribute('data-slot') === 'scroll-area-viewport'
        ? 320
        : 0;
    },
  );
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      if (this.getAttribute('data-slot') === 'scroll-area-viewport') {
        return rect(0, VIEWPORT_HEIGHT);
      }
      if (this.tagName === 'UL') {
        return rect(LIST_TOP, ROW_HEIGHT);
      }
      if (this.tagName === 'LI') {
        return rect(1_000, ROW_HEIGHT);
      }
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
  vi.unstubAllGlobals();
});

describe('SegmentList virtual window', () => {
  it('renders every row at or below the 80-row threshold', async () => {
    const segments = makeSegments(80);
    const { container } = await renderList({ segments, activeId: 'seg_0' });
    expect(container.querySelectorAll('li')).toHaveLength(80);
    const list = container.querySelector('ul') as HTMLElement;
    expect(list.style.height).toBe('');
    expect(list.querySelector('li')?.style.position).not.toBe('absolute');
  });

  it('renders only a window of a long list', async () => {
    const segments = makeSegments(200);
    const { container } = await renderList({ segments, activeId: 'seg_0' });
    const ids = renderedIds(container);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.length).toBeLessThan(60);
    expect(ids).toContain('seg_0');
    expect(ids).not.toContain('seg_199');
    const list = container.querySelector('ul') as HTMLElement;
    expect(list.style.height).not.toBe('');
    expect(list.querySelector('li')?.style.position).toBe('absolute');
  });

  it('keeps the active row mounted far outside the window', async () => {
    const segments = makeSegments(200);
    const { container } = await renderList({
      segments,
      activeId: 'seg_150',
    });
    const ids = renderedIds(container);
    expect(ids).toContain('seg_150');
    expect(ids).not.toContain('seg_199');
    expect(
      container
        .querySelector('li[data-segment-id="seg_150"]')
        ?.getAttribute('aria-current'),
    ).toBe('true');
  });

  it('keeps lookup/explain pinned rows mounted outside the window', async () => {
    const segments = makeSegments(200);
    const { container } = await renderList({
      segments,
      activeId: 'seg_0',
      pinnedIds: ['seg_120'],
    });
    const ids = renderedIds(container);
    expect(ids).toContain('seg_0');
    expect(ids).toContain('seg_120');
    expect(ids).not.toContain('seg_199');
  });

  it('reveals a new window when the scroll element scrolls', async () => {
    const segments = makeSegments(200);
    const { container, viewport } = await renderList({
      segments,
      activeId: null,
    });
    expect(renderedIds(container)).not.toContain('seg_100');
    await act(async () => {
      viewport.scrollTop = 100 * (ROW_HEIGHT + 6);
      viewport.dispatchEvent(new Event('scroll'));
      await Promise.resolve();
    });
    const ids = renderedIds(container);
    expect(ids.some((id) => Number(id.split('_')[1]) >= 40)).toBe(true);
    expect(ids).not.toContain('seg_0');
    expect(ids).not.toContain('seg_199');
  });

  it('reports visible rows and drops ids whose row leaves the DOM', async () => {
    const segments = makeSegments(200);
    const onVisibleChange = vi.fn();
    const { container, viewport } = await renderList({
      segments,
      activeId: null,
      onVisibleChange,
    });
    const observer = FakeIntersectionObserver.instances.at(-1);
    expect(observer).toBeDefined();
    const row0 = container.querySelector('li[data-segment-id="seg_0"]')!;
    const row1 = container.querySelector('li[data-segment-id="seg_1"]')!;
    await act(async () => {
      observer!.fire([
        { target: row0, isIntersecting: true },
        { target: row1, isIntersecting: true },
      ]);
    });
    expect(onVisibleChange).toHaveBeenLastCalledWith(['seg_0', 'seg_1']);

    await act(async () => {
      viewport.scrollTop = 100 * (ROW_HEIGHT + 6);
      viewport.dispatchEvent(new Event('scroll'));
      await Promise.resolve();
    });
    expect(onVisibleChange).toHaveBeenLastCalledWith([]);
  });

  it('scrolls the pinned playing row into the center of the viewport', async () => {
    const segments = makeSegments(200);
    const scrollBy = vi.fn();
    await renderList(
      {
        segments,
        activeId: 'seg_0',
        playingId: 'seg_150',
        autoScroll: true,
      },
      (viewport) => {
        viewport.scrollBy = scrollBy;
      },
    );
    expect(scrollBy).toHaveBeenCalledWith({ top: 841, behavior: 'smooth' });
  });

  it('plays the right row through its Phát button', async () => {
    const segments = makeSegments(200);
    const onSelect = vi.fn();
    const { container } = await renderList({
      segments,
      activeId: 'seg_0',
      onSelect,
    });
    const button = container.querySelector<HTMLButtonElement>(
      '[data-segment-id="seg_1"] button[aria-label="Phát câu 2"]',
    );
    expect(button).not.toBeNull();
    await act(async () => {
      button?.click();
    });
    expect(onSelect).toHaveBeenCalledWith('seg_1');
  });
});
