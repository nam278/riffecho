/**
 * Shared sentence-explanation pure helpers (#236): the sentence-like
 * detector that routes a settled subtitle selection to the explain
 * offer instead of plain lookup, the whitespace/cap normalization,
 * and the one-shot message shape (fixed short Vietnamese prompt +
 * exactly the sentence, nothing else).
 */
import { describe, expect, it } from 'vitest';

import {
  SENTENCE_EXPLANATION_SYSTEM_PROMPT,
  buildSentenceExplanationMessages,
  isSentenceExplainRequest,
  isSentenceExplainResponse,
  isSentenceLikeSelection,
  normalizeSentenceSelection,
  resolveSentenceExplainRoute,
} from '@/lib/sentence-explain';
import { MAX_LOOKUP_LENGTH } from '@/lib/lookup';

describe('isSentenceLikeSelection', () => {
  it.each([
    ['Climate talks resume today.', true],
    ['Climate talks resume today in the capital.', true],
    ['Is the heavy rain falling outside tonight?', true],
    ['What a remarkable achievement for the whole team!', true],
    ['She said "we will win this match today."', true],
    ['The minister announced a new plan on Monday morning.', true],
  ])('classifies %j as sentence-like=%s', (text, expected) => {
    expect(isSentenceLikeSelection(text)).toBe(expected);
  });

  it.each([
    'climate', // single word tap
    'Thank you.', // punctuated but under the four-word floor
    'climate talks resume today', // long but unpunctuated headline
    'two words.',
    '',
    '   ',
  ])('classifies %j as not sentence-like', (text) => {
    expect(isSentenceLikeSelection(text)).toBe(false);
  });
});

describe('normalizeSentenceSelection', () => {
  it('collapses whitespace runs and trims', () => {
    expect(
      normalizeSentenceSelection('  Climate   talks\nresume\ttoday.  '),
    ).toBe('Climate talks resume today.');
  });

  it('caps at the shared lookup selection limit', () => {
    const long = `${'word '.repeat(200)}end.`;
    const normalized = normalizeSentenceSelection(long);
    expect(normalized.length).toBeLessThanOrEqual(MAX_LOOKUP_LENGTH);
    expect(normalized.startsWith('word word word ')).toBe(true);
  });
});

describe('SENTENCE_EXPLANATION_SYSTEM_PROMPT', () => {
  it('asks for a short Vietnamese explanation naming meaning and grammar points', () => {
    expect(SENTENCE_EXPLANATION_SYSTEM_PROMPT).toContain('tiếng Việt');
    expect(SENTENCE_EXPLANATION_SYSTEM_PROMPT).toContain('ngắn gọn');
    expect(SENTENCE_EXPLANATION_SYSTEM_PROMPT).toContain('ngữ pháp');
    expect(SENTENCE_EXPLANATION_SYSTEM_PROMPT).toContain('không dùng markdown');
  });
});

describe('buildSentenceExplanationMessages', () => {
  it('is exactly system prompt + normalized sentence, no context or history', () => {
    expect(
      buildSentenceExplanationMessages('  Climate   talks resume today. '),
    ).toEqual([
      { role: 'system', content: SENTENCE_EXPLANATION_SYSTEM_PROMPT },
      { role: 'user', content: 'Climate talks resume today.' },
    ]);
  });
});

describe('resolveSentenceExplainRoute', () => {
  it('offers the explanation only for a sentence-like selection with AI configured', () => {
    expect(
      resolveSentenceExplainRoute({
        text: 'Climate talks resume today.',
        aiConfigured: true,
      }),
    ).toBe('explain');
    expect(
      resolveSentenceExplainRoute({
        text: 'Climate talks resume today.',
        aiConfigured: false,
      }),
    ).toBe('lookup');
    expect(
      resolveSentenceExplainRoute({ text: 'climate', aiConfigured: true }),
    ).toBe('lookup');
    expect(
      resolveSentenceExplainRoute({
        text: 'climate talks resume today',
        aiConfigured: true,
      }),
    ).toBe('lookup');
  });
});

describe('runtime message guards', () => {
  it('accepts only a sentence payload on the request', () => {
    expect(
      isSentenceExplainRequest({
        type: 'SENTENCE_EXPLAIN',
        text: 'Climate talks resume today.',
      }),
    ).toBe(true);
    expect(isSentenceExplainRequest({ type: 'SENTENCE_EXPLAIN' })).toBe(false);
    expect(
      isSentenceExplainRequest({ type: 'LOOKUP_AI_GLOSS', text: 'x' }),
    ).toBe(false);
    expect(isSentenceExplainRequest(null)).toBe(false);
  });

  it('guards both response shapes', () => {
    expect(isSentenceExplainResponse({ ok: true, text: 'Nghĩa…' })).toBe(true);
    expect(isSentenceExplainResponse({ ok: true })).toBe(false);
    expect(
      isSentenceExplainResponse({ ok: false, reason: 'Chưa cấu hình AI.' }),
    ).toBe(true);
    expect(isSentenceExplainResponse({ ok: false })).toBe(false);
    expect(isSentenceExplainResponse('done')).toBe(false);
  });
});
