/**
 * External subtitle AI translation seam (#284): the any-language→Vietnamese
 * prompt, strict batch parsing, versioned `ai-answer` cache identity, next-cue
 * prefetch targets and message guards. Pure, Chrome-free.
 */
import { describe, expect, it } from 'vitest';

import { aiTranslationCacheKey } from '@/features/translation/ai-translation';
import { aiAnswerCacheKey } from '@/lib/ai-answer';
import {
  EXTERNAL_SUBTITLE_AI_BATCH_MAX,
  EXTERNAL_SUBTITLE_AI_CUE_MAX_CHARS,
  EXTERNAL_SUBTITLE_AI_ERROR_COPY,
  EXTERNAL_SUBTITLE_AI_PENDING_COPY,
  EXTERNAL_SUBTITLE_AI_PROMPT_VERSION,
  EXTERNAL_SUBTITLE_AI_SYSTEM_PROMPT,
  buildExternalSubtitleAiBatchMessages,
  buildExternalSubtitleAiMessages,
  capExternalSubtitleAiText,
  externalSubtitleAiCacheKey,
  externalSubtitleAiErrorCopy,
  externalSubtitleAiPrefetchTargets,
  externalSubtitleAiTargetForCue,
  externalSubtitleAiWindowKeys,
  externalSubtitleSecondaryAction,
  isExternalSubtitleAiBatchRequest,
  isExternalSubtitleAiBatchResponse,
  isExternalSubtitleAiRequest,
  isExternalSubtitleAiResponse,
  normalizeExternalSubtitleAiTranslation,
  parseExternalSubtitleAiBatch,
  pruneExternalSubtitleAiEntries,
} from '@/lib/external-subtitle-ai';
import type { ExternalSubtitleCue } from '@/lib/external-subtitle';

const cues: ExternalSubtitleCue[] = [
  { startMs: 0, endMs: 1_000, text: 'Bonjour.' },
  { startMs: 1_000, endMs: 2_000, text: 'Comment ça va ?' },
  { startMs: 2_000, endMs: 3_000, text: 'Très bien.' },
  { startMs: 3_000, endMs: 4_000, text: 'Au revoir.' },
  { startMs: 4_000, endMs: 5_000, text: 'À demain.' },
  { startMs: 5_000, endMs: 6_000, text: 'Bonne nuit.' },
];

const config = {
  provider: 'gemini',
  model: 'model',
  effort: 'low',
  baseUrl: 'https://example.test/v1',
};

describe('external subtitle AI prompt', () => {
  it('translates from any source language to Vietnamese and keeps context untranslated', () => {
    const messages = buildExternalSubtitleAiMessages(
      '  Comment ça va ?  ',
      'Bonjour.',
      'Très bien.',
    );

    expect(messages).toHaveLength(2);
    expect(messages[0]).toEqual({
      role: 'system',
      content: EXTERNAL_SUBTITLE_AI_SYSTEM_PROMPT,
    });
    expect(messages[0]?.content).toContain('tiếng Việt');
    expect(messages[0]?.content).toContain('Tự nhận diện ngôn ngữ nguồn');
    expect(messages[0]?.content).toContain('xuống dòng');
    expect(messages[1]).toEqual({
      role: 'user',
      content: [
        'Câu trước (chỉ ngữ cảnh, không dịch):',
        'Bonjour.',
        '',
        'Câu cần dịch:',
        'Comment ça va ?',
        '',
        'Câu sau (chỉ ngữ cảnh, không dịch):',
        'Très bien.',
      ].join('\n'),
    });
  });

  it('sends only the trimmed cue when there is no context', () => {
    const messages = buildExternalSubtitleAiMessages('  Hello.  ');
    expect(messages[1]).toEqual({ role: 'user', content: 'Hello.' });
  });

  it('builds a bounded JSON batch prompt for the next cues', () => {
    const targets = [
      { text: 'Comment ça va ?', context: 'Bonjour.', contextAfter: 'Très bien.' },
      { text: 'Très bien.', context: 'Comment ça va ?', contextAfter: 'Au revoir.' },
    ];
    const messages = buildExternalSubtitleAiBatchMessages(targets);

    expect(messages).toHaveLength(2);
    expect(messages[0]?.content).toContain('JSON array gồm 2 chuỗi');
    expect(messages[1]?.content).toContain('1.');
    expect(messages[1]?.content).toContain('Câu cần dịch: Comment ça va ?');
    expect(messages[1]?.content).toContain('Ngữ cảnh: Bonjour.');
    expect(messages[1]?.content).toContain('Ngữ cảnh sau: Très bien.');
  });

  it('parses a strict JSON array and rejects malformed batches', () => {
    expect(parseExternalSubtitleAiBatch('["Xin chào.","Tiếp."]', 2)).toEqual([
      'Xin chào.',
      'Tiếp.',
    ]);
    expect(
      parseExternalSubtitleAiBatch('```json\n["A","B"]\n```', 2),
    ).toEqual(['A', 'B']);
    expect(parseExternalSubtitleAiBatch('["A"]', 2)).toBeNull();
    expect(parseExternalSubtitleAiBatch('Xin chào', 1)).toBeNull();
    expect(parseExternalSubtitleAiBatch('["A",""]', 2)).toBeNull();
    expect(parseExternalSubtitleAiBatch('[1,2]', 2)).toBeNull();
    expect(parseExternalSubtitleAiBatch('["A"]', 0)).toBeNull();
  });

  it('normalizes fences and whitespace without losing line breaks', () => {
    expect(
      normalizeExternalSubtitleAiTranslation('```\nXin chào\nbạn\n```'),
    ).toBe('Xin chào\nbạn');
  });
});

