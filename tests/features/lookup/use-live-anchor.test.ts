// @vitest-environment happy-dom
/**
 * Live lookup anchors: cards follow the text/element they opened from on
 * document scroll, scrolls inside a page surface's Shadow DOM, resize, and
 * after a parent card moves (nested cards). No dismissal is involved here.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { useLiveAnchor } from '@/features/lookup/hooks/useLiveAnchor';
import type { LookupAnchor } from '@/lib/lookup';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let latest: LookupAnchor | null = null;
let renders = 0;
const roots: Root[] = [];

function rect(top: number): LookupAnchor {
  return { left: 10, top, right: 120, bottom: top + 14 };
}

function Probe({
  anchor,
  scrollRoot,
}: {
  anchor: LookupAnchor;
  scrollRoot?: EventTarget | null;
}) {
  latest = useLiveAnchor(anchor, scrollRoot);
  renders += 1;
  return null;
}

function renderProbe(anchor: LookupAnchor, scrollRoot?: EventTarget | null) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  return { container, root, scrollRoot, anchor };
}

async function mount(probe: ReturnType<typeof renderProbe>): Promise<void> {
  await act(async () => {
    probe.root.render(
      createElement(Probe, {
        anchor: probe.anchor,
        scrollRoot: probe.scrollRoot,
      }),
    );
  });
}

afterEach(async () => {
  while (roots.length > 0) {
    const root = roots.pop() as Root;
    await act(async () => root.unmount());
  }
  document.body.innerHTML = '';
  latest = null;
  renders = 0;
});

describe('useLiveAnchor', () => {
  it('follows document scroll and non-composed scrolls inside a shadow root', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: 'open' });
    const inner = document.createElement('div');
    shadow.appendChild(inner);

    let top = 10;
    const anchor: LookupAnchor = {
      ...rect(top),
      getRect: () => rect(top),
    };
    const probe = renderProbe(anchor, shadow);
    await mount(probe);

    expect(latest?.top).toBe(10);

    top = 80;
    await act(async () => {
      document.dispatchEvent(new Event('scroll'));
    });
    expect(latest?.top).toBe(80);

    top = 140;
    await act(async () => {
      inner.dispatchEvent(new Event('scroll'));
    });
    expect(latest?.top).toBe(140);
  });

  it('settles without extra renders and re-renders on resize when the rect is unchanged', async () => {
    let calls = 0;
    const anchor: LookupAnchor = {
      ...rect(10),
      getRect: () => {
        calls += 1;
        return rect(10);
      },
    };
    const probe = renderProbe(anchor);
    await mount(probe);
    expect(calls).toBeGreaterThan(0);
    expect(renders).toBe(1);

    await act(async () => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(renders).toBe(2);
    expect(latest?.top).toBe(10);
  });

  it('does not re-render when a new anchor object has the same rect', async () => {
    const next = { ...rect(10) };
    const probe = renderProbe({ ...rect(10), getRect: () => rect(10) });
    await mount(probe);
    expect(renders).toBe(1);

    await act(async () => {
      probe.root.render(
        createElement(Probe, {
          anchor: { ...next, getRect: () => rect(10) },
        }),
      );
    });
    expect(renders).toBe(2);
    expect(latest?.top).toBe(10);
  });

  it('re-measures a nested card after its parent card moves', async () => {
    let parentTop = 20;
    const parentAnchor: LookupAnchor = {
      ...rect(parentTop),
      getRect: () => rect(parentTop),
    };

    function ChildProbe({ anchor }: { anchor: LookupAnchor }) {
      const live = useLiveAnchor(anchor);
      latest = live;
      return createElement('div', {
        'data-child-anchor': '',
        style: { position: 'fixed', top: live.top },
      });
    }

    function ParentProbe({ anchor }: { anchor: LookupAnchor }) {
      const live = useLiveAnchor(anchor);
      const childAnchor: LookupAnchor = {
        ...rect(live.top + 30),
        getRect: () => {
          const parent = document.querySelector<HTMLElement>(
            '[data-parent-anchor]',
          );
          const top = parent
            ? parseFloat(parent.style.top)
            : live.top;
          return rect(top + 30);
        },
      };
      return createElement(
        'div',
        {
          'data-parent-anchor': '',
          style: { position: 'fixed', top: live.top },
        },
        createElement(ChildProbe, { anchor: childAnchor }),
      );
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    await act(async () => {
      root.render(createElement(ParentProbe, { anchor: parentAnchor }));
    });
    expect(
      document.querySelector<HTMLElement>('[data-parent-anchor]')?.style.top,
    ).toBe('20px');
    expect(
      document.querySelector<HTMLElement>('[data-child-anchor]')?.style.top,
    ).toBe('50px');

    parentTop = 100;
    await act(async () => {
      document.dispatchEvent(new Event('scroll'));
    });
    expect(
      document.querySelector<HTMLElement>('[data-parent-anchor]')?.style.top,
    ).toBe('100px');
    expect(
      document.querySelector<HTMLElement>('[data-child-anchor]')?.style.top,
    ).toBe('130px');
  });
});
