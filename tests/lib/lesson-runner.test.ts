import { describe, expect, it, vi } from 'vitest';

import {
  AiError,
  GEMINI_PROVIDER,
  type AiCompleteInput,
  type AiCompletion,
  type AiLessonConfig,
  type AiProvider,
} from '@/lib/ai';
import type { Lesson } from '@/lib/lesson';
import { createLessonRunner, type LessonSource } from '@/lib/lesson-runner';
import type { VideoRecord } from '@/lib/storage';

const source = (videoId = 'aaaaaaaaaaa'): LessonSource => ({
  videoId,
  title: 'A weekend',
  channel: 'Riff',
  segments: [
    { id: 'seg_0', startMs: 0, endMs: 900, text: 'Honestly it is worth it.' },
    { id: 'seg_1000', startMs: 1000, endMs: 1900, text: 'Let me get back to you.' },
  ],
});

const answer = (...phrases: string[]) =>
  JSON.stringify({
    phrases: phrases.map((en) => ({ en, vi: 'nghĩa', use: 'khi nói' })),
    grammar: [],
  });

const config: AiLessonConfig = {
  provider: GEMINI_PROVIDER,
  providerLabel: 'Google Gemini',
  model: {
    id: 'gemini-3.8-flash',
    name: 'Gemini 3.8 Flash',
    providerId: 'gemini',
    efforts: ['high'],
    baseUrl: 'https://example.com/v1',
    inputPrice: null,
    outputPrice: null,
  },
  effort: 'high',
  apiKey: 'key',
  sessionId: 's1',
};

/** Requests are answered by hand, in any order. */
function setup(stored = new Map<string, Lesson>()) {
  const videos = new Set<string>();
  const storage = {
    getVideo: vi.fn(async (id: string) =>
      videos.has(id) ? ({ videoId: id } as VideoRecord) : null,
    ),
    getLesson: vi.fn(async (id: string) => stored.get(id) ?? null),
    putLesson: vi.fn(async (id: string, lesson: Lesson) => {
      stored.set(id, lesson);
    }),
    removeLesson: vi.fn(async (id: string) => {
      stored.delete(id);
    }),
    touchLesson: vi.fn(async (_id: string) => {}),
  };
  videos.add('aaaaaaaaaaa');
  const requests: {
    input: AiCompleteInput;
    reply: (text: string, truncated?: boolean) => void;
    fail: (error: unknown) => void;
  }[] = [];
  const complete = vi.fn(
    (_provider: AiProvider, input: AiCompleteInput) =>
      new Promise<AiCompletion>((resolve, reject) => {
        requests.push({
          input,
          reply: (text, truncated) =>
            resolve({ text, truncated, model: input.model.id, usage: null }),
          fail: reject,
        });
      }),
  );
  const configFor = vi.fn(async () => config as AiLessonConfig | null);
  const runner = createLessonRunner({ storage, config: configFor, complete });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  return {
    runner,
    storage,
    stored,
    videos,
    requests,
    complete,
    configFor,
    settle,
    state: () => runner.getState(),
    quotes: () => runner.getState().lesson?.phrases.map((p) => p.en),
    async open(videoId?: string) {
      runner.setSource(source(videoId));
      await settle();
    },
    async create(text = answer('worth it')) {
      runner.create();
      await settle();
      requests.at(-1)!.reply(text);
      await settle();
    },
  };
}

