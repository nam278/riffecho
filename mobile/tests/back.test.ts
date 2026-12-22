// @vitest-environment happy-dom
import {
  act,
  createElement,
  useState,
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

import { installAppBack, pushBackLayer, runBackLayer } from '@/app/back';
import { useBackDismiss } from '@/app/use-back';

beforeAll(() => vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true));

let root: Root | null = null;
let host: HTMLElement | null = null;

beforeEach(() => {
  host = document.body.appendChild(document.createElement('div'));
});

afterEach(() => {
  if (root !== null) {
    act(() => root?.unmount());
    root = null;
  }
  host?.remove();
  host = null;
  document.body.innerHTML = '';
  delete window.__riffBack;
});

describe('Android back layers', () => {
  it('runs the latest open layer first and releases it in any order', () => {
    const calls: string[] = [];
    const first = pushBackLayer(() => calls.push('first'));
    const second = pushBackLayer(() => calls.push('second'));

    expect(runBackLayer()).toBe(true);
    expect(calls).toEqual(['second']);

    second();
    expect(runBackLayer()).toBe(true);
    expect(calls).toEqual(['second', 'first']);

    first();
    expect(runBackLayer()).toBe(false);
  });

  it('leaves a remaining layer in place when an earlier one releases', () => {
    const calls: string[] = [];
    const first = pushBackLayer(() => calls.push('first'));
    const second = pushBackLayer(() => calls.push('second'));

    first();
    expect(runBackLayer()).toBe(true);
    expect(calls).toEqual(['second']);

    second();
    expect(runBackLayer()).toBe(false);
  });

  it('gives layers priority over the fallback and lets the fallback decline to exit', () => {
    const fallback = vi.fn(() => false);
    const release = pushBackLayer(vi.fn());
    const uninstall = installAppBack(fallback);

    expect(window.__riffBack?.()).toBe(true);
    expect(fallback).not.toHaveBeenCalled();

    release();
    expect(window.__riffBack?.()).toBe(false);
    expect(fallback).toHaveBeenCalledTimes(1);

    uninstall();
    expect(window.__riffBack).toBeUndefined();
  });

  it('only removes the handler it installed', () => {
    const first = installAppBack(() => true);
    const second = installAppBack(() => false);

    first();
    expect(window.__riffBack?.()).toBe(false);

    second();
    expect(window.__riffBack).toBeUndefined();
  });
});

function mount(initialOpen: boolean, initialClose: () => void) {
  let setOpen!: (open: boolean) => void;
  let setClose!: (close: () => void) => void;

  function Harness() {
    const [open, updateOpen] = useState(initialOpen);
    const [close, updateClose] = useState(() => initialClose);
    setOpen = updateOpen;
    setClose = updateClose;
    useBackDismiss(open, close);
    return null;
  }

  root = createRoot(host as HTMLElement);
  act(() => root?.render(createElement(Harness)));
  return {
    close: () => act(() => setOpen(false)),
    open: () => act(() => setOpen(true)),
    changeClose: (close: () => void) => act(() => setClose(() => close)),
  };
}

describe('useBackDismiss', () => {
  it('registers while open, uses the latest close and unregisters when closed', () => {
    const first = vi.fn();
    const latest = vi.fn();
    const sheet = mount(true, first);

    expect(runBackLayer()).toBe(true);
    expect(first).toHaveBeenCalledTimes(1);

    sheet.changeClose(latest);
    expect(runBackLayer()).toBe(true);
    expect(first).toHaveBeenCalledTimes(1);
    expect(latest).toHaveBeenCalledTimes(1);

    sheet.close();
    expect(runBackLayer()).toBe(false);

    sheet.open();
    expect(runBackLayer()).toBe(true);
    expect(latest).toHaveBeenCalledTimes(2);
  });

  it('does not register anything while closed', () => {
    const close = vi.fn();
    mount(false, close);

    expect(runBackLayer()).toBe(false);
    expect(close).not.toHaveBeenCalled();
  });
});
