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
  normalizeExplainLevel,
  normalizeSentenceSelection,
  resolveSentenceExplainRoute,
  sentenceExplanationCacheKey,
  sentenceExplanationSystemPrompt,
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
    ['Thank you.', true],
    ['Two words.', true],
    ['Climate talks', true],
    ['climate talks resume today', true],
  ])('classifies %j as sentence-like=%s', (text, expected) => {
    expect(isSentenceLikeSelection(text)).toBe(expected);
  });

  it.each(['climate', ''])('classifies %j as not sentence-like', (text) => {
    expect(isSentenceLikeSelection(text)).toBe(false);
  });

  it('treats whitespace-only text as empty', () => {
    expect(isSentenceLikeSelection('   ')).toBe(false);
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

  it('honors a larger caller cap for a captured reader paragraph', () => {
    const long = `${'word '.repeat(300)}end.`;
    expect(normalizeSentenceSelection(long, 1000).length).toBe(1000);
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

  it('passes the paragraph cap through to the user message', () => {
    const long = `${'word '.repeat(300)}end.`;
    const messages = buildSentenceExplanationMessages(long, 1000);
    expect(messages[1]?.content.length).toBe(1000);
  });
});

describe('resolveSentenceExplainRoute', () => {
  it('offers the explanation for any multi-word selection with AI configured', () => {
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
    ).toBe('explain');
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


describe('explanation level and re-explain (P2-1)', () => {
  it('normalizes only A1–C2 and rejects anything else', () => {
    expect(normalizeExplainLevel(' b1 ')).toBe('B1');
    expect(normalizeExplainLevel('C2')).toBe('C2');
    expect(normalizeExplainLevel('D1')).toBe('');
    expect(normalizeExplainLevel('')).toBe('');
    expect(normalizeExplainLevel(undefined)).toBe('');
  });

  it('adds the level note and a re-explain nudge to the system prompt', () => {
    const prompt = sentenceExplanationSystemPrompt('A2', true);
    expect(prompt).toContain(SENTENCE_EXPLANATION_SYSTEM_PROMPT);
    expect(prompt).toContain('A2');
    expect(prompt).toContain('cách khác');
    expect(sentenceExplanationSystemPrompt('', false)).toBe(
      SENTENCE_EXPLANATION_SYSTEM_PROMPT,
    );
  });

  it('includes the prompt version and level in the cache key', () => {
    const base = {
      provider: 'p',
      model: 'm',
      effort: '',
      baseUrl: '',
      text: 'Hello world.',
    };
    const none = sentenceExplanationCacheKey(base);
    const b1 = sentenceExplanationCacheKey({ ...base, level: 'B1' });
    const a2 = sentenceExplanationCacheKey({ ...base, level: 'A2' });
    expect(none).not.toBe(b1);
    expect(b1).not.toBe(a2);
    expect(b1).toContain('v2|B1|Hello world.');
  });
});
