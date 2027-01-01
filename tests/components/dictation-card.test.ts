// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { DictationCard } from '@/features/dictation/components/DictationCard';
import { checkDictation } from '@/lib/dictation';

const noop = () => {};
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const unanswered = {
  currentIndex: 1,
  total: 6,
  startMs: 5_000,
  endMs: 9_200,
  rate: 1 as const,
  skipped: false,
  disabled: false,
  canPrevious: true,
  canNext: true,
  draft: '',
  entry: null,
  wordCount: 9,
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
};

const render = (patch: object) => {
  const node = document.createElement('div');
  node.innerHTML = renderToStaticMarkup(
    createElement(DictationCard, { ...unanswered, ...patch }),
  );
  return node;
};

const filled = (node: HTMLElement) =>
  [...node.querySelectorAll('button')]
    .filter((button) =>
      /(^|\s)bg-(primary|secondary)(\s|$)/.test(button.className),
    )
    .map((button) => button.textContent?.trim());

describe('DictationCard', () => {
  it('says when a near word counts, not that it never does', () => {
    const sentence = 'two green planets';
    const typed = 'two green planet';
    const markup = renderToStaticMarkup(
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
        draft: typed,
        entry: {
          status: 'checked',
          typed,
          result: checkDictation(sentence, typed)!,
        },
        wordCount: 3,
        sentence,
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
    );
    const shown = markup.replace(/<[^>]*>/g, '');
    expect(shown).toContain(
      'Gần đúng chỉ được tính khi ít nhất nửa câu đúng hẳn.',
    );
    expect(shown).not.toContain('không tính là đúng');
  });

  it('puts the sentence number and its time on one row, with no eyebrow', () => {
    const node = render({});
    const row = node.querySelector('[data-slot="dictation-head"]')!;

    expect(row.textContent).toContain('Câu 2/6');
    expect(row.textContent).toContain('0:05–0:09');
    expect(node.textContent).not.toContain('Nghe chép');
  });

  it('keeps the shortcuts and the hidden-text note in Tuỳ chọn', () => {
    const node = render({});

    expect(node.textContent).not.toContain('Tự phát một lượt');
    expect(node.textContent).not.toContain('đang được ẩn');
    expect(node.textContent).not.toContain('Ctrl/Cmd+Enter');
    expect(node.querySelector('textarea')!.getAttribute('placeholder')).toContain(
      '9 từ',
    );
  });

  it('draws no frame of its own around the field', () => {
    expect(render({}).querySelector('.comic-panel')).toBeNull();
  });

  it('fills one button at most: Kiểm tra once there is something to check', () => {
    expect(filled(render({}))).toEqual([]);
    expect(filled(render({ draft: 'two' }))).toEqual(['Kiểm tra']);
  });

  it('keeps the disabled Kiểm tra readable rather than faded', () => {
    const check = [...render({}).querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Kiểm tra',
    )!;

    expect(check.disabled).toBe(true);
    expect(check.hasAttribute('data-idle-check')).toBe(true);
  });

  it('reports typing only while the field holds text and has the focus', async () => {
    const onTypingChange = vi.fn();
    const root = createRoot(
      document.body.appendChild(document.createElement('div')),
    );
    const draw = (draft: string) =>
      act(async () =>
        root.render(
          createElement(DictationCard, {
            ...unanswered,
            draft,
            onTypingChange,
          }),
        ),
      );

    await draw('');
    const field = document.querySelector('textarea')!;
    expect(document.activeElement).toBe(field);
    expect(onTypingChange).not.toHaveBeenCalledWith(true);

    await draw('two');
    expect(onTypingChange).toHaveBeenLastCalledWith(true);

    await act(async () => field.blur());
    expect(onTypingChange).toHaveBeenLastCalledWith(false);

    await act(async () => field.focus());
    await act(async () => root.unmount());
    expect(onTypingChange).toHaveBeenLastCalledWith(false);
    document.body.innerHTML = '';
  });
});

