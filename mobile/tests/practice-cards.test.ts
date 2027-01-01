// @vitest-environment happy-dom
/**
 * Practice cards (mobile spec §6.4/§6.5): mic-sheet focus, the one-filled-
 * button next-step rule, quiet nav row and bold main actions.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PLAYBACK_RATES } from '@riff/lib/playback-rate';

import { DictationCard } from '@/screens/DictationCard';
import { DictationSummary } from '@/screens/DictationSummary';
import { DrillCard, type DrillCardProps } from '@/screens/DrillCard';
import { ManualAbPanel } from '@/screens/ManualAbPanel';
import { buildDrillCheckResult } from '@/state/drill-check';
import { createRecorderMeter } from '@/state/recorder-meter';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const roots: Root[] = [];
const segment = { id: 's1', startMs: 0, endMs: 4000, text: 'a short sentence' };

afterEach(async () => {
  while (roots.length > 0) {
    const root = roots.pop() as Root;
    await act(async () => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

async function render(element: React.ReactElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(element);
  });
  return {
    container,
    rerender: async (next: React.ReactElement) => {
      await act(async () => {
        root.render(next);
      });
    },
  };
}

function drillProps(overrides: Partial<DrillCardProps> = {}): DrillCardProps {
  return {
    segment,
    currentIndex: 1,
    total: 3,
    recorderStage: 'idle',
    permission: 'granted',
    errorKind: null,
    meter: createRecorderMeter(),
    autoStopMs: 10_000,
    hasTake: false,
    takePlaying: false,
    takePlaybackError: null,
    samplePlaying: false,
    live: {
      ready: true,
      supported: true,
      status: 'idle',
      interim: '',
      text: '',
      error: null,
      engine: 'device' as DrillCardProps['live']['engine'],
    },
    checkGate: { canCheck: false, hint: null } as DrillCardProps['checkGate'],
    checkResult: null,
    rate: 1,
    onRateChange: vi.fn(),
    onPlaySample: vi.fn(),
    onStopPlayback: vi.fn(),
    onRecord: vi.fn(),
    onStopRecord: vi.fn(),
    onToggleTakePlayback: vi.fn(),
    onRetry: vi.fn(),
    onCheck: vi.fn(),
    onPrevious: vi.fn(),
    onNext: vi.fn(),
    onSkip: vi.fn(),
    ...overrides,
  };
}

const drill = (overrides: Partial<DrillCardProps> = {}) =>
  createElement(DrillCard, drillProps(overrides));

function button(container: HTMLElement, label: string): HTMLButtonElement {
  const found = [...container.querySelectorAll('button')].find(
    (node) =>
      node.getAttribute('aria-label') === label ||
      node.textContent?.trim() === label,
  );
  if (found === undefined) throw new Error(`no button "${label}"`);
  return found;
}

function dictation(
  overrides: Partial<React.ComponentProps<typeof DictationCard>> = {},
) {
  return createElement(DictationCard, {
    segment,
    currentIndex: 1,
    total: 3,
    rate: 1,
    draft: '',
    entry: null,
    disabled: false,
    playing: false,
    hasPlayed: false,
    onPlay: vi.fn(),
    onStop: vi.fn(),
    onRateChange: vi.fn(),
    onDraftChange: vi.fn(),
    onCheck: vi.fn(),
    onReveal: vi.fn(),
    onRetry: vi.fn(),
    onPrevious: vi.fn(),
    onNext: vi.fn(),
    onSkip: vi.fn(),
    ...overrides,
  });
}

/** Buttons drawn with a solid fill (the card's "do this next"). */
function filled(container: HTMLElement): string[] {
  return [...container.querySelectorAll('button')]
    .filter((node) => {
      const classes = node.className.split(/\s+/);
      return (
        classes.includes('bg-primary') || classes.includes('bg-secondary')
      );
    })
    .map((node) => node.textContent?.trim() ?? '');
}

const icon = (node: HTMLElement) =>
  node.querySelector('svg')?.getAttribute('class') ?? '';

