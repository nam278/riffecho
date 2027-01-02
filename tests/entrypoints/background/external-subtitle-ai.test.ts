/**
 * Background external-subtitle AI translation (#284): provider config is
 * resolved once, `ai-answer:*` entries are reused and written, prompts send
 * only cue texts/context, in-flight requests dedupe per key, and failures
 * surface a short error without caching.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AiError, type AiModel, type AiProvider } from '@/lib/ai';
import {
  buildExternalSubtitleAiBatchMessages,
  buildExternalSubtitleAiMessages,
  externalSubtitleAiCacheKey,
  type ExternalSubtitleAiBatchRequest,
  type ExternalSubtitleAiRequest,
  type ExternalSubtitleAiTarget,
} from '@/lib/external-subtitle-ai';
import {
  createExternalSubtitleAiHandlers,
  type ExternalSubtitleAiHandlerDeps,
} from '@/entrypoints/background/external-subtitle-ai';

const provider: AiProvider = {
  id: 'opencode-go',
  label: 'OpenCode Go',
  modelsUrl: 'https://opencode.ai/models',
  chatBaseUrl: 'https://opencode.ai/v1',
  requiresKey: true,
};

const model: AiModel = {
  id: 'model',
  name: 'Model',
  providerId: provider.id,
  efforts: ['low'],
  baseUrl: provider.chatBaseUrl,
  inputPrice: null,
  outputPrice: null,
};

const config = {
  provider,
  model,
  effort: 'low',
  apiKey: 'secret',
};

const singleRequest: ExternalSubtitleAiRequest = {
  type: 'EXTERNAL_SUBTITLE_AI_TRANSLATE',
  text: 'Bonjour.',
  context: 'Salut.',
  contextAfter: 'Merci.',
};

const batchTargets: ExternalSubtitleAiTarget[] = [
  { text: 'Comment ça va ?', context: 'Bonjour.', contextAfter: 'Très bien.' },
  { text: 'Très bien.', context: 'Comment ça va ?', contextAfter: '' },
];

const batchRequest: ExternalSubtitleAiBatchRequest = {
  type: 'EXTERNAL_SUBTITLE_AI_TRANSLATE_BATCH',
  targets: batchTargets,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

async function flushTasks(): Promise<void> {
  for (let index = 0; index < 8; index += 1) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
}

function keyFor(text: string, context = '', contextAfter = '') {
  return externalSubtitleAiCacheKey({
    provider: provider.id,
    model: model.id,
    effort: config.effort,
    baseUrl: provider.chatBaseUrl,
    text,
    context,
    contextAfter,
  });
}

let deps: {
  resolveConfig: ReturnType<typeof vi.fn>;
  complete: ReturnType<typeof vi.fn>;
  readAnswer: ReturnType<typeof vi.fn>;
  writeAnswer: ReturnType<typeof vi.fn>;
};
let handlers: ReturnType<typeof createExternalSubtitleAiHandlers>;

beforeEach(() => {
  deps = {
    resolveConfig: vi.fn(async () => config),
    complete: vi.fn(async () => ({ text: 'Xin chào.' })),
    readAnswer: vi.fn(async () => null),
    writeAnswer: vi.fn(async () => {}),
  };
  handlers = createExternalSubtitleAiHandlers({
    ...(deps as unknown as ExternalSubtitleAiHandlerDeps),
    sessionId: 'session',
  });
});

describe('external subtitle AI background translation', () => {
  it('returns not-configured without reading cache or calling the provider', async () => {
    deps.resolveConfig.mockResolvedValue(null);

    await expect(handlers.translate(singleRequest)).resolves.toEqual({
      ok: false,
      error: 'not-configured',
    });
    await expect(handlers.translateBatch(batchRequest)).resolves.toEqual({
      ok: false,
      error: 'not-configured',
    });
    expect(deps.readAnswer).not.toHaveBeenCalled();
    expect(deps.complete).not.toHaveBeenCalled();
    expect(deps.writeAnswer).not.toHaveBeenCalled();
  });

  it('returns a cached answer without calling the provider', async () => {
    deps.readAnswer.mockResolvedValue('  Xin chào.  ');

    await expect(handlers.translate(singleRequest)).resolves.toEqual({
      ok: true,
      translation: 'Xin chào.',
    });
    expect(deps.readAnswer).toHaveBeenCalledWith(keyFor('Bonjour.', 'Salut.', 'Merci.'));
    expect(deps.complete).not.toHaveBeenCalled();
    expect(deps.writeAnswer).not.toHaveBeenCalled();
  });

  it('translates with the shared config and writes the ai-answer cache', async () => {
    deps.complete.mockResolvedValue({ text: '```\nXin chào.\n```' });

    await expect(handlers.translate(singleRequest)).resolves.toEqual({
      ok: true,
      translation: 'Xin chào.',
    });

    const messages = buildExternalSubtitleAiMessages(
      'Bonjour.',
      'Salut.',
      'Merci.',
    );
    expect(deps.complete).toHaveBeenCalledTimes(1);
    expect(deps.complete).toHaveBeenCalledWith(provider, {
      apiKey: 'secret',
      model,
      effort: 'low',
      messages,
      sessionId: 'session',
    });
    expect(deps.writeAnswer).toHaveBeenCalledWith(
      keyFor('Bonjour.', 'Salut.', 'Merci.'),
      'Xin chào.',
    );
  });

  it('keeps empty results and provider failures out of the cache', async () => {
    deps.complete.mockResolvedValueOnce({ text: '   ' });
    await expect(handlers.translate(singleRequest)).resolves.toEqual({
      ok: false,
      error: 'empty',
    });
    expect(deps.writeAnswer).not.toHaveBeenCalled();

    deps.complete.mockRejectedValueOnce(new AiError('network'));
    await expect(handlers.translate(singleRequest)).resolves.toEqual({
      ok: false,
      error: 'network',
    });
    expect(deps.writeAnswer).not.toHaveBeenCalled();

    // A failed attempt is not sticky: the next call retries the provider.
    deps.complete.mockResolvedValueOnce({ text: 'Xin chào.' });
    await expect(handlers.translate(singleRequest)).resolves.toEqual({
      ok: true,
      translation: 'Xin chào.',
    });
    expect(deps.complete).toHaveBeenCalledTimes(3);
  });

  it('dedupes concurrent single requests for the same key', async () => {
    const pending = deferred<{ text: string }>();
    deps.complete.mockReturnValue(pending.promise);

    const first = handlers.translate(singleRequest);
    const second = handlers.translate(singleRequest);
    await flushTasks();
    expect(deps.complete).toHaveBeenCalledTimes(1);

    pending.resolve({ text: 'Xin chào.' });
    await expect(first).resolves.toEqual({ ok: true, translation: 'Xin chào.' });
    await expect(second).resolves.toEqual({ ok: true, translation: 'Xin chào.' });
    expect(deps.writeAnswer).toHaveBeenCalledTimes(1);
  });

  it('keeps different contexts on separate requests', async () => {
    await Promise.all([
      handlers.translate(singleRequest),
      handlers.translate({ ...singleRequest, context: 'Autre.' }),
    ]);
    expect(deps.complete).toHaveBeenCalledTimes(2);
  });

  it('translates only missing batch targets in one request and caches each', async () => {
    const cached = 'Đã có.';
    deps.readAnswer.mockImplementation(async (key: string) =>
      key === keyFor('Comment ça va ?', 'Bonjour.', 'Très bien.') ? cached : null,
    );
    deps.complete.mockResolvedValue({ text: '["Có."]' });

    await expect(handlers.translateBatch(batchRequest)).resolves.toEqual({
      ok: true,
      translations: ['Đã có.', 'Có.'],
    });

    expect(deps.complete).toHaveBeenCalledTimes(1);
    expect(deps.complete).toHaveBeenCalledWith(provider, {
      apiKey: 'secret',
      model,
      effort: 'low',
      messages: buildExternalSubtitleAiBatchMessages([batchTargets[1]!]),
      sessionId: 'session',
    });
    expect(deps.writeAnswer).toHaveBeenCalledWith(
      keyFor('Très bien.', 'Comment ça va ?', ''),
      'Có.',
    );
  });

  it('rejects an invalid batch without writing any cache entry', async () => {
    deps.complete.mockResolvedValueOnce({ text: 'not json' });

    await expect(handlers.translateBatch(batchRequest)).resolves.toEqual({
      ok: false,
      error: 'failed',
    });
    expect(deps.writeAnswer).not.toHaveBeenCalled();

    deps.complete.mockResolvedValueOnce({ text: '["A","B"]' });
    await expect(handlers.translateBatch(batchRequest)).resolves.toEqual({
      ok: true,
      translations: ['A', 'B'],
    });
    expect(deps.complete).toHaveBeenCalledTimes(2);
  });

  it('maps a provider failure to its kind and retries after', async () => {
    deps.complete.mockRejectedValueOnce(new AiError('rate-limited'));

    await expect(handlers.translateBatch(batchRequest)).resolves.toEqual({
      ok: false,
      error: 'rate-limited',
    });
    expect(deps.writeAnswer).not.toHaveBeenCalled();

    deps.complete.mockResolvedValueOnce({ text: '["A","B"]' });
    await expect(handlers.translateBatch(batchRequest)).resolves.toEqual({
      ok: true,
      translations: ['A', 'B'],
    });
  });

  it('dedupes concurrent and overlapping batches per target key', async () => {
    const pending = deferred<{ text: string }>();
    deps.complete.mockReturnValue(pending.promise);

    const first = handlers.translateBatch(batchRequest);
    const second = handlers.translateBatch(batchRequest);
    await flushTasks();
    expect(deps.complete).toHaveBeenCalledTimes(1);
    expect(deps.complete).toHaveBeenCalledWith(
      provider,
      expect.objectContaining({
        messages: buildExternalSubtitleAiBatchMessages(batchTargets),
      }),
    );

    pending.resolve({ text: '["A","B"]' });
    await expect(first).resolves.toEqual({ ok: true, translations: ['A', 'B'] });
    await expect(second).resolves.toEqual({ ok: true, translations: ['A', 'B'] });
    expect(deps.writeAnswer).toHaveBeenCalledTimes(2);
  });

  it('lets a batch join a single already in flight and sends only the rest', async () => {
    const single = deferred<{ text: string }>();
    const batch = deferred<{ text: string }>();
    deps.complete
      .mockReturnValueOnce(single.promise)
      .mockReturnValueOnce(batch.promise);

    const first = handlers.translate({
      type: 'EXTERNAL_SUBTITLE_AI_TRANSLATE',
      text: 'Comment ça va ?',
      context: 'Bonjour.',
      contextAfter: 'Très bien.',
    });
    await flushTasks();
    const batched = handlers.translateBatch(batchRequest);
    await flushTasks();
    expect(deps.complete).toHaveBeenCalledTimes(2);
    expect(deps.complete).toHaveBeenLastCalledWith(
      provider,
      expect.objectContaining({
        messages: buildExternalSubtitleAiBatchMessages([batchTargets[1]!]),
      }),
    );

    single.resolve({ text: 'A' });
    batch.resolve({ text: '["B"]' });
    await expect(first).resolves.toEqual({ ok: true, translation: 'A' });
    await expect(batched).resolves.toEqual({ ok: true, translations: ['A', 'B'] });
  });

  it('lets a single join a batch already in flight', async () => {
    const pending = deferred<{ text: string }>();
    deps.complete.mockReturnValue(pending.promise);

    const batched = handlers.translateBatch(batchRequest);
    await flushTasks();
    const single = handlers.translate({
      type: 'EXTERNAL_SUBTITLE_AI_TRANSLATE',
      text: 'Très bien.',
      context: 'Comment ça va ?',
      contextAfter: '',
    });
    await flushTasks();
    expect(deps.complete).toHaveBeenCalledTimes(1);

    pending.resolve({ text: '["A","B"]' });
    await expect(batched).resolves.toEqual({ ok: true, translations: ['A', 'B'] });
    await expect(single).resolves.toEqual({ ok: true, translation: 'B' });
  });

  it('never reuses cache entries across dedicated provider/model/effort configs', async () => {
    const otherProvider: AiProvider = {
      ...provider,
      id: 'gemini',
      label: 'Google Gemini',
      chatBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    };
    const otherModel: AiModel = {
      ...model,
      id: 'gemini-3.5-flash-lite',
      name: 'Gemini 3.5 Flash-Lite',
      providerId: otherProvider.id,
      efforts: ['low', 'medium', 'high'],
      baseUrl: otherProvider.chatBaseUrl,
    };
    const otherConfig = {
      provider: otherProvider,
      model: otherModel,
      effort: 'high',
      apiKey: 'other-key',
    };
    const cached = new Map<string, string>();
    deps.readAnswer.mockImplementation(async (key: string) => cached.get(key) ?? null);
    deps.writeAnswer.mockImplementation(async (key: string, text: string) => {
      cached.set(key, text);
    });
    deps.resolveConfig
      .mockResolvedValueOnce(config)
      .mockResolvedValueOnce(otherConfig)
      .mockResolvedValueOnce(config);
    deps.complete
      .mockResolvedValueOnce({ text: 'Bản A' })
      .mockResolvedValueOnce({ text: 'Bản B' });

    await expect(handlers.translate(singleRequest)).resolves.toEqual({
      ok: true,
      translation: 'Bản A',
    });
    await expect(handlers.translate(singleRequest)).resolves.toEqual({
      ok: true,
      translation: 'Bản B',
    });
    expect(deps.complete).toHaveBeenCalledTimes(2);
    expect(deps.complete).toHaveBeenNthCalledWith(
      2,
      otherProvider,
      expect.objectContaining({
        apiKey: 'other-key',
        model: otherModel,
        effort: 'high',
      }),
    );
    const keys = deps.readAnswer.mock.calls.map((call) => call[0] as string);
    expect(keys[0]).not.toBe(keys[1]);
    expect(deps.writeAnswer.mock.calls.map((call) => call[0])).toEqual(keys);

    // Switching back to the first config hits its own cache, not the second.
    await expect(handlers.translate(singleRequest)).resolves.toEqual({
      ok: true,
      translation: 'Bản A',
    });
    expect(deps.complete).toHaveBeenCalledTimes(2);
  });
});
