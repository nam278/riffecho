// @vitest-environment happy-dom
import {
  act,
  createElement,
  useRef,
  type ReactElement,
} from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { useSwipe, type SwipePlan } from '@/app/use-swipe';

beforeAll(() => vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true));

let root: Root | null = null;
let host: HTMLElement | null = null;

beforeEach(() => {
  vi.useFakeTimers();
  window.innerWidth = 400;
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
  host = null;
  document.body.innerHTML = '';
  vi.useRealTimers();
});

function mount(plan: SwipePlan, child?: ReactElement): HTMLDivElement {
  function Harness() {
    const ref = useRef<HTMLDivElement>(null);
    useSwipe(ref, plan);
    return createElement(
      'div',
      { id: 'surface', ref },
      child ?? createElement('p', { id: 'text' }, 'sentence'),
    );
  }
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  act(() => root?.render(createElement(Harness)));
  return host.querySelector('#surface') as HTMLDivElement;
}

function touch(element: Element, type: string, x: number, y = 300) {
  const event = new Event(type, { bubbles: true });
  const points = [{ clientX: x, clientY: y }];
  Object.assign(event, {
    touches: type === 'touchend' ? [] : points,
    changedTouches: points,
  });
  element.dispatchEvent(event);
}

const run = (ms = 1000) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

describe('swipe across a screen', () => {
  it('follows the finger and slides the screen out and the next one in', async () => {
    const moved = vi.fn();
    const plan = vi.fn<SwipePlan>(() => ({ run: moved }));
    const surface = mount(plan);

    act(() => {
      touch(surface, 'touchstart', 100);
      touch(surface, 'touchmove', 180);
    });
    expect(plan).toHaveBeenCalledWith('right', 100);
    expect(surface.style.transform).toBe('translate3d(80px, 0, 0)');

    act(() => {
      touch(surface, 'touchmove', 260);
    });
    expect(surface.style.transform).toBe('translate3d(160px, 0, 0)');

    act(() => {
      touch(surface, 'touchend', 260);
    });
    expect(surface.style.transform).toBe('translate3d(400px, 0, 0)');

    await run(80);
    expect(moved).toHaveBeenCalledTimes(1);
    expect(surface.style.transform).toBe('translate3d(400px, 0, 0)');

    await run(40);
    expect(surface.style.transform).toBe('translate3d(0px, 0, 0)');

    await run(160);
    expect(surface.style.transform).toBe('');
    expect(surface.style.transition).toBe('');
  });

  it('slides left on a leftward drag', async () => {
    const moved = vi.fn();
    const surface = mount(() => ({ run: moved }));
    act(() => {
      touch(surface, 'touchstart', 300);
      touch(surface, 'touchmove', 220);
    });
    expect(surface.style.transform).toBe('translate3d(-80px, 0, 0)');
    await act(async () => {
      touch(surface, 'touchmove', 140);
      touch(surface, 'touchend', 140);
    });
    expect(surface.style.transform).toBe('translate3d(-400px, 0, 0)');
    await run();
    expect(moved).toHaveBeenCalledTimes(1);
    expect(surface.style.transform).toBe('');
  });

  it('springs back on a short drag without navigating', async () => {
    const moved = vi.fn();
    const surface = mount(() => ({ run: moved }));
    act(() => {
      touch(surface, 'touchstart', 100);
      touch(surface, 'touchmove', 120);
      touch(surface, 'touchend', 120);
    });
    expect(moved).not.toHaveBeenCalled();
    await run(200);
    expect(surface.style.transform).toBe('');
    expect(moved).not.toHaveBeenCalled();
  });

  it('only lets a resist drag give way a quarter of the way and spring back', async () => {
    const surface = mount(() => 'resist');
    act(() => {
      touch(surface, 'touchstart', 100);
      touch(surface, 'touchmove', 200);
    });
    expect(surface.style.transform).toBe('translate3d(25px, 0, 0)');
    await act(async () => {
      touch(surface, 'touchmove', 300);
      touch(surface, 'touchend', 300);
    });
    await run();
    expect(surface.style.transform).toBe('');
  });

  it('ignores mostly vertical movements so scrolling stays a scroll', () => {
    const plan = vi.fn<SwipePlan>(() => {
      throw new Error('should not plan a scroll');
    });
    const surface = mount(plan);
    act(() => {
      touch(surface, 'touchstart', 100, 100);
      touch(surface, 'touchmove', 105, 200);
      touch(surface, 'touchend', 105, 200);
    });
    expect(plan).not.toHaveBeenCalled();
    expect(surface.style.transform).toBe('');
  });

  it('leaves drags inside own-drag controls and dialogs alone', () => {
    const plan = vi.fn<SwipePlan>(() => ({ run: vi.fn() }));
    const surface = mount(
      plan,
      createElement(
        'div',
        { 'data-own-drag': '' },
        createElement('p', { id: 'owner' }, 'video'),
        createElement('div', { role: 'dialog' }, createElement('p', { id: 'sheet' }, 'sheet')),
      ),
    );
    for (const id of ['owner', 'sheet']) {
      act(() => {
        const target = surface.querySelector(`#${id}`) as HTMLElement;
        touch(target, 'touchstart', 100);
        touch(target, 'touchmove', 260);
        touch(target, 'touchend', 260);
      });
    }
    expect(plan).not.toHaveBeenCalled();
    expect(surface.style.transform).toBe('');
  });

  it('finishes a drag whose touched element was replaced on the way', async () => {
    const moved = vi.fn();
    const surface = mount(
      () => ({ run: moved }),
      createElement('p', { id: 'text' }, 'sentence'),
    );
    const touched = surface.querySelector('#text') as HTMLElement;
    await act(async () => {
      touch(touched, 'touchstart', 100);
      touch(touched, 'touchmove', 200);
      touched.remove();
      touch(touched, 'touchmove', 260);
      touch(touched, 'touchend', 260);
    });
    await run();
    expect(moved).toHaveBeenCalledTimes(1);
  });

  it('swallows the click that follows a drag, not a later one', async () => {
    const moved = vi.fn();
    const surface = mount(
      () => ({ run: moved }),
      createElement('p', { id: 'text' }, 'sentence'),
    );
    const text = surface.querySelector('#text') as HTMLElement;
    const clicked = vi.fn();
    text.addEventListener('click', clicked);

    await act(async () => {
      touch(text, 'touchstart', 100);
      touch(text, 'touchmove', 260);
      touch(text, 'touchend', 260);
    });
    const rightAfter = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
    });
    await act(async () => {
      text.dispatchEvent(rightAfter);
    });
    expect(clicked).not.toHaveBeenCalled();
    expect(rightAfter.defaultPrevented).toBe(true);

    await run();
    await act(async () => {
      text.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(clicked).toHaveBeenCalledTimes(1);
  });
});
