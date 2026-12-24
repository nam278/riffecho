/**
 * The game as a panel holds it (ticket H1): the one owner of the counted
 * set, the armed skill and every write. Both React hooks are thin wrappers
 * over this store.
 *
 * Each change is an operation applied to a fresh read inside one serialized
 * read-modify-write of both keys (`RiffStorage.updateDictationGame`), so two
 * open panels never write over each other. An operation whose write failed
 * stays queued and runs again with the next one; a failed read writes
 * nothing, so a default profile can never land on a stored journey.
 *
 * One counted check per video + segment for the lifetime of the store (the
 * panel or app session), shared by Nghe chép and Luyện. Retry, restart and a
 * stale re-check reuse the key, so they never farm XP or tribulations.
 * Thỉnh Kinh keeps the set; Xoá hành trình clears it.
 */

import { DICTATION_NO_VIDEO_KEY } from '../dictation';
import type { DictationGameScriptureId } from './data';
import {
  DICTATION_GAME_SKILL_COSTS,
  createDefaultDictationGamePlay,
  type DictationGamePlay,
  type DictationGameSkill,
} from './play';
import {
  applyDictationGameCheck,
  canPrestigeDictationGameProfile,
  createDefaultDictationGameProfile,
  prestigeDictationGameState,
  resetDictationGameProfile,
  type DictationGameCheckedResult,
  type DictationGameProfile,
  type DictationGameReward,
  type DictationGameState,
} from './profile';
import {
  applyDictationGameCommand,
  type DictationGameCommand,
} from './unlock';

/** Stable accumulator key; `null` covers the no-video placeholder. */
export function dictationGameCheckKey(
  videoId: string | null,
  segmentId: string,
): string {
  return `${videoId ?? DICTATION_NO_VIDEO_KEY}|${segmentId}`;
}

/** What is on disk: no profile yet means a fresh journey. */
export type DictationGameStored = {
  profile: DictationGameProfile | null;
  play: DictationGamePlay;
};

/** The slice of `RiffStorage` the store needs. */
export type DictationGameStorage = {
  getDictationGameState(): Promise<DictationGameStored>;
  /**
   * One serialized read-modify-write of both keys, written together. A null
   * return writes nothing.
   */
  updateDictationGame(
    update: (stored: DictationGameStored) => DictationGameState | null,
  ): Promise<void>;
  /** Called after any write of the game, from this page or another. */
  watchDictationGame(listener: () => void): () => void;
};

/** Best-effort persistence state of the latest change. */
export type DictationGameSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export type DictationGameSnapshot = {
  /** Null until the first read; the HUD stays hidden meanwhile. */
  profile: DictationGameProfile | null;
  play: DictationGamePlay | null;
  /** Last counted reward of this session. */
  reward: DictationGameReward | null;
  /** Page a counted check just opened; null once dismissed. */
  scripture: DictationGameScriptureId | null;
  /** Skill waiting for the next counted check; never stored. */
  armedSkill: DictationGameSkill | null;
  saveStatus: DictationGameSaveStatus;
};

export type DictationGameStore = {
  getSnapshot(): DictationGameSnapshot;
  subscribe(listener: () => void): () => void;
  /** Read the stored game; a failed read leaves the store as it was. */
  load(): Promise<void>;
  /** Follow writes by other panels. Returns the unsubscribe. */
  watch(): () => void;
  /**
   * One checked sentence; a repeat or an ungraded one is ignored. `sentence`
   * comes back on the reward.
   */
  check(
    videoId: string | null,
    segmentId: string,
    result: DictationGameCheckedResult,
    sentence?: string,
  ): void;
  /** A hidden command (`RIFFECHO_PERFECT`, `_BOSS`, `_QUYEN`). */
  command(action: DictationGameCommand['action']): void;
  /** Arm one skill (null disarms); ignored without enough rage. */
  arm(skill: DictationGameSkill | null): void;
  dismissScripture(): void;
  /** Thỉnh Kinh. True once the new run is saved. */
  prestige(): Promise<boolean>;
  /** Xoá hành trình. True once the wipe is saved. */
  reset(): Promise<boolean>;
};

type Operation = {
  /** Null when there is nothing to change. `reward: null` clears it. */
  apply(state: DictationGameState): {
    state: DictationGameState;
    reward: DictationGameReward | null;
  } | null;
  /**
   * Xoá hành trình and Thỉnh Kinh: the learner is told when the write fails,
   * so it is dropped, never replayed by a later check.
   */
  once?: boolean;
  settle?: (saved: boolean) => void;
};

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