describe('DictationCard head row', () => {
  const head = (patch: object) =>
    render(patch).querySelector('[data-slot="dictation-head"]')!;

  it('counts the words typed against the words to write, once typing', () => {
    expect(head({ draft: 'two green' }).textContent).toContain('2/9 từ');
    expect(head({}).textContent).not.toContain('/9 từ');
    expect(
      head({
        draft: 'two green',
        entry: { status: 'revealed', result: null },
      }).textContent,
    ).not.toContain('/9 từ');
  });

  it('keeps the running count out of any live region', () => {
    const count = [...head({ draft: 'two green' }).querySelectorAll('span')]
      .find((span) => span.textContent === '2/9 từ')!;

    expect(count.closest('[aria-live]')).toBeNull();
  });

  it('promises Enter for the next sentence only when there is one', () => {
    const revealed = (canNext: boolean) =>
      render({ canNext, entry: { status: 'revealed' } })
        .querySelector('textarea')!
        .getAttribute('placeholder');

    expect(revealed(true)).toBe('Enter để sang câu sau');
    expect(revealed(false)).toBe('');
  });

  it('says that Enter checks, on the field and on the button', () => {
    const node = render({});

    expect(node.querySelector('textarea')!.getAttribute('placeholder')).toContain(
      'Enter để kiểm tra',
    );
    expect(
      [...node.querySelectorAll('button')]
        .find((button) => button.textContent?.trim() === 'Kiểm tra')!
        .getAttribute('title'),
    ).toBe('Enter để kiểm tra');
  });

  it('keeps "không tính điểm" with the revealed answer', () => {
    const chip = [
      ...head({ entry: { status: 'revealed', result: null } }).querySelectorAll(
        'span',
      ),
    ].find((span) => span.textContent?.startsWith('Đã xem đáp án'))!;

    expect(chip.textContent).toContain('không tính điểm');
    expect(chip.getAttribute('title')).toContain('không tính điểm');
  });
});

// The panel above unfolds when typing ends. If that happens between the press
// and the click, the button under the pointer has moved and the press is lost.
describe('DictationCard typing while its own buttons are used', () => {
  const mount = async () => {
    const onTypingChange = vi.fn();
    const onCheck = vi.fn();
    const node = document.body.appendChild(document.createElement('div'));
    const outside = document.body.appendChild(document.createElement('button'));
    const root = createRoot(node);
    await act(async () =>
      root.render(
        createElement(DictationCard, {
          ...unanswered,
          draft: 'two',
          onCheck,
          onTypingChange,
        }),
      ),
    );
    const field = node.querySelector('textarea')!;
    const check = [...node.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Kiểm tra',
    )!;
    expect(document.activeElement).toBe(field);
    expect(onTypingChange).toHaveBeenLastCalledWith(true);
    onTypingChange.mockClear();
    return {
      check,
      field,
      outside,
      root,
      onCheck,
      onTypingChange,
      typing: () => onTypingChange.mock.calls.at(-1)?.[0] ?? true,
    };
  };
  const fire = (target: Element, type: string) =>
    act(async () => {
      target.dispatchEvent(new PointerEvent(type, { bubbles: true }));
    });
  const settle = () =>
    act(() => new Promise<void>((done) => setTimeout(done, 5)));
  const close = async (root: ReturnType<typeof createRoot>) => {
    await act(async () => root.unmount());
    document.body.innerHTML = '';
  };

  it('stays typing through a press on a button that takes the focus', async () => {
    const { check, root, onCheck, onTypingChange, typing } = await mount();

    await fire(check, 'pointerdown');
    await act(async () => check.focus());
    expect(typing()).toBe(true);
    // A browser sends the click in the same task as the release.
    await act(async () => {
      check.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      check.click();
    });
    await settle();

    expect(onCheck).toHaveBeenCalledTimes(1);
    expect(onTypingChange).not.toHaveBeenCalledWith(false);
    await close(root);
  });

  it('stays typing through a press on a button that takes no focus', async () => {
    const { check, field, root, onCheck, onTypingChange, typing } =
      await mount();

    await fire(check, 'pointerdown');
    await act(async () => field.blur());
    expect(typing()).toBe(true);
    // A browser sends the click in the same task as the release.
    await act(async () => {
      check.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      check.click();
    });
    await settle();

    expect(onCheck).toHaveBeenCalledTimes(1);
    expect(onTypingChange).not.toHaveBeenCalledWith(false);
    await close(root);
  });

  it('ends once a press leaves the focus nowhere in the card', async () => {
    const { check, field, root, typing } = await mount();

    await fire(check, 'pointerdown');
    await act(async () => field.blur());
    await fire(check, 'pointerup');
    await settle();

    expect(typing()).toBe(false);
    await close(root);
  });

  it('follows the keyboard: folded inside the card, open once it leaves', async () => {
    const { check, outside, root, typing } = await mount();

    await act(async () => check.focus());
    expect(typing()).toBe(true);
    await act(async () => outside.focus());

    expect(typing()).toBe(false);
    await close(root);
  });
});

