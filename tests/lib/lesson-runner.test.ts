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
function setup() {
  const stored = new Map<string, Lesson>();
  const storage = {
    getLesson: vi.fn(async (id: string) => stored.get(id) ?? null),
    putLesson: vi.fn(async (id: string, lesson: Lesson) => {
      stored.set(id, lesson);
    }),
    removeLesson: vi.fn(async (id: string) => {
      stored.delete(id);
    }),
  };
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
