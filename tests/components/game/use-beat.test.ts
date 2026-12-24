// @vitest-environment happy-dom
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BATTLE_STRIKE_MS,
  rewardSentenceKey,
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
  type Props = {
    id: string | null;
    onScreen?: boolean;
    checked?: boolean;
    sentence?: string;
    recording?: boolean;
  };
  const use = ({
    id,
    onScreen = true,
    checked = true,
    sentence = 'a',
    recording = false,
  }: Props) => useAfterStrike(id, { onScreen, checked, sentence, recording });
  const start = () => mount(use, { id: null } as Props);
  const beat = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

  it('holds a new page back for the strike that won it', () => {
    const probe = start();
    probe.render({ id: 'chapter-1' });
    expect(probe.get()).toBeNull();
    beat(BATTLE_STRIKE_MS - 1);
    probe.render({ id: 'chapter-1' });
    expect(probe.get()).toBeNull();
    beat(1);
    expect(probe.get()).toBe('chapter-1');
    probe.render({ id: null });
    expect(probe.get()).toBeNull();
  });

  it('does not wait under reduced motion', () => {
    reducedMotion(true);
    const probe = start();
    probe.render({ id: 'chapter-1' });
    expect(probe.get()).toBe('chapter-1');
  });

  it('shows a page it was mounted with at once', () => {
    const probe = mount(use, { id: 'chapter-1' } as Props);
    expect(probe.get()).toBe('chapter-1');
  });

  it('opens at once when the strike leaves the screen', () => {
    const probe = start();
    probe.render({ id: 'chapter-1' });
    beat(100);
    probe.render({ id: 'chapter-1', onScreen: false });
    expect(probe.get()).toBe('chapter-1');
    // Back on the sentence: the page stays, it does not close to open again.
    probe.render({ id: 'chapter-1', onScreen: true });
    expect(probe.get()).toBe('chapter-1');
    beat(BATTLE_STRIKE_MS);
    expect(probe.get()).toBe('chapter-1');
  });

  it('never opens over a running take', () => {
    const probe = start();
    probe.render({ id: 'chapter-1' });
    probe.render({ id: 'chapter-1', recording: true });
    beat(BATTLE_STRIKE_MS * 2);
    expect(probe.get()).toBeNull();
    probe.render({ id: 'chapter-1', recording: false });
    expect(probe.get()).toBe('chapter-1');
  });

  it('stays open once open, whatever starts under it', () => {
    const probe = start();
    probe.render({ id: 'chapter-1' });
    beat(BATTLE_STRIKE_MS);
    probe.render({ id: 'chapter-1', recording: true });
    expect(probe.get()).toBe('chapter-1');
  });

  it('opens at once when the sentence is tried again during the strike', () => {
    const probe = start();
    probe.render({ id: 'chapter-1' });
    beat(100);
    probe.render({ id: 'chapter-1', checked: false });
    expect(probe.get()).toBe('chapter-1');
  });

  /** The save landed late: the learner is on 'b', nothing of 'a' in front. */
  const late = { id: 'chapter-1', onScreen: false, sentence: 'b' };
  const unfinished = { ...late, checked: false };

  /** A focused field of the page, as the learner left it. */
  function field(
    value: string,
    make: () => HTMLTextAreaElement | HTMLInputElement = () =>
      document.createElement('textarea'),
  ): HTMLTextAreaElement | HTMLInputElement {
    const node = document.body.appendChild(make());
    node.value = value;
    node.focus();
    return node;
  }
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it.each([
    ['typing', () => { field('the water'); }, {}],
    ['recording', () => {}, { recording: true }],
  ] as const)(
    'holds a late page from a learner who is %s until the sentence is checked',
    (_name, work, state) => {
      const probe = start();
      work();
      probe.render({ ...unfinished, ...state });
      expect(probe.get()).toBeNull();
      // Out of the field and the take over: the sentence is still unfinished.
      document.body.innerHTML = '';
      probe.render(unfinished);
      beat(BATTLE_STRIKE_MS * 2);
      expect(probe.get()).toBeNull();
      probe.render({ ...late, checked: true });
      expect(probe.get()).toBe('chapter-1');
      probe.render({ ...unfinished, sentence: 'c' });
      expect(probe.get()).toBe('chapter-1');
    },
  );

  it('opens a held page when the learner leaves the sentence', () => {
    const probe = start();
    field('the water');
    probe.render(unfinished);
    expect(probe.get()).toBeNull();
    probe.render({ ...unfinished, sentence: 'c' });
    expect(probe.get()).toBe('chapter-1');
    // The same page of a wiped and replayed journey is held anew.
    probe.render({ ...unfinished, id: null as unknown as string });
    probe.render(unfinished);
    expect(probe.get()).toBeNull();
  });

  it('keeps a released page off a take until it ends', () => {
    const probe = start();
    field('the water');
    probe.render(unfinished);
    probe.render({ ...unfinished, sentence: 'c', recording: true });
    expect(probe.get()).toBeNull();
    // Back on 'b' before the page showed: it was left, so it holds no more.
    probe.render(unfinished);
    expect(probe.get()).toBe('chapter-1');
  });

  it.each([
    ['an empty field', () => { field('  '); }],
    [
      'the answered field',
      () => {
        field('the water').readOnly = true;
      },
    ],
    [
      'a box that is not typed into',
      () => {
        field('on', () => {
          const box = document.createElement('input');
          box.type = 'checkbox';
          return box;
        });
      },
    ],
  ] as const)('does not hold a late page for %s', (_name, focus) => {
    const probe = start();
    focus();
    probe.render(unfinished);
    expect(probe.get()).toBe('chapter-1');
  });

  it('holds a later page back again', () => {
    const probe = start();
    probe.render({ id: 'chapter-1', onScreen: false });
    probe.render({ id: null });
    probe.render({ id: 'chapter-1' });
    expect(probe.get()).toBeNull();
  });
});

