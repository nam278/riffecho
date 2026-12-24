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

    expect(check.className).toContain('disabled:opacity-100');
    expect(check.className).toContain('text-muted-foreground');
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
