/**
 * Nghe chép session state: loads the persisted session (or starts fresh at
 * the resume segment), saves through a serialized write chain (debounced per
 * change, flushed on mode change / background / unmount), and wraps the pure
 * `lib/dictation` operations. Hidden-command phrases (#179, extension
 * parity): a bypass phrase diffs against the original text (always a
 * perfect result) and the action rides along to the game layer in the
 * checked event — `sentence` counts normally, the three global commands
 * apply only their journey patch there.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  checkDictation,
  dictationBypassAction,
  dictationCurrentIndex,
  dictationDraft,
  dictationEntry,
  dictationSummary,
  hasDictationGapElsewhere,
  isDictationComplete,
  moveDictation,
  reconcileDictationSession,
  retryDictationSegment,
  revealDictationSegment,
  selectDictationSegment,
  setDictationDraft,
  setDictationRate,
  skipDictationSegment,
  toFirstUnanswered,
  type DictationBypassAction,
  type DictationEntry,
  type DictationRate,
  type DictationResult,
  type DictationSession,
  type DictationSummary,
} from '@riff/lib/dictation';
import type { Segment } from '@riff/lib/messages';
import type { RiffStorage } from '@riff/lib/storage';

import {
  loadStoredDictationSession,
  persistDictationSession,
  resolveDictationSession,
  saveActiveSegment,
} from '@/state/library';

const SAVE_DEBOUNCE_MS = 250;

export type DictationSessionView = {
  loaded: boolean;
  session: DictationSession | null;
  currentIndex: number;
  segment: Segment | null;
  entry: DictationEntry | null;
  draft: string;
  summary: DictationSummary | null;
  complete: boolean;
  /** A sentence other than the current one is still unanswered. */
  gapElsewhere: boolean;
  setDraft: (text: string) => void;
  check: () => void;
  reveal: () => void;
  retry: () => void;
  skip: () => void;
  previous: () => void;
  next: () => void;
  /** Jump to a sentence from the queue list; cursor only, no auto-play. */
  select: (segmentId: string) => void;
  setRate: (rate: DictationRate) => void;
  restart: () => void;
  /** Persist the current session snapshot now (background flush). */
  flush: () => void;
};

/** One explicit Nghe chép check, reported to the game layer (#174/#179). */
export type DictationCheckedEvent = {
  videoId: string;
  segment: Segment;
  result: DictationResult;
  /** Hidden bypass phrase kind, when the typed answer was one (#179). */
  bypassAction?: DictationBypassAction | null;
};

export type DictationSessionOptions = {
  /** Fired once per successful check (never on reveal/retry/skip). */
  onChecked?: (event: DictationCheckedEvent) => void;
};