describe('DictationCard next step (one filled button)', () => {
  it('before the sentence was played, Nghe câu is the primary with Play', async () => {
    const { container } = await render(dictation());
    expect(filled(container)).toEqual(['Nghe câu']);
    expect(icon(button(container, 'Nghe câu'))).toContain('lucide-play');
  });

  it('hands the fill to Kiểm tra once the field holds text', async () => {
    const { container } = await render(dictation({ draft: 'typed early' }));
    expect(filled(container)).toEqual(['Kiểm tra']);
    expect(button(container, 'Kiểm tra').disabled).toBe(false);
  });

  it('keeps every action outline while the summary leads, text or not', async () => {
    const { container } = await render(
      dictation({ draft: 'typed early', summaryShown: true }),
    );
    expect(filled(container)).toEqual([]);
  });

  it('after playing, Phát lại is outline and Kiểm tra takes over', async () => {
    const { container } = await render(dictation({ hasPlayed: true }));
    expect(filled(container)).toEqual(['Kiểm tra']);
    expect(icon(button(container, 'Phát lại'))).toContain('lucide-rotate-ccw');
    expect(button(container, 'Kiểm tra').disabled).toBe(true);
  });

  it('fills nothing once answered; an unplayed replay still reads Play', async () => {
    const { container } = await render(
      dictation({ entry: { status: 'revealed', result: null } as never }),
    );
    expect(filled(container)).toEqual([]);
    expect(icon(button(container, 'Nghe câu'))).toContain('lucide-play');
  });
});

describe('DrillCard next step (one filled button)', () => {
  const canCheck = { canCheck: true, hint: null } as DrillCardProps['checkGate'];

  it('fills only Ghi âm before there is a take', async () => {
    const { container } = await render(drill());
    expect(filled(container)).toEqual(['Ghi âm']);
  });

  it('fills only Kiểm tra once a take can be checked', async () => {
    const { container } = await render(
      drill({ hasTake: true, checkGate: canCheck }),
    );
    expect(filled(container)).toEqual(['Kiểm tra']);
  });

  it('leaves Kiểm tra outline while the take cannot be checked', async () => {
    const { container } = await render(drill({ hasTake: true }));
    expect(filled(container)).toEqual([]);
    expect(button(container, 'Kiểm tra — so chữ Máy nghe với câu đích')).toBeTruthy();
  });
});

describe('practice card weight', () => {
  const NAV = ['Câu trước', 'Câu sau', 'Bỏ qua câu này'];

  it.each([
    ['Nghe chép', () => dictation(), ['Nghe câu', 'Xem đáp án', 'Kiểm tra']],
    ['Luyện', () => drill(), ['Nghe mẫu một lượt', 'Ghi âm bản của bạn']],
  ])(
    '%s: bold main actions over a quiet nav row',
    async (_mode, card, actions) => {
      const { container } = await render(card());
      for (const label of actions) {
        expect(button(container, label).className).toContain('font-bold');
      }
      const row = button(container, NAV[0] as string).parentElement;
      expect(row).toBe(button(container, NAV[2] as string).parentElement);
      for (const rule of [
        'grid-cols-3',
        '[&>button]:min-h-11',
        '[&>button]:border-transparent!',
        '[&>button]:bg-transparent!',
        '[&>button]:shadow-none!',
        '[&>button]:text-[13px]',
      ]) {
        expect(row?.className).toContain(rule);
      }
    },
  );
});

