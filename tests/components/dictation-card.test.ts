// @vitest-environment happy-dom
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { DictationCard } from '@/features/dictation/components/DictationCard';
import { checkDictation } from '@/lib/dictation';

const noop = () => {};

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
});
