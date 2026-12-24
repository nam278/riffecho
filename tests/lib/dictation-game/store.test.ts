/**
 * The store both panel hooks sit on: one counted check per video+segment per
 * session, and every change applied inside one read-modify-write of both game
 * keys, so two open panels never erase each other (audit I5).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createDefaultDictationGamePlay,
  createDefaultDictationGameProfile,
  createDictationGameStore,
  dictationGameCheckKey,
  type DictationGameCheckedResult,
  type DictationGameProfile,
  type DictationGameState,
  type DictationGameStore,
} from '@/lib/dictation-game';
import {
  createRiffStorage,
  DICTATION_GAME_KEY,
  DICTATION_GAME_PLAY_KEY,
  type StorageAreaLike,
} from '@/lib/storage';

const NOW = new Date(2026, 11, 24, 12).getTime();

function right(of = 4, correct = of): DictationGameCheckedResult {
  return {
    correct,
    near: 0,
    missing: 0,
    wrong: of - correct,
    total: of,
    extras: [],
  };
}

/** `chrome.storage.local` as seen by several pages: async, with onChanged. */
function sharedArea() {
  const data: Record<string, unknown> = {};
  const listeners = new Set<(changes: Record<string, unknown>) => void>();
  const sets: string[][] = [];
  let failSets = 0;
  let failGets = 0;
  const later = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  const area: StorageAreaLike = {
    async get(keys) {
      await later();
      if (failGets > 0) {
        failGets -= 1;
        throw new Error('read refused');
      }
      const wanted = typeof keys === 'string' ? [keys] : (keys ?? []);
      const found: Record<string, unknown> = {};
      for (const key of wanted as string[]) {
        if (key in data) found[key] = structuredClone(data[key]);
      }
      return found;
    },
    async set(items) {
      await later();
      if (failSets > 0) {
        failSets -= 1;
        throw new Error('quota');
      }
      Object.assign(data, structuredClone(items));
      sets.push(Object.keys(items).sort());
      for (const listener of listeners) listener(items);
    },
    async remove(keys) {
      for (const key of Array.isArray(keys) ? keys : [keys]) delete data[key];
    },
    onChanged: {
      addListener: (listener) => listeners.add(listener),
      removeListener: (listener) => listeners.delete(listener),
    },
  };
  return {
    area,
    data,
    sets,
    listeners,
    failNextSet: () => (failSets += 1),
    failNextGet: () => (failGets += 1),
    profile: () => data[DICTATION_GAME_KEY] as DictationGameProfile,
    play: () => data[DICTATION_GAME_PLAY_KEY] as DictationGameState['play'],
  };
}

/** The browser's lock manager: one holder per name, in request order. */
function lockManager() {
  const tails = new Map<string, Promise<unknown>>();
  return {
    request<T>(name: string, task: () => Promise<T>): Promise<T> {
      const run = (tails.get(name) ?? Promise.resolve()).then(task, task);
      tails.set(
        name,
        run.catch(() => undefined),
      );
      return run;
    },
  };
}

/** Let every queued read and write finish. */
async function settle(): Promise<void> {
  for (let index = 0; index < 40; index += 1) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
}