describe('rewardSentenceKey', () => {
  it('names the video, the sentence and the mode', () => {
    const key = rewardSentenceKey('v', 's', 'practice');
    expect(rewardSentenceKey('v', 's', 'dictation')).not.toBe(key);
    expect(rewardSentenceKey('w', 's', 'practice')).not.toBe(key);
    expect(rewardSentenceKey('v', 't', 'practice')).not.toBe(key);
    expect(rewardSentenceKey('v', 's', 'practice')).toBe(key);
  });
});

describe('useSentenceReward', () => {
  type Reward = { xp: number; sentence?: string } | null;
  type Props = { reward: Reward; sentence: string };

  function start(first: Props) {
    const seen: { mark?: () => void } = {};
    const probe = mount((props: Props) => {
      const { mark, shownOn } = useSentenceReward(props.reward);
      seen.mark = mark;
      return shownOn(props.sentence);
    }, first);
    return { ...probe, check: () => act(() => seen.mark!()) };
  }

  const earned = { xp: 1, sentence: 'a' };

  it('shows the reward of a check on the sentence it was sent from', () => {
    const probe = start({ reward: null, sentence: 'a' });
    probe.check();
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
    probe.check();
    probe.render({ reward: null, sentence: 'b' });
    probe.render({ reward: earned, sentence: 'b' });
    expect(probe.get()).toBeNull();
    probe.render({ reward: earned, sentence: 'a' });
    expect(probe.get()).toBeNull();
  });

  it('shows nothing of the first check on the second sentence', () => {
    const second = { xp: 2, sentence: 'b' };
    const probe = start({ reward: null, sentence: 'a' });
    probe.check();
    probe.render({ reward: null, sentence: 'b' });
    probe.check();
    probe.render({ reward: earned, sentence: 'b' });
    expect(probe.get()).toBeNull();
    probe.render({ reward: second, sentence: 'b' });
    expect(probe.get()).toBe(second);
  });

  it('keeps the reward of an earlier check off a check that did not count', () => {
    const probe = start({ reward: earned, sentence: 'a' });
    expect(probe.get()).toBeNull();
    probe.check();
    expect(probe.get()).toBeNull();
  });
});
