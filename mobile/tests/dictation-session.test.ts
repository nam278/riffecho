import { describe, expect, it } from 'vitest';

import {
  checkDictation,
  checkDictationSegment,
  createDictationSession,
  dictationSummary,
  revealDictationSegment,
  skipDictationSegment,
  type DictationSession,
} from '@riff/lib/dictation';
import type { Segment } from '@riff/lib/messages';
import type { StorageAreaLike } from '@riff/lib/storage';

import {
  clearAllData,
  dictationSessionKey,
  loadDictationSession,
  nextDictationLru,
  parseDictationSession,
  removeDictationSession,
  resolveDictationSession,
  saveDictationSession,
  type DictationStore,
} from '@/state/library';

const SEGMENTS: Segment[] = [
  { id: 's1', startMs: 0, endMs: 2_000, text: 'Hello [music] world.' },
  { id: 's2', startMs: 2_000, endMs: 4_000, text: 'Second sentence here.' },
  { id: 's3', startMs: 4_000, endMs: 6_000, text: '♪ la la ♪ Third one.' },
];

function fakeArea(): DictationStore & { dump: () => Record<string, unknown> } {
  const data = new Map<string, unknown>();
  const area: StorageAreaLike = {
    get: async (keys) => {
      const out: Record<string, unknown> = {};
      const wanted =
        keys === undefined || keys === null
          ? [...data.keys()]
          : Array.isArray(keys)
            ? keys
            : [keys];
      for (const key of wanted) {
        if (data.has(key)) out[key] = data.get(key);
      }
      return out;
    },
    set: async (items) => {
      for (const [key, value] of Object.entries(items)) data.set(key, value);
    },
    remove: async (keys) => {
      for (const key of Array.isArray(keys) ? keys : [keys]) data.delete(key);
    },
  };
  return { ...area, dump: () => Object.fromEntries(data) };
}

describe('parseDictationSession', () => {
  const valid = createDictationSession(SEGMENTS, 's2');

  it('accepts a well-formed session', () => {
    expect(parseDictationSession(valid)).toEqual(valid);
  });

  it.each([
    ['non-object', 'nope'],
    ['bad rate', { ...valid, rate: 0.5 }],
    ['bad current id', { ...valid, currentSegmentId: 42 }],
    ['non-boolean tolerance', { ...valid, ignoreEdgeExtras: 'yes' }],
    ['entries not a record', { ...valid, entries: [] }],
    ['drafts not strings', { ...valid, drafts: { s1: 3 } }],
    [
      'unknown entry status',
      { ...valid, entries: { s1: { status: 'done' } } },
    ],
    [
      'checked entry without result',
      { ...valid, entries: { s1: { status: 'checked', typed: 'x' } } },
    ],
  ])('rejects %s', (_label, value) => {
    expect(parseDictationSession(value)).toBeNull();
  });
});

describe('nextDictationLru', () => {
  it('moves the touched id to the front without duplicating', () => {
    expect(nextDictationLru(['a', 'b', 'c'], 'b')).toEqual({
      next: ['b', 'a', 'c'],
      evicted: [],
    });
  });

  it('evicts the oldest ids past the cap', () => {
    const current = Array.from({ length: 20 }, (_, i) => `v${i}`);
    const { next, evicted } = nextDictationLru(current, 'new');
    expect(next).toHaveLength(20);
    expect(next[0]).toBe('new');
    expect(evicted).toEqual(['v19']);
  });
});

describe('session persistence round-trip', () => {
  it('saves and loads a session for resume after kill', async () => {
    const area = fakeArea();
    let session = createDictationSession(SEGMENTS, 's1');
    session = checkDictationSegment(session, 's1', SEGMENTS[0]!.text, 'Hello world');
    session = skipDictationSegment(session, SEGMENTS);

    await saveDictationSession(area, 'vid1', session);
    const loaded = await loadDictationSession(area, 'vid1');

    expect(loaded).toEqual(session);
    expect(loaded?.currentSegmentId).toBe('s2');
    expect(loaded?.entries.s1?.status).toBe('checked');
  });

  it('returns null for a missing or corrupt stored session', async () => {
    const area = fakeArea();
    expect(await loadDictationSession(area, 'missing')).toBeNull();
    await area.set({ [dictationSessionKey('bad')]: { rate: 9 } });
    expect(await loadDictationSession(area, 'bad')).toBeNull();
  });

  it('evicts the oldest session past 20 videos', async () => {
    const area = fakeArea();
    for (let i = 0; i < 21; i += 1) {
      await saveDictationSession(
        area,
        `v${i}`,
        createDictationSession(SEGMENTS, null),
      );
    }
    expect(await loadDictationSession(area, 'v0')).toBeNull();
    expect(await loadDictationSession(area, 'v20')).not.toBeNull();
  });

  it('removes the session and its LRU slot', async () => {
    const area = fakeArea();
    await saveDictationSession(area, 'vid1', createDictationSession(SEGMENTS, null));
    await removeDictationSession(area, 'vid1');
    expect(await loadDictationSession(area, 'vid1')).toBeNull();
    expect(area.dump()['mobile:dictation:lru']).toEqual([]);
  });
});

