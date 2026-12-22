// @vitest-environment happy-dom
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { MobileTabBar } from '@/app/MobileTabBar';

beforeAll(() => vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true));

let root: Root | null = null;

function mount(element: ReactElement): HTMLElement {
  const host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  act(() => root?.render(element));
  return host;
}

afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('mobile tab bar press', () => {
  const onTabChange = vi.fn();

  function bar() {
    onTabChange.mockClear();
    const host = mount(
      createElement(MobileTabBar, {
        tabs: ['home', 'journey', 'reader', 'settings'] as const,
        activeTab: 'home',
        onTabChange,
      }),
    );
    const nav = host.querySelector('nav') as HTMLElement;
    nav.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        right: 360,
        bottom: 60,
        width: 360,
        height: 60,
      }) as DOMRect;
    nav.setPointerCapture = () => {};
    return { host, nav };
  }

  const send = (target: Element, type: string, init: Partial<PointerEventInit>) =>
    act(() => {
      target.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerId: 1,
          isPrimary: true,
          button: 0,
          buttons: 1,
          ...init,
        }),
      );
    });

  it('renders the labels, current tab and VMS-style glass bar with sliding highlight', () => {
    const { host, nav } = bar();
    expect(nav.getAttribute('aria-label')).toBe('Điều hướng chính');
    const buttons = [...host.querySelectorAll('button')];
    expect(buttons.map((button) => button.textContent)).toEqual([
      'Học',
      'Hành trình',
      'Trình duyệt',
      'Cài đặt',
    ]);
    expect(buttons[0]?.getAttribute('aria-current')).toBe('page');
    expect(buttons[1]?.getAttribute('aria-current')).toBeNull();
    expect(nav.className).toContain('glass-bar');
    expect(host.querySelector('[data-sliding-highlight]')).not.toBeNull();
    expect(host.querySelector('.glass-pill')).not.toBeNull();
    expect(buttons[0]?.className).toContain('glass-tab');
    expect(buttons[0]?.hasAttribute('data-on')).toBe(true);
    expect(buttons[1]?.hasAttribute('data-on')).toBe(false);
  });

  it('opens the tab under the released drag', () => {
    const { nav } = bar();
    send(nav, 'pointerdown', { clientX: 40, clientY: 30 });
    send(nav, 'pointermove', { clientX: 140, clientY: 30 });
    send(nav, 'pointerup', { clientX: 140, clientY: 30 });
    expect(onTabChange).toHaveBeenCalledWith('journey');
  });

  it('is dropped when the button was released outside the row', () => {
    const { nav } = bar();
    send(nav, 'pointerdown', { clientX: 40, clientY: 30 });
    send(nav, 'pointermove', { clientX: 300, clientY: 30, buttons: 0 });
    send(nav, 'pointerup', { clientX: 300, clientY: 30, buttons: 0 });
    expect(onTabChange).not.toHaveBeenCalled();
  });

  it('is replaced by a new pointer', () => {
    const { nav } = bar();
    send(nav, 'pointerdown', { clientX: 40, clientY: 30 });
    send(nav, 'pointerdown', {
      clientX: 40,
      clientY: 30,
      pointerId: 2,
    });
    send(nav, 'pointermove', { clientX: 200, clientY: 30, pointerId: 2 });
    send(nav, 'pointerup', { clientX: 200, clientY: 30, pointerId: 2 });
    expect(onTabChange).toHaveBeenCalledWith('reader');
  });

  it('does not swallow a click long after a drag', () => {
    vi.useFakeTimers();
    const { host, nav } = bar();
    send(nav, 'pointerdown', { clientX: 40, clientY: 30 });
    send(nav, 'pointermove', { clientX: 300, clientY: 30 });
    send(nav, 'pointerup', { clientX: 300, clientY: 30 });
    onTabChange.mockClear();
    act(() => vi.advanceTimersByTime(300));
    act(() => {
      (host.querySelectorAll('button')[3] as HTMLButtonElement).click();
    });
    expect(onTabChange).toHaveBeenCalledWith('settings');
  });
});
