// @vitest-environment happy-dom
/**
 * The shared mobile bottom sheet (mobile spec §6.8, owner request
 * 2026-12-24): fixed header over a scrolling body, dragged down to
 * close, and one close path for every way out.
 */
import { createElement, useRef, useState, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { runBackLayer } from '@/app/back';
import { BottomSheet, type BottomSheetProps } from '@/app/BottomSheet';
import { useSwipe, type SwipePlan } from '@/app/use-swipe';

import { dialog, drag, finger, parts, sizeSheet } from './support-sheet';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let root: Root | null = null;
const realMatchMedia = window.matchMedia;

function reduceMotion(reduce: boolean): void {
  window.matchMedia = ((query: string) => ({
    matches: reduce,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  vi.useFakeTimers();
  reduceMotion(false);
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  window.matchMedia = realMatchMedia;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const run = (ms = 1000) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

const content = createElement(
  'div',
  null,
  createElement('p', { id: 'text' }, 'sentence'),
  createElement('button', { id: 'action', type: 'button' }, 'Làm'),
  createElement('input', { id: 'body-input' }),
  createElement('textarea', { id: 'area' }),
  createElement('select', { id: 'select' }),
  createElement('div', { id: 'slider', role: 'slider' }),
  createElement(
    'div',
    { id: 'inner' },
    createElement('p', { id: 'inner-text' }, 'inside'),
  ),
);

async function open(extra: Partial<BottomSheetProps> = {}) {
  const onClose = vi.fn();
  const trigger = document.body.appendChild(document.createElement('button'));
  function Host() {
    const [shown, setShown] = useState(true);
    return shown
      ? createElement(BottomSheet, {
          onClose: () => {
            onClose();
            setShown(false);
          },
          title: 'Tiêu đề',
          returnFocus: () => trigger,
          fixed: createElement('input', { id: 'search' }),
          footer: createElement('button', { type: 'button' }, 'Chân'),
          children: content,
          ...extra,
        })
      : null;
  }
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () => root!.render(createElement(Host)));
  sizeSheet();
  return { onClose, trigger };
}

const el = (id: string) => document.getElementById(id) as HTMLElement;

describe('the sheet', () => {
  it('is a modal dialog named by its title, over a body that alone scrolls', async () => {
    await open();
    const { layer, title, header, body, footer, close } = parts();
    expect(layer.getAttribute('aria-modal')).toBe('true');
    expect(title?.textContent).toBe('Tiêu đề');
    expect(header.contains(title)).toBe(true);
    expect(header.contains(close)).toBe(true);
    expect(header.contains(el('search'))).toBe(true);
    expect(body.contains(title)).toBe(false);
    expect(body.contains(el('text'))).toBe(true);
    expect(body.className).toContain('overflow-y-auto');
    expect(body.className).toContain('overscroll-contain');
    // Holds what is absolute in the content, so it cannot stretch the sheet.
    expect(body.className.split(' ')).toContain('relative');
    expect(footer?.textContent).toBe('Chân');
    expect(body.contains(footer)).toBe(false);
    expect(close.className).toContain('min-h-11');
    expect(close.className).toContain('min-w-11');
    const grabBar = header.querySelector('.rounded-full');
    expect(grabBar?.getAttribute('aria-hidden')).toBe('true');
  });

  it('takes the focus to Đóng and hands it back on close', async () => {
    const { trigger } = await open();
    expect(document.activeElement).toBe(parts().close);
    await act(async () => parts().close.click());
    await run();
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('focuses what the caller asks for instead', async () => {
    await open({ initialFocus: () => el('search') });
    expect(document.activeElement).toBe(el('search'));
  });

  it('starts a new page at the top, with the focus back on Đóng', async () => {
    let turn: () => void = () => undefined;
    function Pages() {
      const [page, setPage] = useState('one');
      turn = () => setPage('two');
      return createElement(BottomSheet, {
        onClose: () => undefined,
        title: 'Trang',
        scrollKey: page,
        children: createElement('p', null, page),
      });
    }
    root = createRoot(document.body.appendChild(document.createElement('div')));
    await act(async () => root!.render(createElement(Pages)));
    parts().body.scrollTop = 120;
    await act(async () => turn());
    expect(parts().body.textContent).toBe('two');
    expect(parts().body.scrollTop).toBe(0);
    expect(document.activeElement).toBe(parts().close);
  });
});

describe('every way out runs the one close path once', () => {
  const ways: [string, () => void][] = [
    ['Đóng', () => parts().close.click()],
    ['the backdrop', () => parts().backdrop.click()],
    [
      'Escape',
      () =>
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
        ),
    ],
    ['Android Back', () => void runBackLayer()],
  ];

  it('darkens the page in light and in dark', async () => {
    await open();
    // As the extension's dialog overlay: black, never the ink of the theme.
    expect(parts().backdrop.className).toContain('bg-black/40');
    expect(parts().backdrop.className).not.toContain('bg-foreground');
  });

  it('slides in', async () => {
    await open();
    expect(parts().panel.className).toContain('lookup-sheet-in');
    expect(parts().backdrop.className).toContain('lookup-backdrop-in');
  });

  for (const [name, leave] of ways) {
    it(`closes at once from ${name} under reduced motion`, async () => {
      reduceMotion(true);
      const { onClose } = await open();
      await act(async () => leave());
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(runBackLayer()).toBe(false);
    });

    it(`slides out first from ${name}`, async () => {
      const { onClose } = await open();
      await act(async () => leave());
      await act(async () => leave());
      expect(onClose).not.toHaveBeenCalled();
      expect(parts().panel.className).toContain('lookup-sheet-out');
      expect(parts().panel.className).toContain('pointer-events-none');
      expect(parts().backdrop.className).toContain('lookup-backdrop-out');
      await run();
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  }

  it('lets the content close it the same way', async () => {
    const { onClose } = await open({
      children: (close) =>
        createElement(
          'button',
          { id: 'done', onClick: close, type: 'button' },
          'Xong',
        ),
    });
    await act(async () => el('done').click());
    await run();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('dragging it down', () => {
  it('follows the finger, fades the backdrop, and closes past a quarter', async () => {
    const { onClose, trigger } = await open();
    const { header, panel, backdrop } = parts();
    await act(async () => {
      finger(header, 'touchstart', 100);
      finger(header, 'touchmove', 220);
    });
    expect(panel.style.transform).toBe('translate3d(0, 120px, 0)');
    expect(Number(backdrop.style.opacity)).toBeCloseTo(0.7);
    await act(async () => {
      finger(header, 'touchend', 220);
    });
    expect(panel.style.transform).toBe('translate3d(0, 400px, 0)');
    expect(backdrop.style.opacity).toBe('0');
    expect(onClose).not.toHaveBeenCalled();
    await run();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('springs back from a small drag, leaving nothing on it', async () => {
    const { onClose } = await open();
    const { header, panel, backdrop } = parts();
    await drag(header, 40);
    expect(panel.style.transform).toBe('translate3d(0, 0px, 0)');
    expect(backdrop.style.opacity).toBe('1');
    await run();
    expect(onClose).not.toHaveBeenCalled();
    expect(panel.style.transform).toBe('');
    expect(backdrop.style.opacity).toBe('');
  });

  it('caught on its way back, carries on from where it is', async () => {
    const { onClose } = await open();
    const { header, panel } = parts();
    await drag(header, 80);
    // Part of the way home, as a browser has it mid-transition.
    panel.style.transform = 'translate3d(0, 60px, 0)';

    await act(async () => {
      finger(header, 'touchstart', 100);
      finger(header, 'touchmove', 120);
    });
    expect(panel.style.transform).toBe('translate3d(0, 80px, 0)');
    // 110px down in all is past the quarter, though the finger moved only 50.
    await act(async () => {
      finger(header, 'touchmove', 150);
      finger(header, 'touchend', 150);
    });
    await run();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on a flick, short as it is', async () => {
    const { onClose } = await open();
    const { header } = parts();
    await act(async () => {
      finger(header, 'touchstart', 100);
      finger(header, 'touchmove', 115, { after: 16 });
      finger(header, 'touchmove', 140, { after: 16 });
      finger(header, 'touchend', 140, { after: 8 });
    });
    await run();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps the sheet when the finger rested before letting go', async () => {
    const { onClose } = await open();
    const { header } = parts();
    await act(async () => {
      finger(header, 'touchstart', 100);
      finger(header, 'touchmove', 140, { after: 16 });
      finger(header, 'touchend', 140, { after: 400 });
    });
    await run();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('stretches a little on a pull up of the header, and stays', async () => {
    const { onClose } = await open();
    const { header, panel } = parts();
    await act(async () => {
      finger(header, 'touchstart', 300);
      finger(header, 'touchmove', 100);
    });
    const scale = Number(/scaleY\((.+)\)/.exec(panel.style.transform)?.[1]);
    expect(scale).toBeGreaterThan(1);
    expect(scale).toBeLessThanOrEqual(1.03);
    await act(async () => {
      finger(header, 'touchend', 100);
    });
    await run();
    expect(onClose).not.toHaveBeenCalled();
    expect(panel.style.transform).toBe('');
  });

  it('starts from a body at its top, and holds back the browser scroll', async () => {
    const { onClose } = await open();
    let move: Event | undefined;
    await act(async () => {
      finger(el('text'), 'touchstart', 100);
      move = finger(el('text'), 'touchmove', 250);
      finger(el('text'), 'touchend', 250);
    });
    expect(move?.defaultPrevented).toBe(true);
    await run();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('leaves a scrolled body, and a scrolled part of it, to scroll', async () => {
    const { onClose } = await open();
    const { body, panel } = parts();
    for (const scroller of [body, el('inner')]) {
      scroller.scrollTop = 30;
      let move: Event | undefined;
      await act(async () => {
        finger(el('inner-text'), 'touchstart', 100);
        move = finger(el('inner-text'), 'touchmove', 300);
        finger(el('inner-text'), 'touchend', 300);
      });
      expect(move?.defaultPrevented).toBe(false);
      expect(panel.style.transform).toBe('');
      scroller.scrollTop = 0;
    }
    await run();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('never starts from a field or a slider', async () => {
    const { onClose } = await open();
    for (const id of ['search', 'body-input', 'area', 'select', 'slider']) {
      await drag(el(id), 300);
    }
    await run();
    expect(onClose).not.toHaveBeenCalled();
    expect(parts().panel.style.transform).toBe('');
  });

  it('never starts from the footer', async () => {
    const { onClose } = await open();
    await drag(parts().footer as HTMLElement, 300);
    await run();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('gives a sideways move to whatever is under it', async () => {
    const { onClose } = await open();
    const { header } = parts();
    await act(async () => {
      finger(header, 'touchstart', 100, { x: 100 });
      finger(header, 'touchmove', 120, { x: 200 });
      finger(header, 'touchmove', 400, { x: 220 });
      finger(header, 'touchend', 400, { x: 220 });
    });
    await run();
    expect(onClose).not.toHaveBeenCalled();
    expect(parts().panel.style.transform).toBe('');
  });

  it('stays still while text in the sheet is selected', async () => {
    const { onClose } = await open();
    const selection = vi.spyOn(window, 'getSelection').mockReturnValue({
      isCollapsed: false,
      anchorNode: el('text').firstChild,
      focusNode: el('text').firstChild,
    } as unknown as Selection);
    await drag(parts().header, 300);
    await drag(el('text'), 300);
    await run();
    expect(onClose).not.toHaveBeenCalled();
    selection.mockRestore();
  });

  it('still drags while the page behind keeps its selection', async () => {
    const { onClose } = await open();
    const outside = document.body.appendChild(document.createElement('p'));
    outside.textContent = 'picked word';
    vi.spyOn(window, 'getSelection').mockReturnValue({
      isCollapsed: false,
      anchorNode: outside.firstChild,
      focusNode: outside.firstChild,
    } as unknown as Selection);
    await drag(parts().header, 300);
    await run();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('gives up when a second finger lands', async () => {
    const { onClose } = await open();
    const { header, panel } = parts();
    await act(async () => {
      finger(header, 'touchstart', 100);
      finger(header, 'touchmove', 250);
      finger(header, 'touchmove', 300, { fingers: 2 });
      finger(header, 'touchmove', 380);
      finger(header, 'touchend', 380);
    });
    await run();
    expect(onClose).not.toHaveBeenCalled();
    expect(panel.style.transform).toBe('');
  });

  it('settles when the screen is resized under the finger', async () => {
    const { onClose } = await open();
    const { header, panel } = parts();
    await act(async () => {
      finger(header, 'touchstart', 100);
      finger(header, 'touchmove', 300);
      window.dispatchEvent(new Event('resize'));
      finger(header, 'touchend', 300);
    });
    await run();
    expect(onClose).not.toHaveBeenCalled();
    expect(panel.style.transform).toBe('');
  });

  it('ends on the touched element even when it is replaced mid-drag', async () => {
    const { onClose } = await open();
    const text = el('text');
    await act(async () => {
      finger(text, 'touchstart', 100);
      finger(text, 'touchmove', 180);
      text.remove();
      finger(text, 'touchmove', 320);
      finger(text, 'touchend', 320);
    });
    await run();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes once, though Đóng is pressed while it slides out', async () => {
    const { onClose } = await open();
    await drag(parts().header, 300);
    // Past the drag's own click, still sliding.
    await run(80);
    await act(async () => {
      parts().close.click();
      runBackLayer();
    });
    await run();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('can be closed by Đóng after it sprang back', async () => {
    const { onClose } = await open();
    await drag(parts().header, 40);
    await run(80);
    await act(async () => parts().close.click());
    // The drag's inline styles must not hold the exit animation back.
    expect(parts().panel.style.animation).toBe('');
    expect(parts().panel.style.transform).toBe('');
    expect(parts().panel.className).toContain('lookup-sheet-out');
    await run();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('a drag is not a tap', () => {
  it('eats the click of the finger it was, and no later one', async () => {
    await open();
    const action = el('action');
    const tapped = vi.fn();
    action.addEventListener('click', tapped);
    let end: Event | undefined;
    await act(async () => {
      finger(action, 'touchstart', 100);
      finger(action, 'touchmove', 130);
      end = finger(action, 'touchend', 130);
    });
    expect(end?.defaultPrevented).toBe(true);
    await act(async () => action.click());
    expect(tapped).not.toHaveBeenCalled();
    await run();
    await act(async () => action.click());
    expect(tapped).toHaveBeenCalledTimes(1);
  });

  it('keeps the click off the page behind once closed', async () => {
    reduceMotion(true);
    const { onClose } = await open();
    const behind = document.body.appendChild(document.createElement('button'));
    const tapped = vi.fn();
    behind.addEventListener('click', tapped);
    await drag(parts().header, 300);
    expect(onClose).toHaveBeenCalledTimes(1);
    await act(async () => behind.click());
    expect(tapped).not.toHaveBeenCalled();
  });
});

describe('reduced motion', () => {
  it('follows the finger without sliding, and closes at once', async () => {
    reduceMotion(true);
    const { onClose } = await open();
    const { header, panel } = parts();
    await act(async () => {
      finger(header, 'touchstart', 100);
      finger(header, 'touchmove', 300);
    });
    expect(panel.style.transform).toBe('translate3d(0, 200px, 0)');
    expect(panel.style.transition).toBe('none');
    await act(async () => {
      finger(header, 'touchend', 300);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('the sideways screen swipe', () => {
  it('does not move the screen under a sheet', async () => {
    const plan = vi.fn<SwipePlan>(() => ({ run: () => undefined }));
    function Screen() {
      const ref = useRef<HTMLDivElement>(null);
      useSwipe(ref, plan);
      return createElement(
        'div',
        { ref },
        createElement(BottomSheet, {
          onClose: () => undefined,
          title: 'Trang',
          children: createElement('p', { id: 'text' }, 'sentence') as ReactNode,
        }),
      );
    }
    root = createRoot(document.body.appendChild(document.createElement('div')));
    await act(async () => root!.render(createElement(Screen)));
    await act(async () => {
      finger(el('text'), 'touchstart', 100, { x: 50 });
      finger(el('text'), 'touchmove', 100, { x: 200 });
    });
    expect(plan).not.toHaveBeenCalled();
  });
});