describe('DrillCard mic sheet focus', () => {
  const press = async (node: HTMLElement) => {
    await act(async () => {
      node.click();
    });
  };

  it('asks nothing on arrival: the sheet opens on the first Ghi âm', async () => {
    const { container } = await render(drill({ permission: 'prompt' }));
    expect(container.querySelector('[role="dialog"]')).toBeNull();

    await press(button(container, 'Ghi âm bản của bạn'));
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it('focuses Để sau on open and returns focus to Ghi âm on close', async () => {
    const { container } = await render(drill({ permission: 'prompt' }));
    await press(button(container, 'Ghi âm bản của bạn'));
    expect(document.activeElement).toBe(button(container, 'Để sau'));

    await act(async () => {
      button(container, 'Để sau').click();
      // Past the sheet's slide out.
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(document.activeElement).toBe(
      button(container, 'Ghi âm bản của bạn'),
    );
  });

  it('moves focus to Dừng when the sheet closes because recording started', async () => {
    const { container, rerender } = await render(
      drill({ permission: 'prompt' }),
    );
    await press(button(container, 'Ghi âm bản của bạn'));
    await rerender(
      drill({ permission: 'granted', recorderStage: 'recording' }),
    );
    expect(document.activeElement).toBe(
      button(container, 'Dừng ghi âm bản nói'),
    );
    // The take is over and the OS still says "ask": no sheet by itself.
    await rerender(drill({ permission: 'prompt' }));
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });
});

describe('DrillCard while audio plays', () => {
  const names = (container: HTMLElement) =>
    [...container.querySelectorAll('button')].map(
      (node) => node.textContent?.trim() ?? '',
    );
  const checkResult = buildDrillCheckResult({
    target: segment.text,
    transcript: 'a short',
    ignoreEdgeExtras: true,
  });

  it.each([
    ['the sample', { samplePlaying: true }],
    ['the take', { takePlaying: true }],
  ])(
    'keeps the diff and swaps only the playback row for Dừng (%s)',
    async (_name, playing) => {
      const { container } = await render(
        drill({ hasTake: true, checkResult, ...playing }),
      );
      expect(container.textContent).toContain('Máy nghe nghe được');
      expect(names(container)).toContain('Dừng');
      expect(names(container)).toContain('Thử lại');
      expect(names(container)).not.toContain('Nghe mẫu');
    },
  );

  it('keeps Kiểm tra under Dừng before the check', async () => {
    const { container } = await render(
      drill({ hasTake: true, samplePlaying: true }),
    );
    expect(names(container)).toContain('Dừng');
    expect(names(container)).toContain('Kiểm tra');
  });

  it('shows the whole target sentence', async () => {
    const { container } = await render(drill());
    const target = container.querySelector('[data-lookup-text]');
    expect(target?.textContent).toBe(segment.text);
    expect(target?.className).not.toContain('line-clamp');
  });
});

describe('DictationCard after a check', () => {
  const answered = { status: 'revealed', result: null } as never;
  const FILL = '[&>button:nth-child(2)]:bg-primary!';
  const navRow = (container: HTMLElement) =>
    button(container, 'Câu sau').parentElement?.className ?? '';

  it('fills Câu sau as the next step, leaving the answer row outline', async () => {
    const { container } = await render(dictation({ entry: answered }));
    expect(navRow(container)).toContain(FILL);
    expect(filled(container)).toEqual([]);
  });

  it.each([
    ['the sentence is unanswered', {}],
    ['the summary leads', { entry: answered, summaryShown: true }],
    ['there is nowhere to go', { entry: answered, currentIndex: 2 }],
  ])('keeps Câu sau quiet when %s', async (_name, props) => {
    const { container } = await render(dictation(props));
    expect(navRow(container)).not.toContain(FILL);
  });

  it('offers Câu sau on the last sentence while there are gaps', async () => {
    const { container } = await render(
      dictation({ currentIndex: 2, gapElsewhere: true }),
    );
    expect(button(container, 'Câu sau').disabled).toBe(false);
  });

  it.each([
    ['unanswered', null],
    ['answered', answered],
  ])('turns the play button into Dừng during a pass (%s)', async (_name, entry) => {
    const onStop = vi.fn();
    const { container } = await render(
      dictation({ entry, playing: true, hasPlayed: true, onStop }),
    );
    const stop = button(container, 'Dừng');
    expect(stop.disabled).toBe(false);
    await act(async () => {
      stop.click();
    });
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it('types what was heard without keyboard corrections', async () => {
    const { container } = await render(dictation());
    const box = container.querySelector('textarea');
    expect(box?.getAttribute('autocorrect')).toBe('off');
    expect(box?.getAttribute('autocapitalize')).toBe('none');
    expect(box?.getAttribute('spellcheck')).toBe('false');
  });
});

/** A keydown on the dictation field; false when the line break was stopped. */
async function press(
  container: HTMLElement,
  init: KeyboardEventInit & { keyCode?: number },
): Promise<boolean> {
  const box = container.querySelector('textarea') as HTMLTextAreaElement;
  let passed = true;
  await act(async () => {
    passed = box.dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles: true,
        cancelable: true,
        key: 'Enter',
        ...init,
      }),
    );
  });
  return passed;
}

/** The keyboard's `beforeinput`; false when it was stopped. */
async function lineBreak(
  container: HTMLElement,
  inputType = 'insertLineBreak',
): Promise<boolean> {
  const box = container.querySelector('textarea') as HTMLTextAreaElement;
  let passed = true;
  await act(async () => {
    passed = box.dispatchEvent(
      new InputEvent('beforeinput', {
        bubbles: true,
        cancelable: true,
        inputType,
      }),
    );
  });
  return passed;
}

describe('the dictation keyboard', () => {
  it('asks for a Done key', async () => {
    const { container } = await render(dictation());
    expect(
      container.querySelector('textarea')?.getAttribute('enterkeyhint'),
    ).toBe('done');
  });

  it('checks on Enter, without a line break, and closes the keyboard', async () => {
    const onCheck = vi.fn();
    const { container } = await render(
      dictation({ draft: 'a short sentence', onCheck }),
    );
    const box = container.querySelector('textarea') as HTMLTextAreaElement;
    box.focus();
    expect(await press(container, {})).toBe(false);
    expect(onCheck).toHaveBeenCalledTimes(1);
    expect(document.activeElement).not.toBe(box);
  });

  it.each([
    ['nothing is typed', { draft: '  ' }, {}],
    ['the key is held', { draft: 'a short sentence' }, { repeat: true }],
  ])('does nothing on Enter when %s', async (_name, props, init) => {
    const onCheck = vi.fn();
    const { container } = await render(dictation({ ...props, onCheck }));
    expect(await press(container, init)).toBe(false);
    expect(onCheck).not.toHaveBeenCalled();
  });

  it.each([
    ['is composing', { isComposing: true }],
    ['reports the composition key code', { keyCode: 229 }],
  ])('leaves an Enter that only confirms a candidate while it %s', async (_name, init) => {
    const onCheck = vi.fn();
    const { container } = await render(
      dictation({ draft: 'a short sentence', onCheck }),
    );
    expect(await press(container, init)).toBe(true);
    expect(onCheck).not.toHaveBeenCalled();
  });

  it.each(['insertLineBreak', 'insertParagraph'])(
    'checks the committed text when a composing keyboard sends %s',
    async (inputType) => {
      const stale = vi.fn();
      const onCheck = vi.fn();
      const { container, rerender } = await render(
        dictation({ draft: 'a short', onCheck: stale }),
      );
      const box = container.querySelector('textarea') as HTMLTextAreaElement;
      box.focus();
      await press(container, { isComposing: true, keyCode: 229 });
      // The keyboard commits the last word, then sends the line break.
      await rerender(dictation({ draft: 'a short sentence', onCheck }));

      expect(await lineBreak(container, inputType)).toBe(false);
      expect(onCheck).toHaveBeenCalledTimes(1);
      expect(stale).not.toHaveBeenCalled();
      expect(document.activeElement).not.toBe(box);
    },
  );

  it('checks once when Enter was already handled', async () => {
    const onCheck = vi.fn();
    const { container } = await render(
      dictation({ draft: 'a short sentence', onCheck }),
    );
    await press(container, {});
    await lineBreak(container);
    expect(onCheck).toHaveBeenCalledTimes(1);
  });

  it('adds no line break and checks nothing while the field is empty', async () => {
    const onCheck = vi.fn();
    const { container } = await render(dictation({ draft: ' ', onCheck }));
    await press(container, { keyCode: 229 });
    expect(await lineBreak(container)).toBe(false);
    expect(onCheck).not.toHaveBeenCalled();
  });

  it('lets ordinary typing through', async () => {
    const onCheck = vi.fn();
    const { container } = await render(
      dictation({ draft: 'a short', onCheck }),
    );
    expect(await lineBreak(container, 'insertText')).toBe(true);
    expect(onCheck).not.toHaveBeenCalled();
  });
});

describe('the keyboard over Nghe chép', () => {
  const vv = Object.assign(new EventTarget(), { height: 640, offsetTop: 0 });
  let rowBottom = 500;
  let scrolled: Array<[Element, unknown]> = [];
  const original = window.visualViewport;

  beforeEach(() => {
    vv.height = 640;
    vv.offsetTop = 0;
    rowBottom = 500;
    scrolled = [];
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: vv,
    });
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      () => ({ bottom: rowBottom }) as DOMRect,
    );
    Element.prototype.scrollIntoView = function (arg?: unknown) {
      scrolled.push([this, arg]);
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: original,
    });
  });

  /** Let the reveal wait for the layout it follows. */
  const frame = () =>
    act(async () => {
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    });

  async function keyboard(height: number) {
    vv.height = height;
    await act(async () => {
      vv.dispatchEvent(new Event('resize'));
    });
    await frame();
  }

  const actionRow = (container: HTMLElement) =>
    button(container, 'Kiểm tra').parentElement;

  it('scrolls the whole button row above it once the field has focus', async () => {
    const { container } = await render(dictation());
    container.querySelector('textarea')?.focus();
    await keyboard(340);
    expect(scrolled.at(-1)).toEqual([actionRow(container), { block: 'end' }]);
    // Room under the row, so its border and shadow clear the keyboard too.
    expect(actionRow(container)?.className).toContain('scroll-mb-2');
  });

  it('follows the row down when the text wraps', async () => {
    const { container, rerender } = await render(dictation({ draft: 'one' }));
    container.querySelector('textarea')?.focus();
    rowBottom = 300;
    await keyboard(340);
    expect(scrolled).toEqual([]);

    rowBottom = 360;
    await rerender(dictation({ draft: 'one two three four five six' }));
    await frame();
    expect(scrolled.at(-1)?.[0]).toBe(actionRow(container));
  });

  it('leaves the screen alone while the row is visible or the field is not focused', async () => {
    const { container } = await render(dictation());
    await keyboard(340);
    expect(scrolled).toEqual([]);

    container.querySelector('textarea')?.focus();
    await keyboard(640);
    expect(scrolled).toEqual([]);
  });
});

