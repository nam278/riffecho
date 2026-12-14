// @vitest-environment happy-dom
/**
 * Trailing-click swallow for tap-to-lookup: the compatibility
 * `click` dispatched after the `pointerup` that opened the sheet
 * must not land on the sheet scrim that just mounted underneath
 * the tap point (flash open-then-shut). Only a first click on the
 * scrim markers is eaten; anything else disarms untouched.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { armSheetScrimClickSwallow } from '@/state/tap-click-swallow';

const disposers: Array<() => void> = [];

function arm(): () => void {
  const disarm = armSheetScrimClickSwallow();
  disposers.push(disarm);
  return disarm;
}

function clickOn(el: Element): MouseEvent {
  const event = new MouseEvent('click', {
    bubbles: true,
    cancelable: true,
  });
  el.dispatchEvent(event);
  return event;
}

afterEach(() => {
  while (disposers.length > 0) disposers.pop()?.();
  document.body.innerHTML = '';
});

describe('armSheetScrimClickSwallow', () => {
  it('eats the first click when it lands on the sheet backdrop', () => {
    const backdrop = document.createElement('button');
    backdrop.setAttribute('data-lookup-backdrop', '');
    document.body.appendChild(backdrop);
    const onTargetClick = vi.fn();
    backdrop.addEventListener('click', onTargetClick);

    arm();
    const event = clickOn(backdrop);

    expect(onTargetClick).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(true);
  });

  it('eats the first click when it lands on the sheet close button', () => {
    const close = document.createElement('button');
    close.setAttribute('data-lookup-close', '');
    document.body.appendChild(close);
    const onTargetClick = vi.fn();
    close.addEventListener('click', onTargetClick);

    arm();
    const event = clickOn(close);

    expect(onTargetClick).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(true);
  });

  it('lets a non-scrim click through and does not swallow the next one', () => {
    const plain = document.createElement('div');
    const backdrop = document.createElement('button');
    backdrop.setAttribute('data-lookup-backdrop', '');
    document.body.appendChild(plain);
    document.body.appendChild(backdrop);
    const onPlainClick = vi.fn();
    const onBackdropClick = vi.fn();
    plain.addEventListener('click', onPlainClick);
    backdrop.addEventListener('click', onBackdropClick);

    arm();
    const first = clickOn(plain);
    expect(onPlainClick).toHaveBeenCalledTimes(1);
    expect(first.defaultPrevented).toBe(false);

    // Disarmed by the first click: a later scrim tap closes normally.
    clickOn(backdrop);
    expect(onBackdropClick).toHaveBeenCalledTimes(1);
  });

  it('expires on its own when no trailing click arrives', async () => {
    const backdrop = document.createElement('button');
    backdrop.setAttribute('data-lookup-backdrop', '');
    document.body.appendChild(backdrop);
    const onBackdropClick = vi.fn();
    backdrop.addEventListener('click', onBackdropClick);

    arm();
    await new Promise((resolve) => setTimeout(resolve, 800));
    clickOn(backdrop);

    expect(onBackdropClick).toHaveBeenCalledTimes(1);
  });
});
