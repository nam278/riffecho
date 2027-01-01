// @vitest-environment happy-dom
/** The Luyện card (ticket I1): one filled button at a time, quiet navigation. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import {
  GuidedDrillCard,
  type GuidedDrillCardProps,
} from '@/features/drill/components/GuidedDrillCard';
import { checkDictation } from '@/lib/dictation';

const noop = () => {};
const TARGET = 'we went to the beach';

const base: GuidedDrillCardProps = {
  range: { startMs: 0, endMs: 4_000, source: 'segment' },
  activeIndex: 0,
  total: 6,
  sentenceText: TARGET,
  sentenceTranslation: null,
  loopPhase: 'idle',
  take: null,
  live: {
    ready: true,
    supported: true,
    status: 'idle',
    interim: '',
    finals: [],
    text: '',
    error: null,
    engine: 'device',
    availability: 'available',
    policyBlocked: false,
  },
  inPageFrame: false,
  checkGate: { canCheck: false, reason: 'no-take', hint: null },
  checkResult: null,
  recorder: {
    stage: 'idle',
    elapsedMs: 0,
    autoStopMs: 6_000,
    error: null,
    micBlocked: false,
    audioWarning: null,
  },
  playback: { stage: 'idle', running: false, error: null },
  rate: 1,
  controlsDisabled: false,
  disabledReason: null,
  manualDisabled: false,
  canRecord: true,
  nextAvailable: true,
  previousAvailable: true,
  onPlay: noop,
  onStop: noop,
  onRecord: noop,
  onStopRecord: noop,
  onPlayTake: noop,
  onRetry: noop,
  onCheck: noop,
  onNext: noop,
  onPrevious: noop,
  onSkip: noop,
  onOpenManual: noop,
  onOpenMicSettings: noop,
  onRecordInSidePanel: null,
  onRateChange: noop,
};

const take = { id: 't', url: 'blob:t', durationMs: 1_000 } as never;
const ready = { canCheck: true, reason: 'ready', hint: null } as const;

function render(patch: Partial<GuidedDrillCardProps>) {
  const node = document.createElement('div');
  node.innerHTML = renderToStaticMarkup(
    createElement(GuidedDrillCard, { ...base, ...patch }),
  );
  return node;
}

const filled = (node: HTMLElement) =>
  [...node.querySelectorAll('button')]
    .filter((button) =>
      /(^|\s)bg-(primary|secondary)(\s|$)/.test(button.className),
    )
    .map((button) => button.textContent?.trim());

const status = (node: HTMLElement) => node.querySelector('[role="status"]')!;

describe('the Luyện card', () => {
  it.each([
    ['before a take', {}, ['Ghi âm']],
    ['with a take that cannot be checked yet', { take }, []],
    ['with a take to check', { take, checkGate: ready }, ['Kiểm tra']],
    [
      'after the check',
      { take, checkResult: checkDictation(TARGET, 'we went to beach') },
      [],
    ],
    [
      'with the microphone blocked after a take',
      {
        take,
        checkGate: ready,
        recorder: { ...base.recorder, micBlocked: true },
      },
      ['Kiểm tra'],
    ],
  ])('has at most one filled button %s', (_name, patch, expected) => {
    expect(filled(render(patch as Partial<GuidedDrillCardProps>))).toEqual(expected);
  });

  it('renders the Vietnamese translation line italic and marked vi', () => {
    const node = render({ sentenceTranslation: 'chúng tôi ra biển' });
    const vi = node.querySelector('p[lang="vi"]');
    expect(vi?.textContent).toBe('chúng tôi ra biển');
    expect(vi?.className).toContain('italic');
  });

  it('fills Câu sau once checked, when there is one to go to', () => {
    const checked = {
      take,
      checkResult: checkDictation(TARGET, 'we went to beach'),
    };
    const nextIsStep = (patch: Partial<GuidedDrillCardProps>) =>
      render(patch)
        .querySelector('[aria-label="Câu sau"]')!
        .parentElement!.hasAttribute('data-next-step');

    expect(nextIsStep(checked)).toBe(true);
    expect(nextIsStep({ take, checkGate: ready })).toBe(false);
    expect(nextIsStep({ ...checked, nextAvailable: false })).toBe(false);
    expect(nextIsStep({ ...checked, controlsDisabled: true })).toBe(false);
  });

  it('keeps the navigation row quiet', () => {
    const next = render({}).querySelector('[aria-label="Câu sau"]')!;

    expect(next.parentElement!.hasAttribute('data-quiet')).toBe(true);
  });

  it('shows the recording disclosure before the take, then in Tuỳ chọn', () => {
    const disclosure = 'RiffEcho không lưu âm thanh hay bản chép';

    expect(render({}).textContent).toContain(disclosure);
    expect(render({ take }).textContent).not.toContain(disclosure);
  });

  it('shows the status line only when it says something new', () => {
    expect(status(render({})).className).toContain('sr-only');
    expect(
      status(
        render({ controlsDisabled: true, disabledReason: 'Đang quảng cáo.' }),
      ).className,
    ).not.toContain('sr-only');
    expect(
      status(render({ recorder: { ...base.recorder, stage: 'recording' } }))
        .className,
    ).not.toContain('sr-only');
  });

  it('scrolls the words of a checked card, never its actions', () => {
    const node = render({
      take,
      checkResult: checkDictation(TARGET, 'we went to beach'),
    });
    const scroller = node.querySelector('[data-answer-scroll]')!;

    expect(scroller.textContent).toContain(TARGET);
    expect(scroller.querySelector('button')).toBeNull();
  });
});

/** A sample pass under way. */
const playing = { loopPhase: 'playing' } as const;
const button = (node: HTMLElement, name: string) =>
  [...node.querySelectorAll('button')].find(
    (item) => item.textContent?.trim() === name,
  );

describe('the Luyện card while audio plays', () => {
  it('turns only the playback row into Dừng after a check', () => {
    const node = render({
      take,
      checkResult: checkDictation(TARGET, 'we went to beach'),
      ...playing,
    });

    expect(node.textContent).toContain('Máy nghe nghe được');
    expect(button(node, 'Dừng')).toBeDefined();
    expect(button(node, 'Thử lại')).toBeDefined();
    expect(button(node, 'Nghe mẫu')).toBeUndefined();
  });

  it('keeps Kiểm tra where it was before a check', () => {
    const node = render({ take, checkGate: ready, ...playing });

    expect(button(node, 'Dừng')).toBeDefined();
    expect(button(node, 'Thử lại')).toBeDefined();
    expect(button(node, 'Kiểm tra')).toBeDefined();
  });

  it('never cuts the target sentence short', () => {
    for (const patch of [{}, { take }]) {
      const sentence = [...render(patch).querySelectorAll('p')].find(
        (item) => item.textContent === TARGET,
      )!;

      expect(sentence.className).not.toMatch(/line-clamp|truncate/);
    }
  });
});