beforeEach(() => {
  vi.stubGlobal('navigator', { locks: lockManager() });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function open(
  shared: ReturnType<typeof sharedArea>,
  now = () => NOW,
): DictationGameStore {
  return createDictationGameStore({
    storage: createRiffStorage(shared.area),
    now,
  });
}

function seed(
  shared: ReturnType<typeof sharedArea>,
  journey: Partial<DictationGameProfile['journey']>,
  play: Partial<DictationGameState['play']> = {},
): void {
  const profile = createDefaultDictationGameProfile(1);
  shared.data[DICTATION_GAME_KEY] = {
    ...profile,
    journey: { ...profile.journey, ...journey },
  };
  shared.data[DICTATION_GAME_PLAY_KEY] = {
    ...createDefaultDictationGamePlay(),
    ...play,
  };
}

describe('dictation game store', () => {
  it('keys a segment per video and keeps a stable no-video key', () => {
    expect(dictationGameCheckKey('vid-a', 'seg_1')).toBe('vid-a|seg_1');
    expect(dictationGameCheckKey('vid-b', 'seg_1')).not.toBe(
      dictationGameCheckKey('vid-a', 'seg_1'),
    );
    expect(dictationGameCheckKey(null, 'seg_1')).toBe('no-video|seg_1');
  });

  it('loads the stored game without writing anything', async () => {
    const shared = sharedArea();
    seed(shared, { tribulation: 12 }, { rage: 40 });
    const store = open(shared);

    await store.load();

    expect(store.getSnapshot().profile?.journey.tribulation).toBe(12);
    expect(store.getSnapshot().play?.rage).toBe(40);
    expect(shared.sets).toEqual([]);
  });

  it('shows a fresh game when nothing is stored', async () => {
    const shared = sharedArea();
    const store = open(shared);

    await store.load();

    expect(store.getSnapshot().profile?.journey.tribulation).toBe(0);
    expect(store.getSnapshot().play).toEqual(createDefaultDictationGamePlay());
    expect(shared.sets).toEqual([]);
  });

  it('writes both keys in one write', async () => {
    const shared = sharedArea();
    const store = open(shared);

    store.check('vid', 'seg_1', right());
    await settle();

    expect(shared.sets).toEqual([[DICTATION_GAME_KEY, DICTATION_GAME_PLAY_KEY]]);
    expect(shared.profile().journey.tribulation).toBe(1);
    expect(shared.play().rage).toBe(20);
    expect(store.getSnapshot().reward?.ngoId).toBe('ngo-1');
    expect(store.getSnapshot().saveStatus).toBe('saved');
  });

  it('counts a sentence once per session across both modes', async () => {
    const shared = sharedArea();
    const store = open(shared);

    store.check('vid', 'seg_1', right(3, 2));
    store.check('vid', 'seg_1', right());
    store.check('vid', 'seg_2', right(0, 0));
    store.check('other', 'seg_1', right());
    await settle();

    expect(shared.profile().totalSentences).toBe(2);
    expect(shared.profile().journey.tribulation).toBe(2);
  });

  it('applies a check made before the first read over the stored journey', async () => {
    const shared = sharedArea();
    seed(shared, { tribulation: 12 });
    const store = open(shared);

    void store.load();
    store.check('vid', 'seg_1', right());
    await settle();

    expect(shared.profile().journey.tribulation).toBe(13);
  });

  it('keeps the progress of two open panels', async () => {
    const shared = sharedArea();
    seed(shared, { tribulation: 1, ngos: ['ngo-1'] });
    const side = open(shared);
    const popup = open(shared);
    await side.load();
    await popup.load();

    side.check('vid', 'seg_1', right());
    popup.check('vid', 'seg_2', right());
    side.check('vid', 'seg_3', right());
    popup.check('vid', 'seg_4', right());
    await settle();

    expect(shared.profile().totalSentences).toBe(4);
    expect(shared.profile().journey.tribulation).toBe(5);
    expect(shared.profile().journey.ngos).toHaveLength(5);
    expect(Object.keys(shared.play().tiers)).toHaveLength(4);
    expect(shared.play().rage).toBe(80);
  });

  it('shows what another panel wrote', async () => {
    const shared = sharedArea();
    const side = open(shared);
    const popup = open(shared);
    await side.load();
    await popup.load();
    const stop = popup.watch();

    side.check('vid', 'seg_1', right());
    await settle();

    expect(popup.getSnapshot().profile?.journey.tribulation).toBe(1);
    expect(popup.getSnapshot().play?.rage).toBe(20);
    expect(popup.getSnapshot().reward).toBeNull();
    stop();
    expect(shared.listeners.size).toBe(0);
  });

  it('keeps the snapshot it has when a write changes nothing it shows', async () => {
    const shared = sharedArea();
    const store = open(shared);
    await store.load();
    store.watch();
    store.check('vid', 'seg_1', right());
    await settle();
    const before = store.getSnapshot();

    for (const listener of shared.listeners) {
      listener({ [DICTATION_GAME_KEY]: {} });
    }
    await settle();

    expect(store.getSnapshot()).toBe(before);
  });

  it('writes nothing when the read fails, and applies the check on the next one', async () => {
    const shared = sharedArea();
    seed(shared, { tribulation: 12 });
    const store = open(shared);

    shared.failNextGet();
    store.check('vid', 'seg_1', right());
    await settle();
    expect(shared.sets).toEqual([]);
    expect(store.getSnapshot().saveStatus).toBe('error');

    store.check('vid', 'seg_2', right());
    await settle();

    expect(shared.profile().journey.tribulation).toBe(14);
    expect(store.getSnapshot().saveStatus).toBe('saved');
  });

  it('shows a check whose write failed and persists it with the next one', async () => {
    const shared = sharedArea();
    const store = open(shared);

    shared.failNextSet();
    store.check('vid', 'seg_1', right());
    await settle();
    expect(store.getSnapshot().profile?.journey.tribulation).toBe(1);
    expect(store.getSnapshot().saveStatus).toBe('error');

    store.check('vid', 'seg_2', right());
    await settle();

    expect(shared.profile().journey.tribulation).toBe(2);
    expect(shared.profile().totalSentences).toBe(2);
  });

  it('opens a page once and lets the learner close it', async () => {
    const shared = sharedArea();
    seed(shared, { tribulation: 8 }, { bossDamage: 380 });
    const store = open(shared);

    store.check('vid', 'seg_1', right());
    await settle();
    expect(store.getSnapshot().scripture).toBe('chapter-1');

    store.dismissScripture();
    store.check('vid', 'seg_2', right());
    await settle();

    expect(store.getSnapshot().scripture).toBeNull();
  });

  it('spends an armed skill on the next counted check only', async () => {
    const shared = sharedArea();
    seed(shared, { tribulation: 8 }, { rage: 100 });
    const store = open(shared);
    await store.load();

    store.arm('clone');
    expect(store.getSnapshot().armedSkill).toBe('clone');
    store.check('vid', 'seg_1', right(10, 9));
    expect(store.getSnapshot().armedSkill).toBeNull();
    store.check('vid', 'seg_2', right(10, 9));
    await settle();

    expect(shared.play().rage).toBe(68);
    expect(shared.play()).not.toHaveProperty('armed');
  });

  it('keeps a skill armed through a sentence that does not count', async () => {
    const shared = sharedArea();
    seed(shared, { tribulation: 8 }, { rage: 100 });
    const store = open(shared);
    await store.load();
    store.check('vid', 'seg_1', right());
    await settle();

    store.arm('clone');
    store.check('vid', 'seg_1', right());

    expect(store.getSnapshot().armedSkill).toBe('clone');
  });

  it('arms one skill at a time, and only with enough rage', async () => {
    const shared = sharedArea();
    seed(shared, {}, { rage: 45 });
    const store = open(shared);
    await store.load();

    store.arm('clone');
    expect(store.getSnapshot().armedSkill).toBeNull();
    store.arm('shield');
    store.arm('eyes');
    expect(store.getSnapshot().armedSkill).toBe('eyes');
    store.arm(null);
    expect(store.getSnapshot().armedSkill).toBeNull();
  });

  it('Thỉnh Kinh keeps the counted sentences and forgets the boss damage', async () => {
    const shared = sharedArea();
    seed(shared, { tribulation: 80 }, { bossDamage: 380 });
    const store = open(shared);
    store.check('vid', 'seg_1', right());
    await settle();
    expect(shared.profile().journey.tribulation).toBe(81);

    await expect(store.prestige()).resolves.toBe(true);
    expect(store.getSnapshot().reward).toBeNull();
    expect(store.getSnapshot().scripture).toBeNull();
    store.check('vid', 'seg_1', right());
    await settle();

    expect(shared.profile().journey).toMatchObject({
      runs: 1,
      tribulation: 0,
    });
  });

  it('refuses Thỉnh Kinh before 81, or when another panel already did it', async () => {
    const shared = sharedArea();
    seed(shared, { tribulation: 80 });
    await expect(open(shared).prestige()).resolves.toBe(false);

    seed(shared, { tribulation: 81 });
    const side = open(shared);
    const popup = open(shared);
    await side.load();
    await popup.load();
    await expect(side.prestige()).resolves.toBe(true);
    await expect(popup.prestige()).resolves.toBe(false);

    expect(shared.profile().journey.runs).toBe(1);
  });

  it('Xoá hành trình clears both keys and counts the same sentence again', async () => {
    const shared = sharedArea();
    seed(shared, { tribulation: 30 }, { rage: 80, bossDamage: 50 });
    const store = open(shared);
    store.check('vid', 'seg_1', right());
    await settle();

    await expect(store.reset()).resolves.toBe(true);

    expect(shared.profile()).toEqual(createDefaultDictationGameProfile(NOW));
    expect(shared.play()).toEqual(createDefaultDictationGamePlay());
    expect(store.getSnapshot().reward).toBeNull();
    store.check('vid', 'seg_1', right());
    await settle();
    expect(shared.profile().journey.tribulation).toBe(1);
  });

  it('reports a reset that could not be saved', async () => {
    const shared = sharedArea();
    const store = open(shared);
    shared.failNextSet();

    await expect(store.reset()).resolves.toBe(false);
  });

  it('applies hidden commands over the stored journey', async () => {
    const shared = sharedArea();
    seed(shared, { tribulation: 12, runs: 0 }, { bossDamage: 90 });
    const store = open(shared);

    store.command('volume');
    await settle();
    expect(shared.profile().journey).toMatchObject({
      runs: 1,
      tribulation: 0,
    });
    expect(shared.play().bossDamage).toBe(0);

    store.command('volume');
    store.command('boss');
    await settle();

    expect(shared.profile().journey).toMatchObject({
      runs: 2,
      tribulation: 8,
    });
    expect(shared.profile().totalSentences).toBe(0);
  });

  it('writes nothing for a command that changes nothing', async () => {
    const shared = sharedArea();
    seed(shared, { tribulation: 8 });
    const store = open(shared);

    store.command('boss');
    await settle();

    expect(shared.sets).toEqual([]);
  });

  it('plays without the lock when the page may not take one', async () => {
    // Third-party cookies blocked: the in-page iframe's request() rejects.
    vi.stubGlobal('navigator', {
      locks: {
        request: () =>
          Promise.reject(new DOMException('blocked', 'SecurityError')),
      },
    });
    const shared = sharedArea();
    const store = open(shared);
    await store.load();

    store.check('vid', 'seg_1', right());
    await settle();

    expect(store.getSnapshot().profile?.journey.tribulation).toBe(1);
    expect(store.getSnapshot().saveStatus).toBe('saved');
    expect(shared.profile().totalSentences).toBe(1);
  });

  it('passes a failing write on and never runs it twice', async () => {
    const shared = sharedArea();
    const storage = createRiffStorage(shared.area);
    const update = vi.fn((): DictationGameState => ({
      profile: createDefaultDictationGameProfile(NOW),
      play: createDefaultDictationGamePlay(),
    }));
    shared.failNextSet();

    await expect(storage.updateDictationGame(update)).rejects.toThrow('quota');
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('does not reopen a closed page when the failed write runs again', async () => {
    const shared = sharedArea();
    seed(shared, { tribulation: 8 }, { bossDamage: 380 });
    const store = open(shared);
    shared.failNextSet();
    store.check('vid', 'seg_1', right());
    await settle();
    expect(store.getSnapshot().scripture).toBe('chapter-1');

    store.dismissScripture();
    store.check('vid', 'seg_2', right());
    await settle();

    expect(store.getSnapshot().scripture).toBeNull();
    expect(shared.profile().journey.scriptures).toEqual(['chapter-1']);
  });

  it('opens a closed page again in a journey started over', async () => {
    const shared = sharedArea();
    seed(shared, { tribulation: 8 }, { bossDamage: 380 });
    const store = open(shared);
    store.check('vid', 'seg_1', right());
    await settle();
    store.dismissScripture();
    await store.reset();
    seed(shared, { tribulation: 8 }, { bossDamage: 380 });

    store.check('vid', 'seg_1', right());
    await settle();

    expect(store.getSnapshot().scripture).toBe('chapter-1');
  });

  it('disarms a skill as soon as another panel spends the rage', async () => {
    const shared = sharedArea();
    seed(shared, { tribulation: 8 }, { rage: 60 });
    const side = open(shared);
    const page = open(shared);
    await side.load();
    await page.load();
    page.watch();
    page.arm('eyes');
    side.arm('clone');

    side.check('vid', 'seg_1', right(10, 5));
    await settle();

    expect(page.getSnapshot().play?.rage).toBeLessThan(40);
    expect(page.getSnapshot().armedSkill).toBeNull();
  });

  it('keeps a skill armed while the rage still covers it', async () => {
    const shared = sharedArea();
    seed(shared, {}, { rage: 60 });
    const store = open(shared);
    await store.load();
    store.watch();
    store.arm('shield');

    shared.data[DICTATION_GAME_PLAY_KEY] = {
      ...shared.play(),
      rage: 30,
    };
    await shared.area.set({});
    await settle();

    expect(store.getSnapshot().armedSkill).toBe('shield');
  });

  it('drops a Xoá hành trình that could not be saved', async () => {
    const shared = sharedArea();
    seed(shared, { tribulation: 40 }, { rage: 80 });
    const store = open(shared);
    await store.load();
    store.check('vid', 'seg_1', right());
    await settle();
    shared.failNextSet();

    await expect(store.reset()).resolves.toBe(false);
    // The learner was told: the journey still shows, and stays.
    expect(store.getSnapshot().profile?.journey.tribulation).toBe(41);
    store.check('vid', 'seg_2', right());
    await settle();
    // A dropped wipe keeps what the session already counted.
    store.check('vid', 'seg_1', right());
    await settle();

    expect(shared.profile().journey.tribulation).toBe(42);
    expect(shared.profile().totalSentences).toBe(2);
  });

  it('drops a Thỉnh Kinh that could not be saved', async () => {
    const shared = sharedArea();
    seed(shared, { tribulation: 81 });
    const store = open(shared);
    await store.load();
    shared.failNextSet();

    await expect(store.prestige()).resolves.toBe(false);
    expect(store.getSnapshot().profile?.journey.runs).toBe(0);
    store.check('vid', 'seg_1', right());
    await settle();

    expect(shared.profile().journey).toMatchObject({
      runs: 0,
      tribulation: 81,
    });
  });

  it('stamps a check with the time it was made, not saved', async () => {
    const shared = sharedArea();
    const made = new Date(2026, 11, 24, 23, 59).getTime();
    let time = made;
    const store = open(shared, () => time);

    store.check('vid', 'seg_1', right());
    time = new Date(2026, 11, 25, 0, 1).getTime();
    await settle();

    expect(shared.profile().updatedAt).toBe(made);
  });

  it('never lets a queued check land in a wiped journey', async () => {
    const shared = sharedArea();
    seed(shared, { tribulation: 30 });
    const store = open(shared);

    // Both queued in one tick, before any write ran.
    store.check('vid', 'seg_1', right());
    await expect(store.reset()).resolves.toBe(true);
    await settle();

    expect(shared.profile().journey.tribulation).toBe(0);
    expect(shared.profile().totalSentences).toBe(0);
  });

  it('drops a check still queued when the wipe is asked, saved or not', async () => {
    const shared = sharedArea();
    seed(shared, { tribulation: 10 });
    const store = open(shared);
    await store.load();
    shared.failNextSet();
    store.check('vid', 'seg_1', right());
    await settle();
    shared.failNextSet();
    await expect(store.reset()).resolves.toBe(false);

    store.check('vid', 'seg_2', right());
    await settle();

    expect(shared.profile().journey.tribulation).toBe(11);
  });

  it('keeps showing a queued check when another panel writes first', async () => {
    const shared = sharedArea();
    const store = open(shared);
    await store.load();
    store.watch();
    shared.failNextSet();
    store.check('vid', 'seg_1', right());
    await settle();

    await shared.area.set({
      [DICTATION_GAME_KEY]: createDefaultDictationGameProfile(1),
    });
    await settle();

    expect(store.getSnapshot().profile?.journey.tribulation).toBe(1);
  });

  it('a retried RIFFECHO_QUYEN lands on the run it first aimed at', async () => {
    const shared = sharedArea();
    seed(shared, { runs: 0 });
    const store = open(shared);
    await store.load();
    shared.failNextSet();
    store.command('volume');
    await settle();
    // Another panel moves past the target before the retry.
    seed(shared, { runs: 2 });

    store.check('vid', 'seg_1', right());
    await settle();

    expect(shared.profile().journey.runs).toBe(2);
  });
});
