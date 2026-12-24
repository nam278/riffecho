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
  type Reward = { xp: number } | null;
  type Props = { reward: Reward; sentence: string };

  function start(first: Props) {
    const seen: { mark?: (sentence: string) => void } = {};
    const probe = mount((props: Props) => {
      const { mark, shownOn } = useSentenceReward(props.reward);
      seen.mark = mark;
      return shownOn(props.sentence);
    }, first);
    return {
      ...probe,
      check: (sentence: string) => act(() => seen.mark!(sentence)),
    };
  }

  const earned = { xp: 1 };

  it('shows the reward of a check on the sentence it was sent from', () => {
    const probe = start({ reward: null, sentence: 'a' });
    probe.check('a');
    expect(probe.get()).toBeNull();
    probe.render({ reward: earned, sentence: 'a' });
    expect(probe.get()).toBe(earned);
    probe.render({ reward: earned, sentence: 'b' });
    expect(probe.get()).toBeNull();
    probe.render({ reward: earned, sentence: 'a' });
    expect(probe.get()).toBeNull();
  });

  it('keeps a reward written after the learner moved on to itself', () => {
    const probe = start({ reward: null, sentence: 'a' });
    probe.check('a');
    probe.render({ reward: null, sentence: 'b' });
    probe.render({ reward: earned, sentence: 'b' });
    expect(probe.get()).toBeNull();
  });

  it('keeps the reward of an earlier check off a check that did not count', () => {
    const probe = start({ reward: earned, sentence: 'a' });
    expect(probe.get()).toBeNull();
    probe.check('a');
    expect(probe.get()).toBeNull();
  });
});
