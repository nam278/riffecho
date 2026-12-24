// @vitest-environment happy-dom
/** One speed control for Luyện and Nghe chép (owner 2026-12-24). */
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RateToggle } from '@/components/RateToggle';
import { DictationCard } from '@/features/dictation/components/DictationCard';
import { GuidedDrillCard } from '@/features/drill/components/GuidedDrillCard';
import { PLAYBACK_RATES } from '@/lib/playback-rate';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const noop = () => {};
let root: Root | null = null;

async function render(element: ReactElement) {
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () => root?.render(element));
}

afterEach(async () => {
  await act(async () => root?.unmount());
  document.body.innerHTML = '';
});

const group = () => document.querySelector<HTMLElement>('[role="group"]')!;
const options = () => [...group().querySelectorAll('button')];
const texts = () => options().map((button) => button.textContent);
const pressed = () =>
  options()
    .filter((button) => button.getAttribute('aria-pressed') === 'true')
    .map((button) => button.textContent);
const click = (text: string) =>
  act(async () =>
    options()
      .find((button) => button.textContent === text)!
      .click(),
  );
const steps = PLAYBACK_RATES.map((rate) => `${rate}x`);

describe('RateToggle', () => {
  it('is one named group of the steps with the current one pressed', async () => {
    const onChange = vi.fn();
    await render(createElement(RateToggle, { rate: 1, onChange }));
    const name = document.getElementById(
      group().getAttribute('aria-labelledby') ?? '',
    );

    expect(name?.textContent).toBe('Tốc độ nghe');
    expect(texts()).toEqual(steps);
    expect(pressed()).toEqual(['1x']);

    await click('1.5x');
    expect(onChange).toHaveBeenCalledWith(1.5);
  });

  it('keeps the speed when the pressed step is pressed again', async () => {
    const onChange = vi.fn();
    await render(createElement(RateToggle, { rate: 1.25, onChange }));

    await click('1.25x');

    expect(onChange).not.toHaveBeenCalled();
    expect(pressed()).toEqual(['1.25x']);
  });

  it('presses the nearest step for a speed between two', async () => {
    await render(createElement(RateToggle, { rate: 0.9, onChange: noop }));

    expect(pressed()).toEqual(['1x']);
  });
});

/** Opens Tuỳ chọn, where speed is the first item of both cards. */
async function openOptions(label: string) {
  await act(async () =>
    document.querySelector<HTMLElement>(`[aria-label="${label}"]`)!.click(),
  );
  const trigger = document.querySelector(`[aria-controls]`)!;
  return document.getElementById(trigger.getAttribute('aria-controls')!)!;
}

const cards = [
  [
    'Nghe chép',
    'Mở tuỳ chọn nghe chép',
    () =>
      createElement(DictationCard, {
        currentIndex: 0,
        total: 1,
        startMs: 0,
        endMs: 2000,
        rate: 1,
        skipped: false,
        disabled: false,
        canPrevious: false,
        canNext: false,
        draft: '',
        entry: null,
        wordCount: 3,
        sentence: 'two green planets',
        translation: null,
        translating: false,
        onPlay: noop,
        onRateChange: noop,
        onDraftChange: noop,
        onCheck: noop,
        onReveal: noop,
        onRetry: noop,
        onPrevious: noop,
        onNext: noop,
        onSkip: noop,
      }),
  ],
  [
    'Luyện',
    'Mở tuỳ chọn luyện',
    () =>
      createElement(GuidedDrillCard, {
        range: { startMs: 0, endMs: 4_000, source: 'segment' },
        activeIndex: 0,
        total: 1,
        sentenceText: 'two green planets',
        sentenceTranslation: null,
        loopPhase: 'idle',
        take: null,
        live: {
          ready: false,
          supported: false,
          status: 'idle',
          interim: '',
          finals: [],
          text: '',
          error: null,
          engine: 'device',
          availability: null,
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
        nextAvailable: false,
        previousAvailable: false,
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
      }),
  ],
] as const;

describe.each(cards)('the %s card', (_name, label, card) => {
  it('offers the shared steps first in Tuỳ chọn', async () => {
    await render(card());
    const panel = await openOptions(label);

    expect(panel.firstElementChild!.contains(group())).toBe(true);
    expect(group().textContent).toBe(steps.join(''));
  });
});