describe('resolveDictationSession', () => {
  it('resumes the stored session and re-syncs edge tolerance to settings', () => {
    const stored: DictationSession = {
      ...createDictationSession(SEGMENTS, 's1'),
      currentSegmentId: 's3',
      ignoreEdgeExtras: false,
    };
    const resolved = resolveDictationSession(SEGMENTS, stored, 's1', true);
    expect(resolved.currentSegmentId).toBe('s3');
    expect(resolved.ignoreEdgeExtras).toBe(true);
  });

  it('drops stored answers for sentences that changed or are gone', () => {
    const stored: DictationSession = {
      ...createDictationSession(SEGMENTS, 's1'),
      currentSegmentId: 'seg_2100',
      entries: { seg_2000: { status: 'skipped' }, s2: { status: 'skipped' } },
      drafts: { seg_2000: 'old', s3: 'kept' },
    };

    const resolved = resolveDictationSession(SEGMENTS, stored, null, true);

    expect(resolved.entries).toEqual({ s2: { status: 'skipped' } });
    expect(resolved.drafts).toEqual({ s3: 'kept' });
    expect(resolved.currentSegmentId).toBe('s2');
  });

  it('loads a stored answer that has ungraded words', () => {
    const stored = checkDictationSegment(
      createDictationSession(SEGMENTS, 's1'),
      's2',
      'Um, second sentence.',
      'second sentence',
    );

    expect(
      parseDictationSession(JSON.parse(JSON.stringify(stored))),
    ).toEqual(stored);
  });

  it('starts fresh at the preferred segment when nothing is stored', () => {
    const resolved = resolveDictationSession(SEGMENTS, null, 's2', true);
    expect(resolved.currentSegmentId).toBe('s2');
    expect(resolved.entries).toEqual({});
  });

  it('falls back to the first segment for an unknown preferred id', () => {
    const resolved = resolveDictationSession(SEGMENTS, null, 'gone', true);
    expect(resolved.currentSegmentId).toBe('s1');
  });
});

describe('dictation flow through the shared engine', () => {
  it('ignores [music] annotations when checking and summarises counts', () => {
    let session = createDictationSession(SEGMENTS, 's1');
    session = checkDictationSegment(
      session,
      's1',
      SEGMENTS[0]!.text,
      'Hello world',
    );
    const entry = session.entries.s1;
    expect(entry?.status).toBe('checked');
    if (entry?.status === 'checked') {
      // "[music]" contributes no words: total is 2, both correct.
      expect(entry.result.total).toBe(2);
      expect(entry.result.correct).toBe(2);
      expect(entry.result.missing).toBe(0);
    }

    session = revealDictationSegment(session, 's2', SEGMENTS[1]!.text, '');
    session = skipDictationSegment(
      { ...session, currentSegmentId: 's3' },
      SEGMENTS,
    );

    const summary = dictationSummary(session, SEGMENTS);
    expect(summary).toMatchObject({
      attempted: 2,
      total: 3,
      correct: 2,
      words: 2,
      revealed: 1,
      skipped: 1,
    });
  });

  it('ignores ♪…♪ spans in the comparison too', () => {
    let session = createDictationSession(SEGMENTS, 's3');
    session = checkDictationSegment(session, 's3', SEGMENTS[2]!.text, 'Third one');
    const entry = session.entries.s3;
    if (entry?.status === 'checked') {
      expect(entry.result.total).toBe(2);
      expect(entry.result.correct).toBe(2);
    } else {
      throw new Error('expected checked entry');
    }
  });

  it('raw diff does not honor engine bypass phrases (P1 gate)', () => {
    // use-dictation checks via checkDictation directly; the shared engine
    // would map RIFFECHO to a perfect result — pin that the raw path differs.
    const raw = checkDictation('hello world', 'RIFFECHO', {
      ignoreEdgeExtras: true,
    });
    expect(raw?.correct).toBe(0);
    const bypassed = checkDictationSegment(
      createDictationSession([{ id: 's1', startMs: 0 }], 's1'),
      's1',
      'hello world',
      'RIFFECHO',
    );
    const entry = bypassed.entries.s1;
    expect(entry?.status).toBe('checked');
    if (entry?.status === 'checked') {
      expect(entry.result.correct).toBe(2);
    }
  });
});

describe('parseDictationSession result validation', () => {
  const valid = createDictationSession(SEGMENTS, 's2');

  it('rejects checked entries with a record-shaped-but-invalid result', () => {
    // A bare {} result would crash the card renderer (result.words.map).
    expect(
      parseDictationSession({
        ...valid,
        entries: { s1: { status: 'checked', typed: 'x', result: {} } },
      }),
    ).toBeNull();
    expect(
      parseDictationSession({
        ...valid,
        entries: {
          s1: {
            status: 'checked',
            typed: 'x',
            result: {
              words: [{ kind: 'bogus', display: 'x', separator: '' }],
              extras: [],
              ignoredExtras: [],
              correct: 0,
              near: 0,
              missing: 1,
              wrong: 0,
              total: 1,
            },
          },
        },
      }),
    ).toBeNull();
  });
});

describe('clearAllData', () => {
  it('empties the whole store', async () => {
    const area = fakeArea();
    await area.set({ a: 1, b: 2 });
    await clearAllData(area);
    expect(area.dump()).toEqual({});
  });
});