describe('DictationCard Enter', () => {
  it('checks once and keeps the result when the key is held', async () => {
    const calls: string[] = [];
    let entry: object | null = null;
    const result = checkDictation('two green planets', 'two green planets');
    const node = document.createElement('div');
    document.body.appendChild(node);
    const root = createRoot(node);
    const show = () =>
      act(async () => {
        root.render(
          createElement(DictationCard, {
            ...unanswered,
            draft: 'two green planets',
            entry: entry as never,
            onCheck: () => {
              calls.push('check');
              entry = { status: 'checked', result };
            },
            onNext: () => calls.push('next'),
          }),
        );
      });
    await show();
    const press = async (repeat: boolean) => {
      const event = new KeyboardEvent('keydown', {
        key: 'Enter',
        repeat,
        bubbles: true,
        cancelable: true,
      });
      await act(async () => {
        node.querySelector('textarea')?.dispatchEvent(event);
      });
      await show();
      return event;
    };

    await press(false);
    const held = await press(true);
    await press(true);

    expect(calls).toEqual(['check']);
    // Nor may the held key type line breaks into the answer.
    expect(held.defaultPrevented).toBe(true);

    await press(false);
    expect(calls).toEqual(['check', 'next']);
    await act(async () => root.unmount());
    node.remove();
  });
});

describe('DictationCard during an ad', () => {
  it('leaves the field readable and focused, and acts on no key', async () => {
    const onCheck = vi.fn();
    const onPlay = vi.fn();
    const onNext = vi.fn();
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    const show = (patch: object) =>
      act(async () => {
        root.render(
          createElement(DictationCard, {
            ...unanswered,
            draft: 'two green',
            onCheck,
            onPlay,
            onNext,
            ...patch,
          }),
        );
      });
    await show({});
    const field = host.querySelector('textarea')!;
    field.focus();

    await show({ disabled: true });

    expect(field.disabled).toBe(false);
    expect(field.readOnly).toBe(true);
    expect(document.activeElement).toBe(field);
    for (const init of [{}, { ctrlKey: true }]) {
      await act(async () => {
        field.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, ...init }),
        );
      });
    }
    expect(onCheck).not.toHaveBeenCalled();
    expect(onPlay).not.toHaveBeenCalled();
    expect(onNext).not.toHaveBeenCalled();

    await act(async () => root.unmount());
    host.remove();
  });
});

const buttons = (node: HTMLElement) =>
  [...node.querySelectorAll('button')].map((item) => item.textContent?.trim());
const navRow = (node: HTMLElement) =>
  node.querySelector('[aria-label="Câu sau"]')!.parentElement!;
const answered = {
  draft: 'two green planets',
  entry: {
    status: 'checked',
    typed: 'two green planets',
    result: checkDictation('two green planets', 'two green planets')!,
  },
};