describe('ManualAbPanel preview', () => {
  it('turns into an enabled Dừng while the range plays', async () => {
    const onStopPreview = vi.fn();
    const { container } = await render(
      createElement(ManualAbPanel, {
        currentTimeMs: 0,
        draft: { aMs: 0, bMs: 5_000 },
        playing: true,
        onSetA: vi.fn(),
        onSetB: vi.fn(),
        onNudge: vi.fn(),
        onPlayPreview: vi.fn(),
        onStopPreview,
        onStartTraining: vi.fn(),
      }),
    );
    const stop = [...container.querySelectorAll('button')].find(
      (node) => node.textContent?.trim() === 'Dừng',
    );
    expect(stop?.disabled).toBe(false);
    await act(async () => {
      stop?.click();
    });
    expect(onStopPreview).toHaveBeenCalledTimes(1);
  });
});

describe('DictationSummary counts', () => {
  const summary = {
    total: 3,
    attempted: 2,
    correct: 0,
    words: 0,
    near: 0,
    revealed: 2,
    skipped: 1,
  };

  it('leaves the word count out when nothing was graded', async () => {
    const { container } = await render(
      createElement(DictationSummary, {
        summary,
        onRestart: vi.fn(),
        onHome: vi.fn(),
      }),
    );
    expect(container.textContent).toContain(
      'Đã chép 2/3 · đã xem 2 · bỏ qua 1',
    );
    expect(container.textContent).not.toContain('0/0');
  });
});