export function createDictationGameStore({
  storage,
  now = Date.now,
}: {
  storage: DictationGameStorage;
  now?: () => number;
}): DictationGameStore {
  let snapshot: DictationGameSnapshot = {
    profile: null,
    play: null,
    reward: null,
    scripture: null,
    armedSkill: null,
    saveStatus: 'idle',
  };
  const listeners = new Set<() => void>();
  let counted = new Set<string>();
  // Pages the learner closed: a replayed write must not open them again.
  const dismissed = new Set<DictationGameScriptureId>();
  let pending: Operation[] = [];
  let chain: Promise<void> = Promise.resolve();

  function publish(patch: Partial<DictationGameSnapshot>): void {
    const next = { ...snapshot, ...patch };
    // An unchanged half keeps its instance, so a re-read renders nothing.
    if (same(next.profile, snapshot.profile)) next.profile = snapshot.profile;
    if (same(next.play, snapshot.play)) next.play = snapshot.play;
    // No skill stays armed once the rage, from any panel, no longer covers it.
    if (
      next.armedSkill !== null &&
      (next.play?.rage ?? 0) < DICTATION_GAME_SKILL_COSTS[next.armedSkill]
    ) {
      next.armedSkill = null;
    }
    const keys = Object.keys(next) as (keyof DictationGameSnapshot)[];
    if (keys.every((key) => next[key] === snapshot[key])) return;
    snapshot = next;
    for (const listener of listeners) listener();
  }

  async function read(): Promise<void> {
    // Queued operations are newer than anything on disk; their own write
    // publishes the result.
    if (pending.length > 0) return;
    try {
      const stored = await storage.getDictationGameState();
      publish({
        profile: stored.profile ?? createDefaultDictationGameProfile(0),
        play: stored.play,
      });
    } catch {
      // Keep what is shown; the next load or write reads again.
    }
  }

  /** What a batch of operations did to the stored game. */
  type Outcome = {
    state: DictationGameState;
    reward: DictationGameReward | null | undefined;
    scripture: DictationGameScriptureId | null | undefined;
    applied: number;
  };

  async function flush(): Promise<void> {
    const operations = [...pending];
    if (operations.length === 0) return;
    let done: Outcome | null = null;
    // The same, short of a one-shot: all that may be shown if the write fails.
    let kept: Outcome | null = null;
    const applied = new Set<Operation>();
    let saved = true;
    try {
      await storage.updateDictationGame((stored) => {
        const next: Outcome = {
          state: {
            profile: stored.profile ?? createDefaultDictationGameProfile(now()),
            play: stored.play,
          },
          reward: undefined,
          scripture: undefined,
          applied: 0,
        };
        for (const operation of operations) {
          if (operation.once) kept ??= { ...next };
          const outcome = operation.apply(next.state);
          if (outcome === null) continue;
          applied.add(operation);
          next.applied += 1;
          next.state = outcome.state;
          next.reward = outcome.reward;
          const page = outcome.reward?.scriptureId ?? null;
          next.scripture =
            outcome.reward === null
              ? null
              : page !== null && !dismissed.has(page)
                ? page
                : next.scripture;
        }
        done = next;
        return next.applied > 0 ? next.state : null;
      });
    } catch {
      saved = false;
    }
    pending = pending.filter(
      (operation) =>
        !operations.includes(operation) || (!saved && !operation.once),
    );
    // A failed write still shows what was earned; it is queued, not lost.
    const shown = (saved ? done : (kept ?? done)) as Outcome | null;
    const show = shown !== null && (saved || kept === null || shown.applied > 0);
    publish({
      ...(show ? shown.state : {}),
      ...(show && shown.reward !== undefined ? { reward: shown.reward } : {}),
      ...(show && shown.scripture !== undefined
        ? { scripture: shown.scripture }
        : {}),
      saveStatus: saved ? 'saved' : 'error',
    });
    for (const operation of operations) {
      operation.settle?.(saved && applied.has(operation));
    }
  }

  function enqueue(operation: Operation): void {
    pending.push(operation);
    publish({ saveStatus: 'saving' });
    chain = chain.then(flush);
  }

  const settled = (operation: Operation) =>
    new Promise<boolean>((resolve) => {
      enqueue({ ...operation, settle: resolve });
    });

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    load() {
      chain = chain.then(read);
      return chain;
    },
    watch() {
      return storage.watchDictationGame(() => {
        if (snapshot.profile !== null) chain = chain.then(read);
      });
    },
    check(videoId, segmentId, result, sentence) {
      const key = dictationGameCheckKey(videoId, segmentId);
      // Nothing graded (a sentence of fillers) is not a check.
      if (result.total === 0 || counted.has(key)) return;
      counted.add(key);
      const skill = snapshot.armedSkill;
      const at = now();
      publish({ armedSkill: null });
      enqueue({
        apply(state) {
          const { reward, ...next } = applyDictationGameCheck(state, result, {
            now: at,
            skill,
          });
          return { state: next, reward: { ...reward, sentence } };
        },
      });
    },
    command(action) {
      // The first apply pins the RIFFECHO_QUYEN target for any retry.
      let command: DictationGameCommand =
        action === 'volume' ? { action, targetRuns: null } : { action };
      enqueue({
        apply(state) {
          const outcome = applyDictationGameCommand(state, command, now());
          command = outcome.command;
          return outcome.state === state
            ? null
            : { state: outcome.state, reward: null };
        },
      });
    },
    arm(skill) {
      if (
        skill !== null &&
        (snapshot.play?.rage ?? 0) < DICTATION_GAME_SKILL_COSTS[skill]
      ) {
        return;
      }
      publish({ armedSkill: skill });
    },
    dismissScripture() {
      if (snapshot.scripture !== null) dismissed.add(snapshot.scripture);
      publish({ scripture: null });
    },
    prestige() {
      return settled({
        once: true,
        apply(state) {
          return canPrestigeDictationGameProfile(state.profile)
            ? { state: prestigeDictationGameState(state, now()), reward: null }
            : null;
        },
      });
    },
    reset() {
      // Checks made before the wipe must not land in the fresh journey.
      for (const operation of pending) operation.settle?.(false);
      pending = [];
      const before = counted;
      counted = new Set();
      publish({ armedSkill: null });
      return settled({
        once: true,
        apply() {
          return {
            state: {
              profile: resetDictationGameProfile(now()),
              play: createDefaultDictationGamePlay(),
            },
            reward: null,
          };
        },
      }).then((saved) => {
        // A wipe that failed leaves the journey, so also what it counted.
        if (saved) dismissed.clear();
        else counted = new Set([...before, ...counted]);
        return saved;
      });
    },
  };
}
