import { describe, expect, it } from 'vitest';

import type { Lesson } from '@/lib/lesson';
import {
  MAX_LESSONS,
  StorageQuotaError,
  StorageValidationError,
  createRiffStorage,
  lessonContentChanged,
  lessonKey,
  videoKey,
  type StorageAreaLike,
  type VideoRecord,
} from '@/lib/storage';

const A = 'aaaaaaaaaaa';
const B = 'bbbbbbbbbbb';
const C = 'ccccccccccc';

const lesson = (patch: Partial<Lesson> = {}): Lesson => ({
  model: 'Google Gemini · Gemini 3.8 Flash',
  phrases: [
    {
      en: 'worth it',
      vi: 'đáng',
      use: 'khi cân nhắc',
      segmentId: 'seg_0',
      startMs: 0,
      endMs: 900,
    },
  ],
  grammar: [],
  nextPart: 0,
  dryParts: 0,
  ...patch,
});

const video = (videoId: string): VideoRecord => ({
  videoId,
  title: 'Talk',
  channel: 'Riff',
  durationMs: 1000,
  thumbnailUrl: '',
  transcript: {
    segments: [{ id: 'seg_0', startMs: 0, endMs: 900, text: 'worth it' }],
    track: 'asr',
    format: 'srv3',
    lang: 'en',
    fetchedAt: 1,
    parserVersion: 1,
  },
});

function setup(limits: { maxLessons?: number; maxVideos?: number } = {}) {
  const data = new Map<string, unknown>();
  let time = 1000;
  /** Writes of these keys are refused until `room` of them are gone. */
  const quota = { max: Infinity };
  const area: StorageAreaLike = {
    get: async (keys) =>
      Object.fromEntries(
        (keys == null ? [...data.keys()] : [keys].flat())
          .filter((key) => data.has(key))
          .map((key) => [key, structuredClone(data.get(key))]),
      ),
    set: async (items) => {
      const lessons = new Set(
        [...data.keys(), ...Object.keys(items)].filter((key) =>
          key.startsWith('lesson:'),
        ),
      );
      if (lessons.size > quota.max) throw new Error('QUOTA_BYTES exceeded');
      for (const [key, value] of Object.entries(items)) {
        data.set(key, structuredClone(value));
      }
    },
    remove: async (keys) => {
      for (const key of [keys].flat()) data.delete(key);
    },
  };
  const storage = createRiffStorage(area, {
    now: () => (time += 1),
    limits,
  });
  const held = () =>
    [...data.keys()].filter((key) => key.startsWith('lesson:')).sort();
  return { data, quota, storage, held };
}

describe('a stored lesson', () => {
  it('comes back as it was put, under its video’s key', async () => {
    const { storage, held } = setup();
    expect(await storage.getLesson(A)).toBeNull();

    await storage.putLesson(A, lesson());

    expect(await storage.getLesson(A)).toEqual(lesson());
    expect(held()).toEqual([lessonKey(A)]);
  });

  it.each([
    { version: 2 },
    { extra: true },
    { phrases: 'none' },
  ])('that is broken (%j) reads as none, leaving the rest', async (patch) => {
    const { storage, data, held } = setup();
    await storage.putLesson(A, lesson());
    await storage.putLesson(B, lesson());
    data.set(lessonKey(A), { ...(data.get(lessonKey(A)) as object), ...patch });

    expect(await storage.getLesson(A)).toBeNull();
    expect(held()).toEqual([lessonKey(B)]);
  });

  it('is refused when invalid', async () => {
    const { storage } = setup();

    await expect(
      storage.putLesson(A, lesson({ nextPart: -1 })),
    ).rejects.toBeInstanceOf(StorageValidationError);
    await expect(storage.putLesson('bad', lesson())).rejects.toBeInstanceOf(
      StorageValidationError,
    );
  });

  it('can be removed', async () => {
    const { storage } = setup();
    await storage.putLesson(A, lesson());

    await storage.removeLesson(A);

    expect(await storage.getLesson(A)).toBeNull();
  });

  it('outlives a clearing of the AI cache', async () => {
    const { storage } = setup();
    await storage.putLesson(A, lesson());

    await storage.clearAiTranslations();
    await storage.clearAiAnswers();

    expect(await storage.getLesson(A)).toEqual(lesson());
  });
});

describe('the lesson cap', () => {
  it('is 50 videos unless the app says otherwise', () => {
    expect(MAX_LESSONS).toBe(50);
  });

  it('drops the lesson not opened for the longest', async () => {
    const { storage, held } = setup({ maxLessons: 2 });
    await storage.putLesson(A, lesson());
    await storage.putLesson(B, lesson());
    await storage.touchLesson(A);

    await storage.putLesson(C, lesson());

    expect(held()).toEqual([lessonKey(A), lessonKey(C)]);
  });

  it('is not moved by a read, so one window cannot undo another', async () => {
    const { storage, data } = setup();
    await storage.putLesson(A, lesson());
    const stored = structuredClone(data.get(lessonKey(A)));

    await storage.getLesson(A);
    expect(data.get(lessonKey(A))).toEqual(stored);

    await storage.touchLesson(A);
    expect(data.get(lessonKey(A))).not.toEqual(stored);
    expect(await storage.getLesson(A)).toEqual(lesson());
  });

  it('never brings back a removed lesson by stamping it', async () => {
    const { storage, held } = setup();

    await storage.touchLesson(A);

    expect(held()).toEqual([]);
  });

  it('keeps the others when a held lesson is written again', async () => {
    const { storage, held } = setup({ maxLessons: 2 });
    await storage.putLesson(A, lesson());
    await storage.putLesson(B, lesson());

    await storage.putLesson(B, lesson({ nextPart: 1 }));

    expect(held()).toEqual([lessonKey(A), lessonKey(B)]);
  });

  it('gives up the oldest lessons to a full area, then reports it', async () => {
    const { storage, held, quota } = setup();
    await storage.putLesson(A, lesson());
    await storage.putLesson(B, lesson());

    quota.max = 2;
    await storage.putLesson(C, lesson());
    expect(held()).toEqual([lessonKey(B), lessonKey(C)]);

    quota.max = 0;
    await expect(storage.putLesson(A, lesson())).rejects.toBeInstanceOf(
      StorageQuotaError,
    );
  });
});

describe('a lesson and its video', () => {
  it('goes when the video is removed', async () => {
    const { storage, held } = setup();
    await storage.putVideo(video(A));
    await storage.putLesson(A, lesson());

    await storage.removeVideo(A);

    expect(held()).toEqual([]);
  });

  it('goes when the video is evicted', async () => {
    const { storage, data, held } = setup({ maxVideos: 1 });
    await storage.putVideo(video(A));
    await storage.putLesson(A, lesson());

    await storage.putVideo(video(B));

    expect(data.has(videoKey(A))).toBe(false);
    expect(held()).toEqual([]);
  });
});

describe('a change of a stored lesson', () => {
  const record = (openedAt: number, patch = {}) => ({
    version: 1,
    openedAt,
    ...lesson(patch),
  });

  it('is one of what it says, not of when it was last opened', () => {
    expect(
      lessonContentChanged({ oldValue: record(1), newValue: record(2) }),
    ).toBe(false);
    expect(
      lessonContentChanged({
        oldValue: record(1),
        newValue: record(2, { nextPart: 1 }),
      }),
    ).toBe(true);
    expect(lessonContentChanged({ oldValue: record(1) })).toBe(true);
    expect(lessonContentChanged({ newValue: record(1) })).toBe(true);
  });
});
