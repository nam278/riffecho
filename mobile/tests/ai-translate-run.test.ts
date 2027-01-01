import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AiError, GEMINI_PROVIDER, staticAiModel } from '@riff/lib/ai';
import type { Segment } from '@riff/lib/messages';

import {
  resetAiTranslationSessionCache,
  writeAiTranslationCache,
  aiTranslationCacheKey,
} from '@/state/ai-translation';
import { runAiSentenceWindow, type AiTranslateConfig } from '@/state/ai-translate-run';

const model = staticAiModel(GEMINI_PROVIDER, GEMINI_PROVIDER.staticModels![0]!);

const config: AiTranslateConfig = {
  provider: GEMINI_PROVIDER,
  model,
  effort: 'low',
  apiKey: 'test-key',
  sessionId: 'session-1',
};

const segments: Segment[] = [
  { id: 'seg_0', startMs: 0, endMs: 1_000, text: 'Zero sentence.' },
  { id: 'seg_1000', startMs: 1_000, endMs: 2_000, text: 'One sentence.' },
  { id: 'seg_2000', startMs: 2_000, endMs: 3_000, text: 'Two sentence.' },
  { id: 'seg_3000', startMs: 3_000, endMs: 4_000, text: 'Three sentence.' },
  { id: 'seg_4000', startMs: 4_000, endMs: 5_000, text: 'Four sentence.' },
  { id: 'seg_5000', startMs: 5_000, endMs: 6_000, text: 'Five sentence.' },
];

function deps(overrides: {
  single?: (text: string) => Promise<string>;
  batch?: (count: number) => Promise<string[] | null>;
} = {}) {
  const persist = vi.fn(async () => undefined);
  const single = vi.fn(
    overrides.single ?? (async (text: string) => `VI<${text}>`),
  );
  const batch = vi.fn(
    overrides.batch ??
      (async (count: number) =>
        Array.from({ length: count }, (_, i) => `B${i}`)),
  );
  const singlePrompts: string[] = [];
  const batchPrompts: string[] = [];
  return {
    persist,
    single,
    batch,
    singlePrompts,
    batchPrompts,
    hooks: {
      ensureLoaded: async () => undefined,
      persist,
      completeSingle: (async (_provider: unknown, input: { messages: { content: string }[] }) => {
        const text = input.messages[1]?.content ?? '';
        singlePrompts.push(text);
        const marker = 'Câu cần dịch:\n';
        const at = text.indexOf(marker);
        const target =
          at >= 0
            ? (text.slice(at + marker.length).split('\n')[0]?.trim() ?? '')
            : (text.split('\n').at(-1) ?? '');
        return {
          text: await single(target),
          model: model.id,
          usage: null,
        };
      }) as never,
      completeBatch: (async (
        _provider: unknown,
        input: { messages: { content: string }[] },
      ) => {
        const content = input.messages[1]?.content ?? '';
        batchPrompts.push(content);
        const count = (content.match(/Câu cần dịch:/g) ?? []).length;
        const result = await batch(count);
        return {
          text: result === null ? 'không phải json' : JSON.stringify(result),
          model: model.id,
          usage: null,
        };
      }) as never,
    },
  };
}

beforeEach(() => {
  resetAiTranslationSessionCache();
});