describe('external subtitle AI cache key', () => {
  it('uses the shared ai-answer key with kind and prompt version', () => {
    const key = externalSubtitleAiCacheKey({
      ...config,
      text: 'Bonjour.',
      context: '',
      contextAfter: '',
    });
    const expected = aiAnswerCacheKey({
      kind: 'external-subtitle',
      provider: config.provider,
      model: config.model,
      effort: config.effort,
      baseUrl: config.baseUrl,
      text: `v${EXTERNAL_SUBTITLE_AI_PROMPT_VERSION}\u0000\u0000Bonjour.\u0000`,
    });
    expect(key).toBe(expected);
    expect(key).not.toBe(
      aiTranslationCacheKey({
        providerId: config.provider,
        modelId: config.model,
        effort: config.effort,
        providerBaseUrl: config.baseUrl,
        text: 'Bonjour.',
        context: '',
        contextAfter: '',
      }),
    );
  });

  it('changes with config, context, text and normalized whitespace', () => {
    const base = {
      ...config,
      text: 'Bonjour.',
      context: 'Salut.',
      contextAfter: 'Merci.',
    };
    const key = externalSubtitleAiCacheKey(base);
    expect(externalSubtitleAiCacheKey({ ...base, provider: 'other' })).not.toBe(key);
    expect(externalSubtitleAiCacheKey({ ...base, model: 'other' })).not.toBe(key);
    expect(externalSubtitleAiCacheKey({ ...base, effort: 'high' })).not.toBe(key);
    expect(externalSubtitleAiCacheKey({ ...base, baseUrl: 'https://x/v1' })).not.toBe(key);
    expect(externalSubtitleAiCacheKey({ ...base, context: 'Autre.' })).not.toBe(key);
    expect(externalSubtitleAiCacheKey({ ...base, contextAfter: 'Autre.' })).not.toBe(key);
    expect(externalSubtitleAiCacheKey({ ...base, text: 'Autre.' })).not.toBe(key);
    expect(
      externalSubtitleAiCacheKey({
        ...base,
        text: '  Bonjour.\n ',
        context: ' Salut. ',
        contextAfter: 'Merci. ',
      }),
    ).toBe(key);
  });

  it('uses the same capped request strings for oversized text', () => {
    const giant = 'A'.repeat(EXTERNAL_SUBTITLE_AI_CUE_MAX_CHARS + 500);
    const capped = giant.slice(0, EXTERNAL_SUBTITLE_AI_CUE_MAX_CHARS);
    expect(
      externalSubtitleAiCacheKey({
        ...config,
        text: giant,
        context: giant,
        contextAfter: giant,
      }),
    ).toBe(
      externalSubtitleAiCacheKey({
        ...config,
        text: capped,
        context: capped,
        contextAfter: capped,
      }),
    );
  });
});

