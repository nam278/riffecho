/**
 * Manual A/B session for Luyện on videos without captions (#175, spec
 * §6.9): the draft points, the current player clock and the
 * panel → training flow. Mobile scope note: unlike the extension's saved
 * loop marks, the draft is panel/app-session state only — it resets on
 * video change and is never persisted as a transcript. `Đặt A`/`Đặt B`
 * read the adapter clock at press time; the polled `currentTimeMs` only
 * drives the panel display.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { Segment } from '@riff/lib/messages';

import type { PlayerAdapter } from '@/platform/player';
import {
  defaultManualDraft,
  manualSegmentForDraft,
  setDraftPoint,
  type ManualDraft,
} from '@/state/manual-ab';

export type ManualAbView = {
  draft: ManualDraft;
  currentTimeMs: number;
  /** Valid hand-made practice segment (no target text), or null. */
  segment: Segment | null;
  panelOpen: boolean;
  training: boolean;
  setA: () => void;
  setB: () => void;
  nudge: (which: 'a' | 'b', deltaMs: number) => void;
  openPanel: () => void;
  startTraining: () => void;
  editRange: () => void;
};

const CLOCK_POLL_MS = 250;

export function useManualAbSession(
  adapter: PlayerAdapter | null,
  videoId: string,
  enabled: boolean,
): ManualAbView {
  const [draft, setDraft] = useState<ManualDraft>({ aMs: null, bMs: null });
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const [panelOpen, setPanelOpen] = useState(false);
  const [training, setTraining] = useState(false);
  const seededForRef = useRef<string | null>(null);

  // A different video starts clean: no draft, no panel, no training range.
  useEffect(() => {
    setDraft({ aMs: null, bMs: null });
    setCurrentTimeMs(0);
    setPanelOpen(false);
    setTraining(false);
    seededForRef.current = null;
  }, [videoId]);

  // Display clock for the panel only: while training/recording the panel
  // is unmounted, so polling would just re-render the card 4×/second.
  useEffect(() => {
    if (!enabled || adapter === null || !panelOpen) return;
    setCurrentTimeMs(adapter.getTimeMs());
    const timer = setInterval(() => {
      setCurrentTimeMs(adapter.getTimeMs());
    }, CLOCK_POLL_MS);
    return () => clearInterval(timer);
  }, [adapter, enabled, panelOpen]);

  const adapterRef = useRef<PlayerAdapter | null>(null);
  useEffect(() => {
    adapterRef.current = adapter;
  });

  const setPoint = useCallback((which: 'a' | 'b') => {
    const current = adapterRef.current;
    if (current === null) return;
    setDraft((previous) =>
      setDraftPoint(previous, which, current.getTimeMs(), current.getDurationMs()),
    );
  }, []);

  const setA = useCallback(() => setPoint('a'), [setPoint]);
  const setB = useCallback(() => setPoint('b'), [setPoint]);

  const nudge = useCallback((which: 'a' | 'b', deltaMs: number) => {
    const current = adapterRef.current;
    const durationMs = current?.getDurationMs() ?? 0;
    setDraft((previous) => {
      const point = which === 'a' ? previous.aMs : previous.bMs;
      if (point === null) return previous;
      return setDraftPoint(previous, which, point + deltaMs, durationMs);
    });
  }, []);

  const openPanel = useCallback(() => {
    setPanelOpen(true);
    setTraining(false);
    // First open on this video: seed a 5s draft at the playhead, like the
    // extension's first manual range. Later opens keep the edited draft.
    if (adapterRef.current !== null && seededForRef.current !== videoId) {
      seededForRef.current = videoId;
      const adapter = adapterRef.current;
      setDraft((previous) =>
        previous.aMs === null && previous.bMs === null
          ? defaultManualDraft(adapter.getTimeMs(), adapter.getDurationMs())
          : previous,
      );
    }
  }, [videoId]);

  const segment = useMemo(() => manualSegmentForDraft(draft), [draft]);

  const startTraining = useCallback(() => {
    if (segment === null) return;
    setTraining(true);
    setPanelOpen(false);
  }, [segment]);

  const editRange = useCallback(() => {
    setTraining(false);
    setPanelOpen(true);
  }, []);

  return {
    draft,
    currentTimeMs,
    segment,
    panelOpen,
    training,
    setA,
    setB,
    nudge,
    openPanel,
    startTraining,
    editRange,
  };
}
