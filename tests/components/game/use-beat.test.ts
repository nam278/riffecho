// @vitest-environment happy-dom
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BATTLE_STRIKE_MS,
  useAfterStrike,
  useSentenceReward,
  useStrike,
} from '@/components/game/use-beat';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

function mount<P, R>(useIt: (props: P) => R, first: P) {
  const seen: { current: R | undefined } = { current: undefined };
  function Probe(props: { value: P }) {
    seen.current = useIt(props.value);
    return null;
  }
  const root = createRoot(document.createElement('div'));
  const render = (value: P) =>
    act(() => root.render(createElement(Probe, { value })));
  render(first);
  return { get: () => seen.current as R, render, unmount: () => act(() => root.unmount()) };
}

function reducedMotion(reduced: boolean): void {
  window.matchMedia = ((query: string) => ({
    matches: reduced && query.includes('reduced-motion'),
  })) as typeof window.matchMedia;
}

beforeEach(() => {
  vi.useFakeTimers();
  reducedMotion(false);
});
afterEach(() => vi.useRealTimers());

describe('useStrike', () => {
  const first = {};

  it('strikes for one beat when a new reward arrives', () => {
    const probe = mount(useStrike, null as object | null);
    expect(probe.get()).toBe(false);
    probe.render(first);
    expect(probe.get()).toBe(true);
    act(() => void vi.advanceTimersByTime(BATTLE_STRIKE_MS - 1));
    expect(probe.get()).toBe(true);
    act(() => void vi.advanceTimersByTime(1));
    expect(probe.get()).toBe(false);
  });

  it('lands in at most 900 ms', () => {
    expect(BATTLE_STRIKE_MS).toBeLessThanOrEqual(900);
  });

  it('does not replay a reward it was mounted with', () => {
    const probe = mount(useStrike, first as object | null);
    expect(probe.get()).toBe(false);
  });

  it('shows the final state at once under reduced motion', () => {
    reducedMotion(true);
    const probe = mount(useStrike, null as object | null);
    probe.render(first);
    expect(probe.get()).toBe(false);
  });
});

describe('useAfterStrike', () => {
  const use = (id: string | null) => useAfterStrike(id);

  it('holds a new page back for the strike that won it', () => {
    const probe = mount(use, null as string | null);
    probe.render('chapter-1');
    expect(probe.get()).toBeNull();
    act(() => void vi.advanceTimersByTime(BATTLE_STRIKE_MS - 1));
    probe.render('chapter-1');
    expect(probe.get()).toBeNull();
    act(() => void vi.advanceTimersByTime(1));
    expect(probe.get()).toBe('chapter-1');
    probe.render(null);
    expect(probe.get()).toBeNull();
  });

  it('does not wait under reduced motion', () => {
    reducedMotion(true);
    const probe = mount(use, null as string | null);
    probe.render('chapter-1');
    expect(probe.get()).toBe('chapter-1');
  });

  it('shows a page it was mounted with at once', () => {
    const probe = mount(use, 'chapter-1' as string | null);
    expect(probe.get()).toBe('chapter-1');
  });
});

describe('useSentenceReward', () => {
  const reward = { xp: 1 };
  type Props = { reward: { xp: number } | null; sentence: string };
  const use = (props: Props) => useSentenceReward(props.reward, props.sentence);

  it('shows a reward on the sentence it was checked on only', () => {
    const probe = mount(use, { reward: null, sentence: 'a' } as Props);
    probe.render({ reward, sentence: 'a' });
    expect(probe.get()).toBe(reward);
    probe.render({ reward, sentence: 'b' });
    expect(probe.get()).toBeNull();
    probe.render({ reward, sentence: 'a' });
    expect(probe.get()).toBeNull();
  });

  it('keeps an older reward out of a panel mounted after it', () => {
    const probe = mount(use, { reward, sentence: 'a' });
    expect(probe.get()).toBeNull();
  });
});