describe('card header on one row', () => {
  const checkedEntry = {
    status: 'checked',
    typed: 'a short',
    result: buildDrillCheckResult({
      target: segment.text,
      transcript: 'a short',
      ignoreEdgeExtras: true,
    }),
  } as never;

  it('drops the button words when Giải thích joins Tuỳ chọn', async () => {
    const { container } = await render(
      dictation({ entry: checkedEntry, onExplainSentence: vi.fn() }),
    );
    for (const label of ['Giải thích câu này', 'Mở tuỳ chọn nghe chép']) {
      const node = button(container, label);
      expect(node.textContent).toBe('');
      expect(node.className).toContain('size-11');
    }
  });

  it('keeps the word on a lone Tuỳ chọn', async () => {
    const { container } = await render(dictation({ entry: checkedEntry }));
    expect(button(container, 'Mở tuỳ chọn nghe chép').textContent).toBe(
      'Tuỳ chọn',
    );
  });

  it.each([
    ['Giải thích', { onExplainSentence: vi.fn() }],
    ['A/B', { onEditManualRange: vi.fn(), rangeSource: 'manual' as const }],
  ])('does the same in Luyện beside %s', async (_name, extra) => {
    const { container } = await render(drill(extra));
    const options = button(container, 'Mở tuỳ chọn luyện');
    expect(options.textContent).toBe('');
    for (const node of options.parentElement!.querySelectorAll('button')) {
      expect(node.textContent).toBe('');
      expect(node.className).toContain('size-11');
    }
  });
});

