/**
 * Drill take playback owner (design spec §8.4, v1.33).
 *
 * Two commands:
 *   - `playTake` — the saved take alone, so the learner can hear their own
 *     voice without replaying the original.
 *   - `cancel` — stop the take audio and invalidate an in-flight run.
 *
 * The take uses a local <audio> element, so nothing auto-plays before the
 * learner presses Nghe giọng mình. The sample stays with `session.playRiff`;
 * `playTake` stops the video unconditionally first so the two never overlap.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { Take, TakePlaybackStage } from '../../../lib/recorder';

import { playbackDecision } from '../drill-playback-policy';

type UseDrillPlaybackOptions = {
  /** Stop the video unconditionally before a take-only playback. */
  stopRiff: () => Promise<void>;
};

export type DrillPlaybackController = {
  stage: TakePlaybackStage;
  running: boolean;
  error: string | null;
  playTake: (take: Take) => Promise<void>;
  cancel: () => void;
};

export function useDrillPlayback(
  options: UseDrillPlaybackOptions,
): DrillPlaybackController {
  const [stage, setStage] = useState<TakePlaybackStage>('idle');
  const [error, setError] = useState<string | null>(null);
  const optionsRef = useRef(options);
  const runIdRef = useRef(0);
  const runningRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  const cancel = useCallback(() => {
    runIdRef.current += 1;
    runningRef.current = false;
    audioRef.current?.pause();
    audioRef.current = null;
    setError(null);
    setStage('idle');
  }, []);

  useEffect(() => cancel, [cancel]);

  const playTakeAudio = useCallback(
    (runId: number, take: Take): Promise<boolean> => {
      return new Promise<boolean>((resolve) => {
        const audio = new Audio();
        audio.preload = 'auto';
        audio.src = take.url;
        audioRef.current = audio;

        let settled = false;
        let timer = 0;
        const finish = (ok: boolean) => {
          if (settled) {
            return;
          }
          settled = true;
          window.clearTimeout(timer);
          audio.onended = null;
          audio.onerror = null;
          audio.pause();
          if (audioRef.current === audio) {
            audioRef.current = null;
          }
          resolve(ok && runId === runIdRef.current);
        };

        audio.onended = () => finish(true);
        audio.onerror = () => finish(false);
        timer = window.setTimeout(
          () => finish(false),
          Math.max(5000, take.durationMs + 6000),
        );
        void audio.play().catch(() => finish(false));
      });
    },
    [],
  );

  const playTake = useCallback(
    async (take: Take) => {
      const decision = playbackDecision(runningRef.current ? 'take' : 'idle');
      if (decision === 'ignore') {
        return;
      }

      runningRef.current = true;
      const runId = (runIdRef.current += 1);
      setError(null);
      setStage('take');
      try {
        // Stop the video unconditionally: `stopLoopIfNeeded` is a no-op while
        // a PLAY_RIFF response is still in flight, which can leave the sample
        // playing under the take.
        await optionsRef.current.stopRiff();
        if (runId !== runIdRef.current) {
          return;
        }

        const ok = await playTakeAudio(runId, take);
        if (!ok && runId === runIdRef.current) {
          setError('Không phát được bản ghi — thử lại.');
        }
      } finally {
        if (runId === runIdRef.current) {
          runningRef.current = false;
          setStage('idle');
        }
      }
    },
    [playTakeAudio],
  );

  return useMemo(
    () => ({
      stage,
      running: stage !== 'idle',
      error,
      playTake,
      cancel,
    }),
    [stage, error, playTake, cancel],
  );
}
