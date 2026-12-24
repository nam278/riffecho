/** Fingers and layout for the bottom sheet tests (happy-dom lays nothing out). */
import { act } from 'react-dom/test-utils';

export const SHEET_HEIGHT = 400;

export function dialog(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[role="dialog"]');
}

export function parts() {
  const layer = dialog();
  const backdrop = layer?.firstElementChild as HTMLElement;
  const panel = backdrop?.nextElementSibling as HTMLElement;
  return {
    layer: layer as HTMLElement,
    backdrop,
    panel,
    header: panel?.querySelector<HTMLElement>('[data-sheet-header]') as HTMLElement,
    body: panel?.querySelector<HTMLElement>('[data-sheet-body]') as HTMLElement,
    footer: panel?.querySelector<HTMLElement>('[data-sheet-footer]') ?? null,
    title: document.getElementById(
      layer?.getAttribute('aria-labelledby') ?? '',
    ),
    close: panel?.querySelector<HTMLButtonElement>(
      'button[aria-label="Đóng"]',
    ) as HTMLButtonElement,
  };
}

/** The sheet measures itself; without layout it is told. */
export function sizeSheet(height = SHEET_HEIGHT): void {
  Object.defineProperty(parts().panel, 'offsetHeight', {
    configurable: true,
    value: height,
  });
}

let clock = 1000;

export function finger(
  element: Element,
  type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel',
  y: number,
  { x = 100, after = 200, fingers = 1 } = {},
): Event {
  clock += after;
  const event = new Event(type, { bubbles: true, cancelable: true });
  const points = Array.from({ length: fingers }, () => ({
    clientX: x,
    clientY: y,
  }));
  Object.assign(event, {
    touches: type === 'touchend' || type === 'touchcancel' ? [] : points,
    changedTouches: points,
  });
  Object.defineProperty(event, 'timeStamp', { value: clock });
  element.dispatchEvent(event);
  return event;
}

/** A whole slow drag of `distance` px downwards (negative: upwards). */
export async function drag(
  element: Element,
  distance: number,
  { from = 100 } = {},
): Promise<void> {
  await act(async () => {
    finger(element, 'touchstart', from);
    finger(element, 'touchmove', from + distance / 2);
    finger(element, 'touchmove', from + distance);
    finger(element, 'touchend', from + distance);
  });
}