describe('answered card keeps its actions in view', () => {
  const result = buildDrillCheckResult({
    target: segment.text,
    transcript: 'a short',
    ignoreEdgeExtras: true,
  });
  const scroller = (container: HTMLElement) =>
    container.querySelector('[data-answer-scroll]')!;

  it('scrolls only the text part of a checked sentence', async () => {
    const { container } = await render(
      dictation({
        draft: 'a short',
        entry: { status: 'checked', typed: 'a short', result } as never,
      }),
    );
    const text = scroller(container);
    expect(text.querySelector('textarea')).not.toBeNull();
    expect(text.querySelector('[data-lookup-text]')).not.toBeNull();
    expect(text.querySelector('button')).toBeNull();
    for (const label of ['Nghe câu', 'Thử lại', 'Câu sau']) {
      expect(container.textContent).toContain(label);
    }
  });

  it('draws no empty answer box after Xem đáp án with nothing typed', async () => {
    const { container } = await render(
      dictation({ entry: { status: 'revealed', result: null } as never }),
    );
    expect(container.querySelector('textarea')).toBeNull();
  });

  it('keeps the field while unanswered', async () => {
    const { container } = await render(dictation());
    expect(container.querySelector('textarea')).not.toBeNull();
  });

  it('scrolls only the text part of a checked take', async () => {
    const { container } = await render(
      drill({ hasTake: true, checkResult: result }),
    );
    const text = scroller(container);
    expect(text.textContent).toContain('Máy nghe nghe được');
    expect(text.querySelector('button')).toBeNull();
    for (const label of ['Nghe mẫu', 'Nghe giọng mình']) {
      expect(button(container, label)).toBeTruthy();
    }
  });
});

describe('the sample status line', () => {
  const status = (container: HTMLElement) =>
    container.querySelector('[role="status"]');

  it('is read out but takes no room while audio plays', async () => {
    const { container } = await render(drill({ samplePlaying: true }));
    expect(status(container)?.textContent).toContain('Đang phát mẫu');
    expect(status(container)?.className).toContain('sr-only');
  });

  it('stays visible for a problem', async () => {
    const { container } = await render(drill({ permission: 'denied' }));
    expect(status(container)?.className).not.toContain('sr-only');
  });
});

describe('a diff taller than the room it has', () => {
  const result = buildDrillCheckResult({
    target: segment.text,
    transcript: 'a short',
    ignoreEdgeExtras: true,
  });

  // A column-reverse scroller starts at its end, where the diff is.
  it.each([
    [
      'Nghe chép',
      () =>
        dictation({
          draft: 'a short',
          entry: { status: 'checked', typed: 'a short', result } as never,
        }),
    ],
    ['Luyện', () => drill({ hasTake: true, checkResult: result })],
  ])('opens the text part at its end (%s)', async (_name, card) => {
    const { container } = await render(card());
    const scroller = container.querySelector('[data-answer-scroll]')!;
    expect(scroller.className).toContain('flex-col-reverse');
    expect(scroller.children).toHaveLength(1);
    expect(scroller.firstElementChild?.className).toContain('shrink-0');
  });
});

