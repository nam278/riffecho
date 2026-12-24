/**
 * Luyện cursor (mobile spec §6.5): which sentence the one-sentence card is
 * on. Entry follows the shared resume segment (the sentence just watched,
 * else the stored resume — same rule as Nghe chép); navigation only moves
 * the cursor and saves the shared resume segment, never auto-plays and
 * never commits a check. Takes/transcripts are per-sentence memory owned
 * by the recorder/transcript hooks, reset by the screen on segment change.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import type { Segment } from '@riff/lib/messages';
import type { RiffStorage } from '@riff/lib/storage';

import { saveActiveSegment } from '@/state/library';

export type LuyenSessionView = {
  loaded: boolean;
  currentIndex: number;
  segment: Segment | null;
  /** Luyện's own sample speed; Nghe chép keeps another in its session. */
  rate: number;
  setRate: (rate: number) => void;
  previous: () => void;
  next: () => void;
  skip: () => void;
  /** Jump to a sentence from the list; cursor only, never auto-plays. */
  select: (index: number) => void;
};

export function useLuyenSession(
  storage: RiffStorage,
  videoId: string,
  segments: readonly Segment[],
  preferredSegmentId: string | null,
  enabled: boolean,
): LuyenSessionView {
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [rate, setRate] = useState<number>(1);
  const initializedForRef = useRef<string | null>(null);

  // Initialize once per video from the preferred (watched/resume) segment.
  useEffect(() => {
    if (!enabled || segments.length === 0) return;
    if (initializedForRef.current === videoId) return;
    initializedForRef.current = videoId;
    const preferredIndex =
      preferredSegmentId === null
        ? -1
        : segments.findIndex((segment) => segment.id === preferredSegmentId);
    setIndex(preferredIndex >= 0 ? preferredIndex : 0);
    setLoaded(true);
  }, [enabled, preferredSegmentId, segments, videoId]);

  // A different video under the same screen resets the cursor.
  useEffect(() => {
    if (
      initializedForRef.current !== null &&
      initializedForRef.current !== videoId
    ) {
      initializedForRef.current = null;
      setIndex(0);
      setLoaded(false);
    }
  }, [videoId]);

  const clampedIndex =
    segments.length === 0 ? -1 : Math.min(Math.max(index, 0), segments.length - 1);
  const segment =
    clampedIndex >= 0 ? (segments[clampedIndex] ?? null) : null;

  // Shared resume segment (Home "Câu X") follows the Luyện cursor too.
  const segmentId = segment?.id ?? null;
  useEffect(() => {
    if (!enabled || !loaded || segmentId === null) return;
    void saveActiveSegment(storage, videoId, segmentId).catch(() => undefined);
  }, [enabled, loaded, segmentId, storage, videoId]);

  const previous = useCallback(() => {
    setIndex((current) => Math.max(0, current - 1));
  }, []);

  const next = useCallback(() => {
    setIndex((current) =>
      segments.length === 0
        ? current
        : Math.min(segments.length - 1, current + 1),
    );
  }, [segments.length]);

  // Bỏ qua = advance without recording/checking (no per-sentence record is
  // kept for Luyện, so skip and next differ only in intent).
  const skip = next;

  const select = useCallback(
    (targetIndex: number) => {
      if (segments.length === 0) return;
      // A sentence picked before Luyện was opened is where it opens.
      initializedForRef.current = videoId;
      setLoaded(true);
      setIndex(Math.min(segments.length - 1, Math.max(0, targetIndex)));
    },
    [segments.length, videoId],
  );

  return {
    loaded,
    currentIndex: clampedIndex,
    segment,
    rate,
    setRate,
    previous,
    next,
    skip,
    select,
  };
}
