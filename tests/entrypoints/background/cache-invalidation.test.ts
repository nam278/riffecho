import { describe, expect, it } from 'vitest';

import { aiCacheInvalidation } from '@/entrypoints/background/cache-invalidation';
import { aiAnswerKey, aiTranslationKey } from '@/lib/storage';

describe('background AI cache invalidation', () => {
  it('drops the translation LRU when a translation document is removed', () => {
    expect(
      aiCacheInvalidation({
        [aiTranslationKey('aaaaaaaaaaa')]: { newValue: undefined },
      }),
    ).toEqual({ translations: true, answers: false });
  });

  it('drops the explanation LRU when an answer entry is removed', () => {
    expect(
      aiCacheInvalidation({
        [aiAnswerKey('explain\u0000some text')]: { newValue: undefined },
      }),
    ).toEqual({ translations: false, answers: true });
  });

  it('ignores writes and unrelated keys', () => {
    expect(
      aiCacheInvalidation({
        [aiAnswerKey('explain\u0000some text')]: { newValue: 'kept' },
        [aiTranslationKey('aaaaaaaaaaa')]: {
          oldValue: undefined,
          newValue: { version: 1, updatedAt: 1, entries: {} },
        },
        [aiAnswerKey('explain\u0000another text')]: { newValue: 'new' },
        'ai:key:gemini': { newValue: undefined },
        index: { newValue: undefined },
      }),
    ).toEqual({ translations: false, answers: false });
  });
});
