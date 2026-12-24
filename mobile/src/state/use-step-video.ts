/**
 * Going to another video on the learner's tap (mobile spec §6.3): a step of
 * the bar under the video, or a row of its sheet. One change at a time; it is
 * dropped by `cancel`, when the video changes by itself or the Player is left.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import type { RiffStorage } from '@riff/lib/storage';

import {
  openNext,
  type AutoNextSession,
  type NextVideo,
} from '@/state/next-video';
import { findStep, type Step } from '@/state/step-video';
import type { VideoSource } from '@/state/video-source';

const FAILED_COPY: Record<Step | 'open', string> = {
  previous: 'Chưa tải được video trước. Bấm lại để thử.',
  next: 'Chưa tải được video kế. Bấm lại để thử.',
  open: 'Chưa mở được video này. Bấm lại để thử.',
};

const UNPLAYABLE_COPY = 'Video đó không phát được trong app.';

/** What the last tap found, said about the video it was made on. */
type Outcome = {
  videoId: string;
  failed: string | null;
  /** Ways that turned out to have no video. */
  ended: Step[];
};

export function useStepVideo(input: {
  session: AutoNextSession;
  storage: RiffStorage;
  videoId: string;
  source: VideoSource | undefined;
  /** At the tap, before anything is read. */
  onStart: () => void;
  /** `busy`, told in the same render to whoever is above this hook. */
  onBusy: (busy: boolean) => void;
  /** Saves the current place and stops what runs on the current video. */
  beforeSwitch: () => Promise<void>;
  /** `captioned` false: the new video has no sentences. */
  onSwitch: (
    videoId: string,
    source: VideoSource | undefined,
    captioned: boolean,
  ) => void;
}) {
  const latest = useRef(input);
  latest.current = input;
  const runRef = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState<Step | 'open' | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const { videoId } = input;

  /** A change still on its way is not to happen. */
  const cancel = useCallback(() => {
    runRef.current?.abort();
    runRef.current = null;
    setBusy(null);
    latest.current.onBusy(false);
  }, []);
  useEffect(() => cancel, [cancel, videoId]);

  const run = async (
    way: Step | 'open',
    find: (signal: AbortSignal) => Promise<NextVideo | null>,
  ) => {
    // A second tap on a step while one runs does nothing.
    if (runRef.current !== null) return;
    const abort = new AbortController();
    runRef.current = abort;
    latest.current.onStart();
    const { signal } = abort;
    const from = latest.current.videoId;
    const found = (failed: string | null, ended?: Step) =>
      setOutcome((now) => ({
        videoId: from,
        failed,
        ended: [
          ...(now?.videoId === from ? now.ended : []),
          ...(ended ? [ended] : []),
        ],
      }));
    setBusy(way);
    latest.current.onBusy(true);
    found(null);
    try {
      const next = await find(signal);
      if (signal.aborted) return;
      if (next === null) {
        if (way !== 'open') found(null, way);
        return;
      }
      await latest.current.beforeSwitch();
      if (signal.aborted) return;
      const { storage, session } = latest.current;
      const id = next.video.videoId;
      if ((await openNext(storage, next, signal)) === 'unplayable') {
        if (signal.aborted) return;
        // The next tap goes past it.
        session.refused.add(id);
        session.queue.remove(id);
        found(UNPLAYABLE_COPY);
        return;
      }
      const captioned = (await storage.getVideo(id)) !== null;
      if (signal.aborted) return;
      latest.current.onSwitch(id, next.source, captioned);
    } catch {
      if (!signal.aborted) found(FAILED_COPY[way]);
    } finally {
      if (runRef.current === abort) {
        runRef.current = null;
        setBusy(null);
        latest.current.onBusy(false);
      }
    }
  };

  const shown = outcome?.videoId === videoId ? outcome : null;
  return {
    busy,
    cancel,
    /** True from the tap until the change is done. */
    running: () => runRef.current !== null,
    failed: shown?.failed ?? null,
    ended: shown?.ended ?? [],
    step: (way: Step) =>
      void run(way, (signal) => {
        const { session, videoId: at, source } = latest.current;
        return findStep(session, { videoId: at, source }, way, signal);
      }),
    /** A video picked from the sheet: it wins over a change still running. */
    open: (next: NextVideo) => {
      cancel();
      void run('open', async () => next);
    },
  };
}