describe('external subtitle AI targets', () => {
  it('sends the active cue with its neighbours as context', () => {
    expect(externalSubtitleAiTargetForCue(cues, cues[1]!)).toEqual({
      text: 'Comment ça va ?',
      context: 'Bonjour.',
      contextAfter: 'Très bien.',
    });
    expect(externalSubtitleAiTargetForCue(cues, cues[0]!)).toEqual({
      text: 'Bonjour.',
      context: '',
      contextAfter: 'Comment ça va ?',
    });
    expect(externalSubtitleAiTargetForCue(cues, null)).toBeNull();
    expect(
      externalSubtitleAiTargetForCue(cues, {
        startMs: 99_000,
        endMs: 99_500,
        text: 'Missing.',
      }),
    ).toBeNull();
  });

  it('prefetches at most three following cues in one batch', () => {
    const targets = externalSubtitleAiPrefetchTargets(cues, cues[0]!);
    expect(EXTERNAL_SUBTITLE_AI_BATCH_MAX).toBe(3);
    expect(targets).toHaveLength(3);
    expect(targets.map((target) => target.text)).toEqual([
      'Comment ça va ?',
      'Très bien.',
      'Au revoir.',
    ]);
    expect(targets[0]).toEqual({
      text: 'Comment ça va ?',
      context: 'Bonjour.',
      contextAfter: 'Très bien.',
    });
    expect(targets[2]).toEqual({
      text: 'Au revoir.',
      context: 'Très bien.',
      contextAfter: 'À demain.',
    });

    expect(externalSubtitleAiPrefetchTargets(cues, cues[4]!)).toHaveLength(1);
    expect(externalSubtitleAiPrefetchTargets(cues, cues[5]!)).toEqual([]);
    expect(externalSubtitleAiPrefetchTargets(cues, null)).toEqual([]);
  });

  it('caps giant cue and neighbour text in targets and batches', () => {
    const giant = 'A'.repeat(EXTERNAL_SUBTITLE_AI_CUE_MAX_CHARS + 500);
    const giantCues: ExternalSubtitleCue[] = [
      { startMs: 0, endMs: 1_000, text: ` ${giant} ` },
      { startMs: 1_000, endMs: 2_000, text: giant },
      { startMs: 2_000, endMs: 3_000, text: giant },
    ];
    const capped = giant.slice(0, EXTERNAL_SUBTITLE_AI_CUE_MAX_CHARS);

    const target = externalSubtitleAiTargetForCue(giantCues, giantCues[1]!);
    expect(target).toEqual({
      text: capped,
      context: capped,
      contextAfter: capped,
    });
    expect(capExternalSubtitleAiText(` ${giant} `)).toBe(capped);

    const batch = externalSubtitleAiPrefetchTargets(giantCues, giantCues[0]!);
    expect(batch).toEqual([
      { text: capped, context: capped, contextAfter: capped },
      { text: capped, context: capped, contextAfter: '' },
    ]);
    // The in-memory window key still uses the full cue text.
    expect(externalSubtitleAiWindowKeys(giantCues, giantCues[0]!)).toEqual([
      `0:1000: ${giant} `,
      `1000:2000:${giant}`,
      `2000:3000:${giant}`,
    ]);

    // Both prompt builders cap a giant target even when called directly.
    const singleMessages = buildExternalSubtitleAiMessages(
      giant,
      giant,
      giant,
    );
    expect(singleMessages[1]?.content).not.toContain('A'.repeat(2001));
    expect(singleMessages[1]?.content.match(/A+/g)).toEqual([
      capped,
      capped,
      capped,
    ]);
    const batchMessages = buildExternalSubtitleAiBatchMessages([
      { text: giant, context: giant, contextAfter: giant },
    ]);
    expect(batchMessages[1]?.content).not.toContain('A'.repeat(2001));
    expect(batchMessages[1]?.content.match(/A+/g)).toEqual([
      capped,
      capped,
      capped,
    ]);
  });
});

describe('external subtitle secondary line action', () => {
  it('turns AI off instead of deleting the saved secondary track', () => {
    expect(
      externalSubtitleSecondaryAction({ aiActive: true, hasSecondaryTrack: true }),
    ).toBe('disable-ai');
    expect(
      externalSubtitleSecondaryAction({ aiActive: true, hasSecondaryTrack: false }),
    ).toBe('disable-ai');
    expect(
      externalSubtitleSecondaryAction({ aiActive: false, hasSecondaryTrack: true }),
    ).toBe('remove-track');
    expect(
      externalSubtitleSecondaryAction({ aiActive: false, hasSecondaryTrack: false }),
    ).toBe('none');
  });
});

describe('external subtitle AI state window', () => {
  it('keeps only the active and next upcoming cue keys', () => {
    expect(externalSubtitleAiWindowKeys(cues, cues[1]!)).toEqual([
      '1000:2000:Comment ça va ?',
      '2000:3000:Très bien.',
      '3000:4000:Au revoir.',
      '4000:5000:À demain.',
    ]);
    expect(externalSubtitleAiWindowKeys(cues, cues[5]!)).toEqual([
      '5000:6000:Bonne nuit.',
    ]);
    expect(externalSubtitleAiWindowKeys(cues, null)).toEqual([]);
    expect(
      externalSubtitleAiWindowKeys(cues, {
        startMs: 99_000,
        endMs: 99_500,
        text: 'Missing.',
      }),
    ).toEqual([]);
  });

  it('prunes entries outside the keep window', () => {
    const entries = {
      a: { status: 'ready' as const, text: 'A' },
      b: { status: 'pending' as const, text: null },
      c: { status: 'error' as const, text: null },
    };
    expect(pruneExternalSubtitleAiEntries(entries, ['b', 'c'])).toEqual({
      b: { status: 'pending', text: null },
      c: { status: 'error', text: null },
    });
    expect(pruneExternalSubtitleAiEntries(entries, [])).toEqual({});
  });
});