describe('runAiSentenceWindow', () => {
  it('translates active singly + next three as one batch, persists each', async () => {
    const { hooks, persist, single, batch } = deps();

    const run = await runAiSentenceWindow({
      segments,
      activeId: 'seg_1000',
      config,
      deps: hooks,
    });

    expect(single).toHaveBeenCalledTimes(1);
    expect(batch).toHaveBeenCalledWith(3);
    expect(run.activeFailure).toBeNull();
    expect(run.rows.get('seg_1000')).toBe('VI<One sentence.>');
    expect(run.rows.get('seg_2000')).toBe('B0');
    expect(run.rows.get('seg_3000')).toBe('B1');
    expect(run.rows.get('seg_4000')).toBe('B2');
    expect(run.rows.has('seg_5000')).toBe(false);
    expect(persist).toHaveBeenCalledTimes(4);
  });

  it('serves a fully cached window without any request', async () => {
    const keyFor = (text: string, context: string, contextAfter: string) =>
      aiTranslationCacheKey({
        providerId: config.provider.id,
        modelId: config.model.id,
        effort: config.effort,
        providerBaseUrl: config.provider.chatBaseUrl,
        text,
        context,
        contextAfter,
      });
    writeAiTranslationCache(
      keyFor('One sentence.', 'Zero sentence.', 'Two sentence.'),
      'cached-1',
    );
    writeAiTranslationCache(
      keyFor('Two sentence.', 'One sentence.', 'Three sentence.'),
      'cached-2',
    );
    const { hooks, single, batch } = deps();

    const run = await runAiSentenceWindow({
      segments,
      activeId: 'seg_1000',
      config,
      deps: hooks,
    });

    expect(run.rows.get('seg_1000')).toBe('cached-1');
    expect(run.rows.get('seg_2000')).toBe('cached-2');
    // Upcoming 3/4 still go out as one batch of the remaining two.
    expect(single).not.toHaveBeenCalled();
    expect(batch).toHaveBeenCalledWith(2);
  });

  it('malformed batch falls back to singles for the window', async () => {
    const { hooks, single } = deps({ batch: async () => null });

    const run = await runAiSentenceWindow({
      segments,
      activeId: 'seg_1000',
      config,
      deps: hooks,
    });

    expect(run.activeFailure).toBeNull();
    expect(run.rows.get('seg_2000')).toContain('Two sentence.');
    expect(single.mock.calls.length).toBeGreaterThan(1);
  });

  it('active failure surfaces its AiError kind and sends no batch', async () => {
    const { hooks, batch } = deps({
      single: async () => {
        throw new AiError('unauthorized');
      },
    });

    const run = await runAiSentenceWindow({
      segments,
      activeId: 'seg_1000',
      config,
      deps: hooks,
    });

    expect(run.activeFailure).toBe('unauthorized');
    expect(run.rows.has('seg_1000')).toBe(false);
    // Prefetch still attempted: rows ahead may succeed independently.
    expect(batch).toHaveBeenCalled();
  });

  it('empty active completion is an empty failure', async () => {
    const { hooks } = deps({ single: async () => '   ' });

    const run = await runAiSentenceWindow({
      segments,
      activeId: 'seg_1000',
      config,
      deps: hooks,
    });

    expect(run.activeFailure).toBe('empty');
  });

  it('unknown active id is a no-op run', async () => {
    const { hooks, single, batch } = deps();
    const run = await runAiSentenceWindow({
      segments,
      activeId: 'seg_missing',
      config,
      deps: hooks,
    });
    expect(run.rows.size).toBe(0);
    expect(run.activeFailure).toBeNull();
    expect(single).not.toHaveBeenCalled();
    expect(batch).not.toHaveBeenCalled();
  });

  it('sends only the active sentence when context and prefetch are off (Nghe chép)', async () => {
    const { hooks, single, batch, singlePrompts, batchPrompts } = deps();

    const run = await runAiSentenceWindow({
      segments,
      activeId: 'seg_1000',
      config,
      deps: hooks,
      includeContext: false,
      prefetchUpcoming: false,
    });

    expect(single).toHaveBeenCalledTimes(1);
    expect(batch).not.toHaveBeenCalled();
    expect(singlePrompts).toHaveLength(1);
    expect(singlePrompts[0]).toContain('One sentence.');
    expect(singlePrompts[0]).not.toContain('Zero sentence.');
    expect(singlePrompts[0]).not.toContain('Two sentence.');
    expect(batchPrompts).toEqual([]);
    expect(run.activeFailure).toBeNull();
    expect([...run.rows]).toEqual([['seg_1000', 'VI<One sentence.>']]);
  });
});
