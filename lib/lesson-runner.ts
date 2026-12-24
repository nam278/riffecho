/**
 * The life of the lesson on screen (#261), shared by both apps: the stored
 * lesson of the video, and one AI request at a time that only ever lands on the
 * video it was asked for. Storage, config and the AI call are injected; a view
 * reads it with `useSyncExternalStore(runner.subscribe, runner.getState)`.
 */
import {
  AiError,
  aiFailureKind,
  type AiCompleteInput,
  type AiCompletion,
  type AiFailureKind,
  type AiLessonConfig,
  type AiProvider,
} from './ai';
import {
  canAddToLesson,
  extendLesson,
  lessonMessages,
  lessonParts,
  readLessonAnswer,
  sameLesson,
  startLesson,
  type Lesson,
  type LessonSentence,
} from './lesson';
import type { RiffStorage } from './storage';

export type LessonSource = {
  videoId: string;
  title: string | null;
  channel: string | null;
  /** Null without captions, or until they arrive. */
  segments: readonly LessonSentence[] | null;
};

export type LessonFailure =
  | AiFailureKind
  /** The reply was not the JSON asked for. */
  | 'unreadable'
  /** The reply was cut at the provider's length limit. */
  | 'truncated'
  /** No sentence of the reply is in the video. */
  | 'no-phrases'
  /** The stored lesson could not be read, so nothing may be written over it. */
  | 'read-failed'
  | 'remove-failed';

export type LessonState = {
  videoId: string | null;
  status: 'idle' | 'loading' | 'ready' | 'error';
  /** The stored lesson is being read or removed; requests wait. */
  restoring: boolean;
  /** Stays through a request and a failure. */
  lesson: Lesson | null;
  error: LessonFailure | null;
  /**
   * What the last **Thêm câu** appended to the lists; both zero = this part had
   * nothing new. Null otherwise.
   */
  added: { phrases: number; grammar: number } | null;
  canAddMore: boolean;
  /** The lesson on screen could not be stored. */
  unsaved: boolean;
};

export type LessonRunnerDeps = {
  storage: Pick<
    RiffStorage,
    'getVideo' | 'getLesson' | 'touchLesson' | 'putLesson' | 'removeLesson'
  >;
  /** The lesson config; null when lessons are not set up. */
  config: (signal: AbortSignal) => Promise<AiLessonConfig | null>;
  complete: (
    provider: AiProvider,
    input: AiCompleteInput,
  ) => Promise<AiCompletion>;
};

export type LessonRunner = {
  getState: () => LessonState;
  subscribe: (listener: () => void) => () => void;
  /**
   * The video on screen. Another video aborts the request and reads that
   * video's lesson; the same one only refreshes title and sentences.
   */
  setSource: (source: LessonSource | null) => void;
  /** **Tạo bài học**, and **Tạo lại**: replaces the held one on success only. */
  create: () => void;
  /** **Thêm câu**. */
  more: () => void;
  /** **Dừng**. */
  stop: () => void;
  /** **Xoá bài học**. */
  remove: () => void;
  /** **Thử lại**: what failed last. */
  retry: () => void;
  /** The stored lesson was written or removed by another window. */
  sync: () => void;
  /** The panel closes. */
  dispose: () => void;
};

const emptyState = (videoId: string | null): LessonState => ({
  videoId,
  status: 'idle',
  restoring: false,
  lesson: null,
  error: null,
  added: null,
  canAddMore: false,
  unsaved: false,
});