describe('practice card translations', () => {
  it('shows the Luyện target sentence translation under the sentence', async () => {
    const { container } = await render(
      drill({ sentenceTranslation: 'Một câu ngắn.' }),
    );
    const target = container.querySelector('[data-lookup-text]')!;
    const line = [...container.querySelectorAll<HTMLElement>('p')].find(
      (node) => node.getAttribute('lang') === 'vi',
    );
    expect(line?.textContent).toBe('Một câu ngắn.');
    expect(line?.className).toContain('line-clamp-1');
    expect(line?.className).toContain('italic');
    expect(target.nextElementSibling).toBe(line);
  });

  it('keeps the Luyện sentence translation absent when none is available', async () => {
    const { container } = await render(drill());
    expect(container.querySelector('[lang="vi"]')).toBeNull();
  });

  it('shows the Nghe chép translation only once answered, after the answer', async () => {
    const hidden = await render(
      dictation({ translation: 'Bản dịch chưa được mở.', translating: true }),
    );
    expect(hidden.container.textContent).not.toContain('Bản dịch chưa được mở.');
    expect(hidden.container.textContent).not.toContain('Đang dịch…');

    const answered = await render(
      dictation({
        entry: { status: 'revealed', result: null } as never,
        translation: 'Một câu ngắn.',
        translating: false,
      }),
    );
    const line = answered.container.querySelector<HTMLElement>('[lang="vi"]');
    expect(line?.textContent).toBe('Một câu ngắn.');
    expect(line?.className).toContain('text-[13px]');
    expect(line?.className).toContain('italic');
    expect(line?.className).toContain('select-none');
  });

  it('shows Đang dịch… while the exposed sentence translation is loading', async () => {
    const { container } = await render(
      dictation({
        entry: { status: 'checked', typed: 'a short', result: null } as never,
        translating: true,
      }),
    );
    const line = container.querySelector<HTMLElement>('[lang="vi"]');
    expect(line?.textContent).toBe('Đang dịch…');
    expect(line?.className).toContain('text-[11px]');
    expect(line?.className).toContain('italic');
  });
});

describe('one speed control for Luyện and Nghe chép (owner 2026-12-24)', () => {
  const cards = [
    [
      'Nghe chép',
      'Mở tuỳ chọn nghe chép',
      (rate: number, onRateChange: (rate: number) => void) =>
        dictation({ rate: rate as never, onRateChange }),
    ],
    [
      'Luyện',
      'Mở tuỳ chọn luyện',
      (rate: number, onRateChange: (rate: number) => void) =>
        drill({ rate, onRateChange }),
    ],
  ] as const;

  it.each(cards)(
    'offers the shared steps at 44pt first in Tuỳ chọn (%s)',
    async (_name, open, card) => {
      const onRateChange = vi.fn();
      const { container } = await render(card(1, onRateChange));
      await act(async () => button(container, open).click());
      const trigger = container.querySelector('[aria-controls]')!;
      const panel = document.getElementById(
        trigger.getAttribute('aria-controls')!,
      )!;
      const group = panel.querySelector('[role="group"]')!;
      const steps = [...group.querySelectorAll('button')];

      expect(panel.firstElementChild!.contains(group)).toBe(true);
      expect(
        document.getElementById(group.getAttribute('aria-labelledby')!)
          ?.textContent,
      ).toBe('Tốc độ nghe');
      expect(steps.map((step) => step.textContent)).toEqual(
        PLAYBACK_RATES.map((rate) => `${rate}x`),
      );
      expect(
        steps.every((step) => step.classList.contains('min-h-11')),
      ).toBe(true);

      await act(async () => button(container, '1x').click());
      expect(onRateChange).not.toHaveBeenCalled();
      expect(button(container, '1x').getAttribute('aria-pressed')).toBe(
        'true',
      );
    },
  );
});
