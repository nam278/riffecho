import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { DictationSummary } from '@/features/dictation/components/DictationSummary';
import type { DictationSummary as DictationSummaryCounts } from '@/lib/dictation';

const counts: DictationSummaryCounts = {
  total: 3,
  attempted: 2,
  correct: 0,
  words: 0,
  near: 0,
  revealed: 2,
  skipped: 1,
};

const summary = (overrides: Partial<DictationSummaryCounts> = {}) =>
  renderToStaticMarkup(
    createElement(DictationSummary, {
      summary: { ...counts, ...overrides },
      disabled: false,
      onRestart: () => {},
    }),
  ).replaceAll('<!-- -->', '');

describe('DictationSummary', () => {
  it('leaves the word count out when nothing was graded', () => {
    const markup = summary();
    expect(markup).not.toContain('0/0');
    expect(markup).not.toContain('gần đúng');
    expect(markup).toContain('Đã chép 2/3 · đã xem 2 · bỏ qua 1');
  });

  it('counts the graded words', () => {
    expect(summary({ correct: 4, words: 6, near: 1 })).toContain(
      'Đã chép 2/3 · Đúng 4/6 từ · gần đúng 1 · đã xem 2 · bỏ qua 1',
    );
  });
});
