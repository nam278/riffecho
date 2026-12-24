// @vitest-environment happy-dom
/**
 * The battle panel folds while the field has focus (ticket H2). Unfolding
 * moves the card down, so it waits until the tap that took the focus away has
 * landed on the button the learner aimed at.
 */
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useHeldUntilTapEnds } from '@/state/use-held-until-tap-ends';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let held = false;
let render: (next: boolean) => void;
let unmount: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  function Probe({ value }: { value: boolean }) {
    held = useHeldUntilTapEnds(value);
    return null;
  }
  const root = createRoot(document.createElement('div'));
  render = (value) =>
    act(() => root.render(createElement(Probe, { value })));
  unmount = () => act(() => root.unmount());
  render(false);
});
afterEach(() => {
  unmount();
  vi.useRealTimers();
});

const pointer = (type: string) =>
  act(() => void document.dispatchEvent(new Event(type, { bubbles: true })));
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe('useHeldUntilTapEnds', () => {
  it('holds at once', () => {
    render(true);
    expect(held).toBe(true);
  });

  it('lets go shortly after the focus leaves', () => {
    render(true);
    render(false);
    expect(held).toBe(true);
    wait(200);
    expect(held).toBe(false);
  });

  it('keeps holding while a finger is still down', () => {
    render(true);
    pointer('pointerdown');
    render(false);
    wait(1000);
    expect(held).toBe(true);
    pointer('pointerup');
    wait(200);
    expect(held).toBe(false);
  });

  it('stays held when the focus comes straight back', () => {
    render(true);
    render(false);
    wait(20);
    render(true);
    wait(500);
    expect(held).toBe(true);
  });
});