describe('external subtitle AI message contracts', () => {
  it('guards single requests, batch requests and responses', () => {
    expect(
      isExternalSubtitleAiRequest({
        type: 'EXTERNAL_SUBTITLE_AI_TRANSLATE',
        text: 'Bonjour.',
        context: '',
        contextAfter: 'Merci.',
      }),
    ).toBe(true);
    expect(
      isExternalSubtitleAiRequest({
        type: 'EXTERNAL_SUBTITLE_AI_TRANSLATE',
        text: '   ',
        context: '',
        contextAfter: '',
      }),
    ).toBe(false);
    expect(
      isExternalSubtitleAiRequest({
        type: 'EXTERNAL_SUBTITLE_AI_TRANSLATE',
        text: 'Bonjour.',
        context: '',
      }),
    ).toBe(false);

    const overCap = 'A'.repeat(EXTERNAL_SUBTITLE_AI_CUE_MAX_CHARS + 1);
    const atCap = 'A'.repeat(EXTERNAL_SUBTITLE_AI_CUE_MAX_CHARS);
    expect(
      isExternalSubtitleAiRequest({
        type: 'EXTERNAL_SUBTITLE_AI_TRANSLATE',
        text: overCap,
        context: '',
        contextAfter: '',
      }),
    ).toBe(false);
    expect(
      isExternalSubtitleAiRequest({
        type: 'EXTERNAL_SUBTITLE_AI_TRANSLATE',
        text: 'Bonjour.',
        context: overCap,
        contextAfter: '',
      }),
    ).toBe(false);
    expect(
      isExternalSubtitleAiRequest({
        type: 'EXTERNAL_SUBTITLE_AI_TRANSLATE',
        text: 'Bonjour.',
        context: '',
        contextAfter: overCap,
      }),
    ).toBe(false);
    expect(
      isExternalSubtitleAiRequest({
        type: 'EXTERNAL_SUBTITLE_AI_TRANSLATE',
        text: atCap,
        context: atCap,
        contextAfter: '',
      }),
    ).toBe(true);

    const target = { text: 'Bonjour.', context: '', contextAfter: '' };
    expect(
      isExternalSubtitleAiBatchRequest({
        type: 'EXTERNAL_SUBTITLE_AI_TRANSLATE_BATCH',
        targets: [{ text: overCap, context: '', contextAfter: '' }],
      }),
    ).toBe(false);
    expect(
      isExternalSubtitleAiBatchRequest({
        type: 'EXTERNAL_SUBTITLE_AI_TRANSLATE_BATCH',
        targets: [target],
      }),
    ).toBe(true);
    expect(
      isExternalSubtitleAiBatchRequest({
        type: 'EXTERNAL_SUBTITLE_AI_TRANSLATE_BATCH',
        targets: [target, target, target, target],
      }),
    ).toBe(false);
    expect(
      isExternalSubtitleAiBatchRequest({
        type: 'EXTERNAL_SUBTITLE_AI_TRANSLATE_BATCH',
        targets: [],
      }),
    ).toBe(false);
    expect(
      isExternalSubtitleAiBatchRequest({
        type: 'EXTERNAL_SUBTITLE_AI_TRANSLATE_BATCH',
        targets: [{ text: 'Bonjour.' }],
      }),
    ).toBe(false);

    expect(
      isExternalSubtitleAiResponse({ ok: true, translation: 'Xin chào.' }),
    ).toBe(true);
    expect(
      isExternalSubtitleAiResponse({ ok: true, translation: '  ' }),
    ).toBe(false);
    expect(
      isExternalSubtitleAiResponse({ ok: false, error: 'failed' }),
    ).toBe(true);
    expect(isExternalSubtitleAiResponse({ ok: false })).toBe(false);

    expect(
      isExternalSubtitleAiBatchResponse({
        ok: true,
        translations: ['Xin chào.'],
      }),
    ).toBe(true);
    expect(
      isExternalSubtitleAiBatchResponse({ ok: true, translations: [] }),
    ).toBe(false);
    expect(
      isExternalSubtitleAiBatchResponse({
        ok: true,
        translations: ['A', 'B', 'C', 'D'],
      }),
    ).toBe(false);
    expect(
      isExternalSubtitleAiBatchResponse({ ok: false, error: 'failed' }),
    ).toBe(true);
  });

  it('exposes short Vietnamese placeholder, error and hint copy', () => {
    expect(EXTERNAL_SUBTITLE_AI_PENDING_COPY).toBe('Đang dịch…');
    expect(EXTERNAL_SUBTITLE_AI_ERROR_COPY).toContain('phụ đề gốc');
    expect(externalSubtitleAiErrorCopy('not-configured')).toContain('AI');
    expect(externalSubtitleAiErrorCopy('failed')).toBe(
      EXTERNAL_SUBTITLE_AI_ERROR_COPY,
    );
  });
});