describe('DictationCard while the sentence plays', () => {
  it.each([
    ['before an answer', {}],
    ['after a check', answered],
  ])('offers Dừng in place of Phát lại %s', (_name, patch) => {
    const node = render({ ...patch, playing: true });

    expect(buttons(node)).toContain('Dừng');
    expect(buttons(node)).not.toContain('Phát lại');
  });
});

describe('the next step after an answer', () => {
  it('fills Câu sau, and nothing else', () => {
    const node = render(answered);

    expect(navRow(node).hasAttribute('data-next-step')).toBe(true);
    expect(filled(node)).toEqual([]);
  });

  it.each([
    ['before an answer', {}],
    ['with the recap on screen', { ...answered, summaryShown: true }],
    ['with nowhere to go', { ...answered, canNext: false }],
    ['during an ad', { ...answered, disabled: true }],
  ])('leaves the row quiet %s', (_name, patch) => {
    const row = navRow(render(patch));

    expect(row.hasAttribute('data-quiet')).toBe(true);
    expect(row.hasAttribute('data-next-step')).toBe(false);
  });
});

describe('the dictation field', () => {
  // A spelling hint or an autocorrection would give the answer away.
  it('lets the browser neither check nor correct the words', () => {
    const field = render({}).querySelector('textarea')!;

    expect(field.getAttribute('spellcheck')).toBe('false');
    expect(field.getAttribute('autocorrect')).toBe('off');
    expect(field.getAttribute('autocapitalize')).toBe('none');
  });
});

// A screen reader must not talk over the sentence: Dừng/Phát lại changes at
// every pass, so only the answer is announced.
describe('DictationCard live region', () => {
  const regions = (node: HTMLElement) => [
    ...node.querySelectorAll('[aria-live="polite"]'),
  ];

  it('announces the answer and no control', () => {
    const node = render({ ...answered, translation: 'hai hành tinh xanh' });
    const [region, ...others] = regions(node);

    expect(others).toEqual([]);
    expect(region!.textContent).toContain('hai hành tinh xanh');
    expect(region!.querySelector('p[lang="vi"]')?.className).toContain('italic');
    expect(region!.querySelector('button, textarea')).toBeNull();
    for (const button of node.querySelectorAll('button')) {
      expect(button.closest('[aria-live]')).toBeNull();
    }
  });

  it('is in place, and empty, before the answer arrives', () => {
    const [region, ...others] = regions(render({ playing: true }));

    expect(others).toEqual([]);
    expect(region!.textContent).toBe('');
  });
});

describe('DictationCard unmounted during a press', () => {
  const press = async () => {
    const node = document.body.appendChild(document.createElement('div'));
    const root = createRoot(node);
    await act(async () =>
      root.render(createElement(DictationCard, { ...unanswered, draft: 'two' })),
    );
    const listening = new Set<unknown>();
    const listen = window.addEventListener.bind(window);
    const unlisten = window.removeEventListener.bind(window);
    const add = vi
      .spyOn(window, 'addEventListener')
      .mockImplementation((type, listener) => {
        if (type.startsWith('pointer')) listening.add(listener);
        listen(type, listener!);
      });
    const remove = vi
      .spyOn(window, 'removeEventListener')
      .mockImplementation((type, listener) => {
        if (type.startsWith('pointer')) listening.delete(listener);
        unlisten(type, listener!);
      });
    await act(async () => {
      node
        .querySelector('textarea')!
        .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    });
    expect(listening.size).toBeGreaterThan(0);
    const close = () => {
      add.mockRestore();
      remove.mockRestore();
      document.body.innerHTML = '';
    };
    return { root, listening, close };
  };

  it('takes its release listeners with it', async () => {
    const { root, listening, close } = await press();

    await act(async () => root.unmount());

    expect(listening.size).toBe(0);
    close();
  });

  it('cancels the timer left by the release', async () => {
    const { root, close } = await press();
    vi.useFakeTimers();
    window.dispatchEvent(new PointerEvent('pointerup'));
    expect(vi.getTimerCount()).toBe(1);

    await act(async () => root.unmount());

    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
    close();
  });
});
