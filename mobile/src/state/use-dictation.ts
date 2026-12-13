/**
 * Nghe chép session state: loads the persisted session (or starts fresh at
 * the resume segment), saves on change (debounced, flushed on unmount so a
 * kill resumes the right sentence), and wraps the pure `lib/dictation`
 * operations. Screens render; this hook owns the session lifecycle.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  checkDictationSegment,
  dictationCurrentIndex,
  dictationDraft,
  dictationEntry,
  dictationSummary,
  isDictationComplete,
  moveDictation,
  retryDictationSegment,
  revealDictationSegment,
  setDictationDraft,
  setDictationRate,
  skipDictationSegment,
  type DictationEntry,
  type DictationRate,
  type DictationSession,
  type DictationSummary,
} from '@riff/lib/dictation';
import type { Segment } from '@riff/lib/messages';
import type { RiffStorage } from '@riff/lib/storage';

import {
  loadDictationSession,
  resolveDictationSession,
  saveActiveSegment,
  saveDictationSession,
  type DictationStore,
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
  setDraft: (text: string) => void;
  check: () => void;
  reveal: () => void;
  retry: () => void;
  skip: () => void;
  previous: () => void;
  next: () => void;
  setRate: (rate: DictationRate) => void;
  restart: () => void;
};

export function useDictationSession(
  storage: RiffStorage,
  area: DictationStore,
  videoId: string,
  segments: readonly Segment[],
  preferredSegmentId: string | null,
  enabled: boolean,
): DictationSessionView {
  const [session, setSession] = useState<DictationSession | null>(null);
  const [loaded, setLoaded] = useState(false);
  const loadedForRef = useRef<string | null>(null);
  const sessionRef = useRef<DictationSession | null>(null);
  sessionRef.current = session;

  // Load once per video when segments exist (stored session wins; otherwise
  // fresh at the resume segment, tolerance synced from global settings).
  useEffect(() => {
    if (!enabled || segments.length === 0) return;
    if (loadedForRef.current === videoId) return;
    loadedForRef.current = videoId;
    let cancelled = false;
    void (async () => {
      const [stored, index] = await Promise.all([
        loadDictationSession(area, videoId),
        storage.getIndex().catch(() => null),
      ]);
      if (cancelled) return;
      const resolved = resolveDictationSession(
        segments,
        stored,
        preferredSegmentId,
        index?.settings.dictationIgnoreEdgeExtras ?? true,
      );
      setSession(resolved);
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [area, enabled, preferredSegmentId, segments, storage, videoId]);

  // Reset the session when the video changes underneath the same screen.
  useEffect(() => {
    if (loadedForRef.current !== null && loadedForRef.current !== videoId) {
      loadedForRef.current = null;
      setSession(null);
      setLoaded(false);
    }
  }, [videoId]);

  // Persist (debounced) + flush latest on unmount/video change.
  useEffect(() => {
    if (!loaded || session === null) return;
    const timer = setTimeout(() => {
      void saveDictationSession(area, videoId, session).catch(() => undefined);
    }, SAVE_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      const latest = sessionRef.current;
      if (latest !== null) {
        void saveDictationSession(area, videoId, latest).catch(() => undefined);
      }
    };
  }, [area, loaded, session, videoId]);

  // Shared resume segment (Home "Câu X") follows the dictation queue.
  const currentSegmentId = session?.currentSegmentId ?? null;
  useEffect(() => {
    if (!enabled || !loaded || currentSegmentId === null) return;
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

  const setDraft = useCallback(
    (text: string) => {
      if (segment === null) return;
      const target = segment;
      withCurrent((current) => setDictationDraft(current, target.id, text));
    },
    [segment, withCurrent],
  );

  const check = useCallback(() => {
    if (segment === null) return;
    const target = segment;
    withCurrent((current) =>
      checkDictationSegment(
        current,
        target.id,
        target.text,
        dictationDraft(current, target.id),
      ),
    );
  }, [segment, withCurrent]);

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
    withCurrent((current) => skipDictationSegment(current, segments));
  }, [segments, withCurrent]);

  const previous = useCallback(() => {
    withCurrent((current) => moveDictation(current, segments, -1));
  }, [segments, withCurrent]);

  const next = useCallback(() => {
    withCurrent((current) => moveDictation(current, segments, 1));
  }, [segments, withCurrent]);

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
    setDraft,
    check,
    reveal,
    retry,
    skip,
    previous,
    next,
    setRate,
    restart,
  };
}