describe('the lesson runner', () => {
  it('shows the stored lesson of a video without asking the AI', async () => {
    const first = setup();
    await first.open();
    await first.create();
    const lesson = first.state().lesson!;

    const again = setup();
    again.stored.set('aaaaaaaaaaa', lesson);
    again.runner.setSource(source());
    expect(again.state()).toMatchObject({ status: 'idle', restoring: true });
    await again.settle();

    expect(again.state()).toMatchObject({
      status: 'ready',
      restoring: false,
      lesson,
      canAddMore: true,
    });
    expect(again.complete).not.toHaveBeenCalled();
  });

  it('stamps a lesson when the video opens, not on later reads', async () => {
    const t = setup();
    await t.open();
    await t.create();
    expect(t.storage.touchLesson).not.toHaveBeenCalled();
    const again = setup(t.stored);

    await again.open();
    again.runner.sync();
    await again.settle();
    again.runner.more();
    await again.settle();

    expect(again.storage.touchLesson.mock.calls).toEqual([['aaaaaaaaaaa']]);
  });

  it('asks once, with the lesson config, and saves the lesson', async () => {
    const t = setup();
    await t.open();
    expect(t.state()).toMatchObject({ status: 'idle', lesson: null });

    t.runner.create();
    t.runner.create();
    expect(t.state().status).toBe('loading');
    await t.settle();
    expect(t.requests).toHaveLength(1);
    expect(t.requests[0]!.input).toMatchObject({
      apiKey: 'key',
      effort: 'high',
      sessionId: 's1',
      model: { id: 'gemini-3.8-flash' },
    });

    t.requests[0]!.reply(answer('worth it'));
    await t.settle();

    expect(t.state()).toMatchObject({
      status: 'ready',
      error: null,
      unsaved: false,
      added: null,
      lesson: { model: 'Google Gemini · Gemini 3.8 Flash' },
    });
    expect(t.stored.get('aaaaaaaaaaa')).toEqual(t.state().lesson);
  });

  it('adds sentences, and says so when a part has none left', async () => {
    const t = setup();
    await t.open();
    await t.create();

    t.runner.more();
    await t.settle();
    t.requests[1]!.reply(answer('get back to you'));
    await t.settle();
    expect(t.quotes()).toEqual(['worth it', 'get back to you']);
    expect(t.state().added).toEqual({ phrases: 1, grammar: 0 });
    expect(t.state().canAddMore).toBe(true);

    t.runner.more();
    await t.settle();
    t.requests[2]!.reply(answer('worth it'));
    await t.settle();

    expect(t.state()).toMatchObject({
      status: 'ready',
      added: { phrases: 0, grammar: 0 },
      // One part, so that was the whole round.
      canAddMore: false,
    });
    t.runner.more();
    await t.settle();
    expect(t.requests).toHaveLength(3);
  });

  it.each([
    ['not JSON', 'unreadable', false],
    ['{"phrases":[{"en":"wor', 'truncated', true],
    [answer('never said'), 'no-phrases', false],
    [answer(), 'no-phrases', false],
  ])('keeps the held lesson when %j comes back', async (text, error, cut) => {
    const t = setup();
    await t.open();
    await t.create();
    const held = t.state().lesson;

    t.runner.create();
    await t.settle();
    t.requests[1]!.reply(text, cut);
    await t.settle();

    expect(t.state()).toMatchObject({ status: 'error', error, lesson: held });
    expect(t.storage.putLesson).toHaveBeenCalledTimes(1);
  });

  it('keeps the whole items of a cut answer that can still be read', async () => {
    const t = setup();
    await t.open();
    t.runner.create();
    await t.settle();
    t.requests[0]!.reply(answer('worth it'), true);
    await t.settle();

    expect(t.quotes()).toEqual(['worth it']);
  });

  it('names the failure of the provider and can try again', async () => {
    const t = setup();
    await t.open();
    t.runner.create();
    await t.settle();
    t.requests[0]!.fail(new AiError('rate-limited'));
    await t.settle();
    expect(t.state()).toMatchObject({ status: 'error', error: 'rate-limited' });

    await t.create();
    expect(t.state()).toMatchObject({ status: 'ready', error: null });
  });

  it('says when lessons are not set up', async () => {
    const t = setup();
    t.configFor.mockResolvedValueOnce(null);
    await t.open();
    t.runner.create();
    await t.settle();

    expect(t.state()).toMatchObject({
      status: 'error',
      error: 'not-configured',
    });
    expect(t.complete).not.toHaveBeenCalled();
  });

  it('stops on request and ignores the late answer', async () => {
    const t = setup();
    await t.open();
    await t.create();
    const held = t.state().lesson;
    t.runner.create();
    await t.settle();

    t.runner.stop();

    expect(t.requests[1]!.input.signal!.aborted).toBe(true);
    expect(t.state()).toMatchObject({ status: 'ready', error: null });
    t.requests[1]!.reply(answer('get back to you'));
    await t.settle();
    expect(t.state().lesson).toBe(held);
  });

  it('never lands an answer on another video', async () => {
    const t = setup();
    await t.open();
    t.runner.create();
    await t.settle();

    await t.open('bbbbbbbbbbb');
    expect(t.requests[0]!.input.signal!.aborted).toBe(true);
    t.requests[0]!.reply(answer('worth it'));
    await t.settle();

    expect(t.state()).toMatchObject({ status: 'idle', lesson: null });
    expect(t.stored.size).toBe(0);
  });

  it('drops a stored lesson that arrives after the video changed', async () => {
    const t = setup();
    await t.open();
    await t.create();
    const lesson = t.state().lesson!;
    await t.open('bbbbbbbbbbb');

    let deliver = (_: Lesson | null) => {};
    t.storage.getLesson.mockImplementationOnce(
      () => new Promise<Lesson | null>((resolve) => (deliver = resolve)),
    );
    t.runner.setSource(source('ccccccccccc'));
    await t.open('bbbbbbbbbbb');
    deliver(lesson);
    await t.settle();

    expect(t.state()).toMatchObject({ videoId: 'bbbbbbbbbbb', lesson: null });
  });

  it('keeps running while the same video gets new sentences', async () => {
    const t = setup();
    await t.open();
    t.runner.create();
    await t.settle();

    t.runner.setSource(source());

    expect(t.requests[0]!.input.signal!.aborted).toBe(false);
    expect(t.state().status).toBe('loading');
  });

  it('tells nobody when the same source is given again', async () => {
    const t = setup();
    await t.open();
    const heard = vi.fn();
    t.runner.subscribe(heard);

    t.runner.setSource({ ...source(), segments: [...source().segments!] });

    expect(heard).not.toHaveBeenCalled();
  });

  it('asks for nothing without captions', async () => {
    const t = setup();
    t.runner.setSource({ ...source(), segments: null });
    await t.settle();

    t.runner.create();
    await t.settle();

    expect(t.state().status).toBe('idle');
    expect(t.configFor).not.toHaveBeenCalled();
  });

  it('shows a lesson it could not save, and says so', async () => {
    const t = setup();
    t.storage.putLesson.mockRejectedValueOnce(new Error('QUOTA_BYTES'));
    await t.open();
    await t.create();

    expect(t.state()).toMatchObject({ status: 'ready', unsaved: true });
    expect(t.quotes()).toEqual(['worth it']);
  });

  it('removes the lesson, stopping a request for it', async () => {
    const t = setup();
    await t.open();
    await t.create();
    t.runner.create();
    await t.settle();

    t.runner.remove();
    await t.settle();

    expect(t.requests[1]!.input.signal!.aborted).toBe(true);
    expect(t.state()).toMatchObject({ status: 'idle', lesson: null });
    expect(t.stored.size).toBe(0);
  });

  it('keeps Thêm câu when an answer quotes nothing from the video', async () => {
    const t = setup();
    await t.open();
    await t.create();
    const held = t.state().lesson;

    t.runner.more();
    await t.settle();
    t.requests[1]!.reply(answer('never said this'));
    await t.settle();

    expect(t.state()).toMatchObject({
      status: 'error',
      error: 'no-phrases',
      lesson: held,
      canAddMore: true,
    });
    expect(t.storage.putLesson).toHaveBeenCalledTimes(1);
    expect(t.stored.get('aaaaaaaaaaa')).toEqual(held);
  });

  it('retries what failed: Thêm câu adds, Tạo lại replaces', async () => {
    const t = setup();
    await t.open();
    await t.create();
    t.runner.more();
    await t.settle();
    t.requests[1]!.fail(new AiError('server'));
    await t.settle();

    t.runner.retry();
    await t.settle();
    t.requests[2]!.reply(answer('get back to you'));
    await t.settle();
    expect(t.quotes()).toEqual(['worth it', 'get back to you']);

    t.runner.create();
    await t.settle();
    t.requests[3]!.fail(new AiError('server'));
    await t.settle();
    t.runner.retry();
    await t.settle();
    t.requests[4]!.reply(answer('get back to you'));
    await t.settle();
    expect(t.quotes()).toEqual(['get back to you']);
  });

  describe('with two windows on one video', () => {
    async function two() {
      const stored = new Map<string, Lesson>();
      const first = setup(stored);
      await first.open();
      await first.create();
      const second = setup(stored);
      await second.open();
      return { stored, first, second };
    }
    const saved = (stored: Map<string, Lesson>) =>
      stored.get('aaaaaaaaaaa')?.phrases.map((p) => p.en);

    it('adds to what the other window stored, not to what it shows', async () => {
      const { stored, first, second } = await two();
      second.runner.more();
      await second.settle();
      second.requests[0]!.reply(answer('get back to you'));
      await second.settle();

      first.runner.more();
      await first.settle();
      // The request knows what the other window taught.
      expect(first.requests[1]!.input.messages[1]!.content).toContain(
        'phrase: get back to you',
      );
      first.requests[1]!.reply(answer('let me get'));
      await first.settle();

      expect(saved(stored)).toEqual(['worth it', 'get back to you', 'let me get']);
      expect(first.quotes()).toEqual(saved(stored));
    });

    it('merges with what was stored while its request ran', async () => {
      const { stored, first, second } = await two();
      first.runner.more();
      second.runner.more();
      await first.settle();
      await second.settle();

      second.requests[0]!.reply(answer('get back to you'));
      await second.settle();
      first.requests[1]!.reply(answer('let me get', 'get back to you'));
      await first.settle();

      expect(saved(stored)).toEqual(['worth it', 'get back to you', 'let me get']);
      expect(first.state().added).toEqual({ phrases: 1, grammar: 0 });
    });

    it.each(['more', 'create'] as const)(
      'does not bring back a lesson deleted while %s ran',
      async (ask) => {
        const { stored, first, second } = await two();
        first.runner[ask]();
        await first.settle();

        second.runner.remove();
        await second.settle();
        first.requests[1]!.reply(answer('get back to you'));
        await first.settle();

        expect(stored.size).toBe(0);
        expect(first.state()).toMatchObject({ status: 'idle', lesson: null });
      },
    );

    it('asks nothing for a lesson already deleted', async () => {
      const { first, second } = await two();
      second.runner.remove();
      await second.settle();

      first.runner.more();
      await first.settle();

      expect(first.requests).toHaveLength(1);
      expect(first.state()).toMatchObject({ status: 'idle', lesson: null });
    });

    it('shows what the other window stored or removed when told', async () => {
      const { first, second } = await two();
      second.runner.more();
      await second.settle();
      second.requests[0]!.reply(answer('get back to you'));
      await second.settle();

      first.runner.sync();
      await first.settle();
      expect(first.quotes()).toEqual(['worth it', 'get back to you']);

      second.runner.remove();
      await second.settle();
      first.runner.sync();
      await first.settle();
      expect(first.state()).toMatchObject({ status: 'idle', lesson: null });
    });

    it('stops its request when the lesson is removed elsewhere', async () => {
      const { first, second } = await two();
      first.runner.more();
      await first.settle();
      second.runner.remove();
      await second.settle();

      first.runner.sync();
      await first.settle();

      expect(first.requests[1]!.input.signal!.aborted).toBe(true);
      expect(first.state()).toMatchObject({ status: 'idle', lesson: null });
    });

    it('keeps its counts when told of its own write', async () => {
      const { first } = await two();
      first.runner.more();
      await first.settle();
      first.requests[1]!.reply(answer('get back to you'));
      await first.settle();
      const state = first.state();

      first.runner.sync();
      await first.settle();

      expect(first.state()).toBe(state);
    });
  });

  it('does not save a lesson for a video removed during the request', async () => {
    const t = setup();
    await t.open();
    t.runner.create();
    await t.settle();

    t.videos.clear();
    t.requests[0]!.reply(answer('worth it'));
    await t.settle();

    expect(t.stored.size).toBe(0);
    expect(t.state()).toMatchObject({ status: 'idle', lesson: null });
  });

  it('keeps a lesson it could not save, and adds to it', async () => {
    const t = setup();
    t.storage.putLesson.mockRejectedValueOnce(new Error('QUOTA_BYTES'));
    await t.open();
    await t.create();

    t.runner.sync();
    await t.settle();
    t.runner.more();
    await t.settle();
    t.requests[1]!.reply(answer('get back to you'));
    await t.settle();

    expect(t.quotes()).toEqual(['worth it', 'get back to you']);
    expect(t.state().unsaved).toBe(false);
  });

  it('asks for nothing while a removal is being stored', async () => {
    const t = setup();
    await t.open();
    await t.create();
    let removed = () => {};
    t.storage.removeLesson.mockImplementationOnce(
      (id: string) =>
        new Promise<void>((resolve) => {
          removed = () => {
            t.stored.delete(id);
            resolve();
          };
        }),
    );

    t.runner.remove();
    expect(t.state().restoring).toBe(true);
    t.runner.create();
    await t.settle();
    removed();
    await t.settle();

    expect(t.requests).toHaveLength(1);
    expect(t.state()).toMatchObject({
      status: 'idle',
      restoring: false,
      lesson: null,
    });
  });

  it('says a failed read is no missing lesson, and never writes over it', async () => {
    const t = setup();
    await t.open();
    await t.create();
    const held = t.state().lesson!;
    const again = setup(t.stored);
    again.storage.getLesson.mockRejectedValueOnce(new Error('read'));
    await again.open();

    expect(again.state()).toMatchObject({
      status: 'error',
      error: 'read-failed',
      lesson: null,
    });
    again.runner.create();
    await again.settle();
    expect(again.requests).toHaveLength(0);
    expect(again.configFor).not.toHaveBeenCalled();

    again.runner.retry();
    await again.settle();
    expect(again.state()).toMatchObject({ status: 'ready', lesson: held });
  });

  it('does not write when the stored lesson cannot be read again', async () => {
    const t = setup();
    await t.open();
    await t.create();
    t.runner.create();
    await t.settle();

    t.storage.getLesson.mockRejectedValueOnce(new Error('read'));
    t.requests[1]!.reply(answer('get back to you'));
    await t.settle();

    expect(t.storage.putLesson).toHaveBeenCalledTimes(1);
    expect(t.state()).toMatchObject({ status: 'ready', unsaved: true });
    expect(t.quotes()).toEqual(['get back to you']);
  });

  it('tells subscribers, and aborts when the panel closes', async () => {
    const t = setup();
    const heard = vi.fn();
    const unsubscribe = t.runner.subscribe(heard);
    await t.open();
    t.runner.create();
    await t.settle();
    expect(heard).toHaveBeenCalled();
    unsubscribe();

    t.runner.dispose();

    expect(t.requests[0]!.input.signal!.aborted).toBe(true);
    expect(t.state()).toMatchObject({ videoId: null, status: 'idle' });
  });
});