export function useDictationSession(
  storage: RiffStorage,
  videoId: string,
  segments: readonly Segment[],
  preferredSegmentId: string | null,
  enabled: boolean,
  options?: DictationSessionOptions,
): DictationSessionView {
  const [session, setSession] = useState<DictationSession | null>(null);
  const [loaded, setLoaded] = useState(false);
  const loadedForRef = useRef<string | null>(null);
  /** The sentences the loaded session was fitted to. */
  const fittedToRef = useRef<readonly Segment[] | null>(null);
  const sessionRef = useRef<DictationSession | null>(null);
  const videoIdRef = useRef(videoId);
  // Latest game listener via ref so check() stays stable across renders.
  const onCheckedRef = useRef(options?.onChecked);
  useEffect(() => {
    sessionRef.current = session;
    videoIdRef.current = videoId;
    onCheckedRef.current = options?.onChecked;
  });

  // Serialized write chain: a slow save can never overwrite a newer one.
  const writeChainRef = useRef<Promise<void>>(Promise.resolve());
  const enqueueSave = useCallback(
    (targetVideoId: string, snapshot: DictationSession) => {
      writeChainRef.current = writeChainRef.current
        .then(() => persistDictationSession(targetVideoId, snapshot))
        .catch(() => undefined);
    },
    [],
  );
  const flushSave = useCallback(() => {
    const latest = sessionRef.current;
    if (latest !== null) enqueueSave(videoIdRef.current, latest);
  }, [enqueueSave]);

  // Load once per video when segments exist (stored session wins; otherwise
  // fresh at the resume segment, tolerance synced from global settings).
  // loadedForRef is set ONLY after a successful resolve, so a load cancelled
  // mid-flight (mode toggle, preferred-segment change) retries on re-run
  // instead of stranding the card on "Đang tải…".
  useEffect(() => {
    if (!enabled || segments.length === 0) return;
    if (loadedForRef.current === videoId) {
      // Same video, new sentences (a stored copy, then a fresh fetch): fit the
      // session in memory to them, as a stored one is when it loads.
      if (fittedToRef.current !== segments) {
        fittedToRef.current = segments;
        setSession((previous) =>
          previous === null
            ? previous
            : reconcileDictationSession(previous, segments),
        );
      }
      return;
    }
    let cancelled = false;
    void (async () => {
      const [stored, index] = await Promise.all([
        loadStoredDictationSession(videoId),
        storage.getIndex().catch(() => null),
      ]);
      if (cancelled) return;
      loadedForRef.current = videoId;
      fittedToRef.current = segments;
      setSession(
        resolveDictationSession(
          segments,
          stored,
          preferredSegmentId,
          index?.settings.dictationIgnoreEdgeExtras ?? true,
        ),
      );
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, preferredSegmentId, segments, storage, videoId]);

  // Reset the session when the video changes underneath the same screen.
  useEffect(() => {
    if (loadedForRef.current !== null && loadedForRef.current !== videoId) {
      loadedForRef.current = null;
      setSession(null);
      setLoaded(false);
    }
  }, [videoId]);

  // Debounced save per change; cleanup only cancels the pending timer (the
  // flush points below own immediate writes).
  useEffect(() => {
    if (!loaded || session === null) return;
    if (loadedForRef.current !== videoId) return;
    const timer = setTimeout(() => {
      enqueueSave(videoId, session);
    }, SAVE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [enqueueSave, loaded, session, videoId]);

  // Flush when leaving dictation mode.
  const wasEnabledRef = useRef(enabled);
  useEffect(() => {
    const was = wasEnabledRef.current;
    wasEnabledRef.current = enabled;
    if (was && !enabled) flushSave();
  }, [enabled, flushSave]);

  // Flush on unmount / video change (cleanup captures the outgoing video id;
  // sessionRef still holds that video's latest session at cleanup time).
  useEffect(() => {
    const outgoingVideoId = videoId;
    return () => {
      const latest = sessionRef.current;
      if (latest !== null) enqueueSave(outgoingVideoId, latest);
    };
  }, [enqueueSave, videoId]);

  // Flush when the app backgrounds so a kill loses at most the debounce tail.
  useEffect(() => {
    const onVisibility = () => {
      if (typeof document !== 'undefined' && document.hidden) flushSave();
    };
    const onPageHide = () => flushSave();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [flushSave]);

  // Shared resume segment (Home "Câu X") follows the dictation queue.
  const currentSegmentId = session?.currentSegmentId ?? null;
  useEffect(() => {
    if (!enabled || !loaded || currentSegmentId === null) return;
    // A render behind a change of video, this is still the last one's sentence.
    if (loadedForRef.current !== videoId) return;
    void saveActiveSegment(storage, videoId, currentSegmentId).catch(
      () => undefined,
    );
  }, [currentSegmentId, enabled, loaded, storage, videoId]);

  const withCurrent = useCallback(
    (fn: (current: DictationSession) => DictationSession) => {
      setSession((previous) => (previous === null ? previous : fn(previous)));
    },
    [],
  );

  const currentIndex = useMemo(
    () => dictationCurrentIndex(session, segments),
    [session, segments],
  );
  const segment = currentIndex >= 0 ? (segments[currentIndex] ?? null) : null;
  const entry = useMemo(
    () =>
      session !== null && segment !== null
        ? dictationEntry(session, segment.id)
        : null,
    [session, segment],
  );
  const draft = useMemo(
    () =>
      session !== null && segment !== null
        ? dictationDraft(session, segment.id)
        : '',
    [session, segment],
  );
  const summary = useMemo(
    () => (session !== null ? dictationSummary(session, segments) : null),
    [session, segments],
  );
  const complete = useMemo(
    () => session !== null && isDictationComplete(session, segments),
    [session, segments],
  );

  const gapElsewhere = useMemo(
    () =>
      session !== null &&
      hasDictationGapElsewhere(session, segments, currentIndex),
    [currentIndex, segments, session],
  );

  const setDraft = useCallback(
    (text: string) => {
      if (segment === null) return;
      const target = segment;
      withCurrent((current) => setDictationDraft(current, target.id, text));
    },
    [segment, withCurrent],
  );

  const check = useCallback(() => {
    const target = segment;
    const current = sessionRef.current;
    if (target === null || current === null) return;
    // Revealed answers stay locked until Thử lại (lib rule).
    if (current.entries[target.id]?.status === 'revealed') return;
    const typed = dictationDraft(current, target.id);
    // Hidden bypass phrases (#179): diffed against the original text, so
    // the result is always perfect; the action rides to the game layer,
    // which owns the command patches (the sentence itself never pays
    // twice — commands are patch-only there).
    const bypassAction = dictationBypassAction(typed);
    const result = checkDictation(
      target.text,
      bypassAction !== null ? target.text : typed,
      { ignoreEdgeExtras: current.ignoreEdgeExtras },
    );
    if (result === null) return;
    setSession({
      ...current,
      entries: {
        ...current.entries,
        [target.id]: { status: 'checked' as const, typed, result },
      },
      drafts: { ...current.drafts, [target.id]: typed },
    });
    onCheckedRef.current?.({
      videoId: videoIdRef.current,
      segment: target,
      result,
      bypassAction,
    });
  }, [segment]);

  const reveal = useCallback(() => {
    if (segment === null) return;
    const target = segment;
    withCurrent((current) =>
      revealDictationSegment(
        current,
        target.id,
        target.text,
        dictationDraft(current, target.id),
      ),
    );
  }, [segment, withCurrent]);

  const retry = useCallback(() => {
    if (segment === null) return;
    const id = segment.id;
    withCurrent((current) => retryDictationSegment(current, id));
  }, [segment, withCurrent]);

  const skip = useCallback(() => {
    withCurrent((current) => {
      const skipped = skipDictationSegment(current, segments);
      return dictationCurrentIndex(current, segments) === segments.length - 1
        ? toFirstUnanswered(skipped, segments)
        : skipped;
    });
  }, [segments, withCurrent]);

  const previous = useCallback(() => {
    withCurrent((current) => moveDictation(current, segments, -1));
  }, [segments, withCurrent]);

  const next = useCallback(() => {
    withCurrent((current) => {
      const moved = moveDictation(current, segments, 1);
      // `moveDictation` keeps the same session at the last sentence.
      return moved === current ? toFirstUnanswered(current, segments) : moved;
    });
  }, [segments, withCurrent]);

  const select = useCallback(
    (segmentId: string) => {
      withCurrent((current) =>
        selectDictationSegment(current, segmentId, segments),
      );
    },
    [segments, withCurrent],
  );

  const setRate = useCallback(
    (rate: DictationRate) => {
      withCurrent((current) => setDictationRate(current, rate));
    },
    [withCurrent],
  );

  const restart = useCallback(() => {
    if (segments.length === 0) return;
    const first = segments[0]!;
    withCurrent((current) =>
      resolveDictationSession(
        segments,
        null,
        first.id,
        current.ignoreEdgeExtras,
      ),
    );
  }, [segments, withCurrent]);

  return {
    loaded,
    session,
    currentIndex,
    segment,
    entry,
    draft,
    summary,
    complete,
    gapElsewhere,
    setDraft,
    check,
    reveal,
    retry,
    skip,
    previous,
    next,
    select,
    setRate,
    restart,
    flush: flushSave,
  };
}