export function createLessonRunner(deps: LessonRunnerDeps): LessonRunner {
  let source: LessonSource | null = null;
  let state = emptyState(null);
  /** The running request; anything it brings after it left here is dropped. */
  let active: AbortController | null = null;
  /** Bumped per video, so a late storage read cannot land on another one. */
  let visit = 0;
  /** What `retry` runs while an error shows. */
  let failed = () => {};
  const listeners = new Set<() => void>();

  const canAdd = (lesson: Lesson | null) =>
    lesson !== null &&
    canAddToLesson(lesson, lessonParts(source?.segments ?? []).length);

  function set(patch: Partial<LessonState>): void {
    const next = { ...state, ...patch };
    next.canAddMore = canAdd(next.lesson);
    state = next;
    for (const listener of listeners) listener();
  }

  function abort(): void {
    active?.abort();
    active = null;
  }

  /** The video changed: nothing of the last one stays. */
  function leave(next: LessonSource | null): void {
    abort();
    visit += 1;
    source = next;
    state = emptyState(next?.videoId ?? null);
    set({ restoring: next !== null });
  }

  function fail(error: LessonFailure, again: () => void): void {
    active = null;
    failed = again;
    set({ restoring: false, status: 'error', error });
  }

  function restore(videoId: string): void {
    const at = visit;
    set({ restoring: true, status: 'idle', error: null });
    deps.storage.getLesson(videoId).then(
      (lesson) => {
        if (at !== visit) return;
        set({
          restoring: false,
          lesson,
          status: lesson === null ? 'idle' : 'ready',
        });
        // Best effort: it only orders which lessons are dropped first.
        if (lesson !== null) {
          deps.storage.touchLesson(videoId).catch(() => {});
        }
      },
      () => {
        if (at === visit) fail('read-failed', () => restore(videoId));
      },
    );
  }

  function setSource(next: LessonSource | null): void {
    if (next?.videoId === source?.videoId) {
      source = next;
      // Only this follows from the sentences. A caller may hand in a new list
      // of the same ones on every render.
      if (canAdd(state.lesson) !== state.canAddMore) set({});
      return;
    }
    leave(next);
    if (next !== null) restore(next.videoId);
  }

  async function save(videoId: string, lesson: Lesson): Promise<void> {
    try {
      await deps.storage.putLesson(videoId, lesson);
    } catch {
      if (state.lesson === lesson) set({ unsaved: true });
    }
  }

  /** Whether the video is in storage; false when that cannot be read. */
  const storedVideo = (videoId: string) =>
    deps.storage.getVideo(videoId).then(
      (video) => video !== null,
      () => false,
    );

  async function request(
    asked: LessonSource,
    parts: LessonSentence[][],
    more: boolean,
    controller: AbortController,
  ): Promise<void> {
    const { videoId } = asked;
    const again = () => run(more);
    /** Deleted meanwhile: it does not come back. */
    const gone = () => {
      active = null;
      set(emptyState(videoId));
    };
    let held = state.lesson;
    // A stored lesson that is no longer there was deleted.
    const stored = held !== null && !state.unsaved;
    try {
      if (more) {
        let now: Lesson | null;
        try {
          now = await deps.storage.getLesson(videoId);
        } catch {
          if (active === controller) fail('read-failed', again);
          return;
        }
        if (active !== controller) return;
        if (stored) {
          if (now === null) return gone();
          if (!sameLesson(now, held)) set({ lesson: now });
          held = now;
        }
        if (!canAddToLesson(held!, parts.length)) {
          active = null;
          set({ status: 'ready' });
          return;
        }
      }
      const hadVideo = await storedVideo(videoId);
      const config = await deps.config(controller.signal);
      if (active !== controller) return;
      if (config === null) throw new AiError('not-configured');
      const index = more ? held!.nextPart % parts.length : 0;
      const part = parts[index]!;
      const completion = await deps.complete(config.provider, {
        apiKey: config.apiKey,
        model: config.model,
        effort: config.effort,
        sessionId: config.sessionId,
        signal: controller.signal,
        messages: lessonMessages({
          title: asked.title,
          channel: asked.channel,
          part,
          held: more ? held : null,
        }),
      });
      if (active !== controller) return;

      const cut = completion.truncated === true;
      const answer = readLessonAnswer(completion.text);
      if (answer === null) {
        return fail(cut ? 'truncated' : 'unreadable', again);
      }

      // Another window may have written meanwhile. `undefined`: unreadable,
      // so nothing is written over it.
      const latest = await deps.storage
        .getLesson(videoId)
        .catch(() => undefined);
      const removed = hadVideo && !(await storedVideo(videoId));
      if (active !== controller) return;
      if (removed || (stored && latest === null)) return gone();

      const label = `${config.providerLabel} · ${config.model.name}`;
      let lesson: Lesson;
      let added: LessonState['added'] = null;
      if (!more) {
        const made = startLesson(answer, part, parts.length, label);
        if (made === null) {
          return fail(cut ? 'truncated' : 'no-phrases', again);
        }
        lesson = made;
      } else {
        const onto = stored && latest ? latest : held!;
        const grown = extendLesson(onto, answer, parts, label, index);
        if (
          grown === null ||
          (cut && grown.added.phrases + grown.added.grammar === 0)
        ) {
          return fail(cut ? 'truncated' : 'no-phrases', again);
        }
        ({ lesson, added } = grown);
      }
      active = null;
      set({
        status: 'ready',
        lesson,
        added,
        unsaved: latest === undefined,
      });
      if (latest !== undefined) await save(videoId, lesson);
    } catch (error) {
      if (active === controller) fail(aiFailureKind(error), again);
    }
  }

  function run(more: boolean): void {
    if (source === null || active !== null || state.restoring) return;
    // What could not be read is not written over.
    if (state.error === 'read-failed' && state.lesson === null) return;
    const parts = lessonParts(source.segments ?? []);
    if (parts.length === 0 || (more && !state.canAddMore)) return;
    active = new AbortController();
    set({ status: 'loading', error: null, added: null });
    void request(source, parts, more, active);
  }

  function remove(): void {
    const videoId = source?.videoId;
    if (videoId === undefined || state.restoring) return;
    abort();
    const at = visit;
    set({
      restoring: true,
      status: state.lesson === null ? 'idle' : 'ready',
      error: null,
      added: null,
    });
    deps.storage.removeLesson(videoId).then(
      () => {
        if (at === visit) set(emptyState(videoId));
      },
      () => {
        if (at === visit) fail('remove-failed', remove);
      },
    );
  }

  function sync(): void {
    const videoId = source?.videoId;
    if (videoId === undefined || state.restoring) return;
    const at = visit;
    deps.storage.getLesson(videoId).then(
      (lesson) => {
        if (at !== visit || state.restoring) return;
        if (lesson === null) {
          if (state.lesson === null || state.unsaved) return;
          abort();
          set(emptyState(videoId));
          return;
        }
        if (sameLesson(lesson, state.lesson)) return;
        set({
          lesson,
          status: active === null ? 'ready' : 'loading',
          error: null,
          added: null,
          unsaved: false,
        });
      },
      () => {
        // Keep what is shown; a request reads again before it writes.
      },
    );
  }

  return {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setSource,
    create: () => run(false),
    more: () => run(true),
    stop: () => {
      if (active === null) return;
      abort();
      set({ status: state.lesson === null ? 'idle' : 'ready' });
    },
    remove,
    retry: () => {
      if (state.status === 'error') failed();
    },
    sync,
    dispose: () => leave(null),
  };
}
