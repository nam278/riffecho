/**
 * Per-take audio scoring state (v1.30, ticket #108).
 *
 * Nothing is uploaded until the learner presses Chấm điểm. The transcript and
 * score live in this hook's memory only, keyed by take id, and are dropped with
 * the take/video lifecycle. Each take is pinned to the sentence that was active
 * when it appeared, so a later seek cannot re-score it against another
 * sentence. Toggling the edge-extras rule recomputes the diff from the stored
 * transcript; it never calls the provider again.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import type { AiConfig } from '@/features/ai/hooks/useAiConfig';
import {
  aiFailureKind,
  bytesToBase64,
  isAiAbortError,
  isWithinGeminiInlineAudioLimit,
  providerSupportsAudioInput,
  transcribeAiAudio,
} from '@/lib/ai';
import type { AiAudioTranscript } from '@/lib/ai/audio';
import type { Take } from '@/lib/recorder';
import {
  pinTakeScoreTargets,
  scoreTakeTranscript,
  type TakeScore,
  type TakeScoreTargetPins,
} from '@/lib/take-score';

import { takeBlobToWav } from '../take-audio';
import {
  TAKE_SCORE_TIMEOUT_MS,
  takeScoreProviderHint,
  takeScoreTargetHint,
  type TakeScoreFailure,
  type TakeScoreView,
} from '../take-score';

type TakeScoreEntry = {
  status: 'scoring' | 'error' | 'scored';
  transcript: string | null;
  /** The target sentence used for this transcript; kept per take. */
  sentence: string | null;
  ignoreEdgeExtras: boolean;
  score: TakeScore | null;
  failure: TakeScoreFailure | null;
};

export type TakeScoreController = TakeScoreView & {
  /** Explicit action only; guards against a second upload while scoring. */
  score: () => void;
  /** Recompute locally from the stored transcript; no second AI request. */
  setIgnoreEdgeExtras: (value: boolean) => void;
};

export type UseTakeScoreInput = {
  ai: AiConfig;
  /** False until the stored provider has loaded; avoids a wrong gate flash. */
  providerReady: boolean;
  /** From the provider preference hook; the drill card never compares ids. */
  supportsAudioInput: boolean;
  takes: readonly Take[];
  activeTake: Take | null;
  /** Current sentence; each new take is pinned to the value when it appears. */
  targetText: string | null;
  videoId: string | null;
  disabled: boolean;
};

export function useTakeScore(input: UseTakeScoreInput): TakeScoreController {
  const [entries, setEntries] = useState<Record<number, TakeScoreEntry>>({});
  const entriesRef = useRef(entries);
  entriesRef.current = entries;

  const [targetPins, setTargetPins] = useState<TakeScoreTargetPins>({});
  const targetPinsRef = useRef(targetPins);
  targetPinsRef.current = targetPins;

  const liveRef = useRef(input);
  liveRef.current = input;

  const controllersRef = useRef(new Map<number, AbortController>());
  const lastVideoIdRef = useRef(input.videoId);

  const abortAll = useCallback(() => {
    for (const controller of controllersRef.current.values()) {
      controller.abort();
    }
    controllersRef.current.clear();
  }, []);

  // A video change is a hard boundary: no score from the previous video may
  // survive, and an in-flight upload must not land in the new session.
  useEffect(() => {
    if (lastVideoIdRef.current === input.videoId) {
      return;
    }
    lastVideoIdRef.current = input.videoId;
    abortAll();
    setEntries({});
    setTargetPins({});
  }, [abortAll, input.videoId]);

  // Pin each take to the sentence active when it first appears. Existing pins
  // never move; removed takes are pruned. Manual seeks therefore cannot change
  // what an earlier take is scored against.
  useEffect(() => {
    setTargetPins((previous) =>
      pinTakeScoreTargets(previous, input.takes, input.targetText),
    );
  }, [input.takes, input.targetText]);

  // Dropping a take (clear, retry, video change, two-take cap) also drops its
  // transcript/score and cancels its upload.
  useEffect(() => {
    const ids = new Set(input.takes.map((take) => take.id));
    if (ids.size === 0) {
      controllersRef.current.forEach((controller) => controller.abort());
      controllersRef.current.clear();
      setEntries((previous) =>
        Object.keys(previous).length === 0 ? previous : {},
      );
      return;
    }

    setEntries((previous) => {
      const next: Record<number, TakeScoreEntry> = {};
      let removed = false;
      for (const [key, entry] of Object.entries(previous)) {
        const id = Number(key);
        if (ids.has(id)) {
          next[id] = entry;
        } else {
          removed = true;
        }
      }
      return removed ? next : previous;
    });

    for (const [id, controller] of controllersRef.current) {
      if (!ids.has(id)) {
        controller.abort();
        controllersRef.current.delete(id);
      }
    }
  }, [input.takes]);

  useEffect(() => {
    return () => {
      abortAll();
    };
  }, [abortAll]);

  const markFailure = useCallback(
    (takeId: number, failure: TakeScoreFailure) => {
      setEntries((previous) => ({
        ...previous,
        [takeId]: {
          status: 'error',
          transcript: null,
          sentence: null,
          ignoreEdgeExtras: true,
          score: null,
          failure,
        },
      }));
    },
    [],
  );

  const score = useCallback(() => {
    void (async () => {
      const {
        activeTake,
        ai,
        disabled,
        providerReady,
        supportsAudioInput,
      } = liveRef.current;
      if (!providerReady || disabled || activeTake === null) {
        return;
      }
      const targetText = targetPinsRef.current[activeTake.id] ?? null;
      if (targetText === null) {
        return;
      }
      if (!supportsAudioInput) {
        markFailure(activeTake.id, 'provider');
        return;
      }
      if (
        controllersRef.current.has(activeTake.id) ||
        entriesRef.current[activeTake.id]?.status === 'scoring'
      ) {
        return;
      }

      const takeId = activeTake.id;
      const controller = new AbortController();
      controllersRef.current.set(takeId, controller);
      const tolerance =
        entriesRef.current[takeId]?.ignoreEdgeExtras ?? true;
      const isCurrent = () =>
        controllersRef.current.get(takeId) === controller &&
        !controller.signal.aborted;
      let timeoutId: ReturnType<typeof setTimeout> | null = null;
      let timedOut = false;

      setEntries((previous) => ({
        ...previous,
        [takeId]: {
          status: 'scoring',
          transcript: null,
          sentence: null,
          ignoreEdgeExtras: tolerance,
          score: null,
          failure: null,
        },
      }));

      try {
        const config = await ai.getRequestConfig();
        if (!isCurrent()) {
          return;
        }
        if (config === null) {
          markFailure(takeId, 'not-configured');
          return;
        }
        if (!providerSupportsAudioInput(config.provider)) {
          markFailure(takeId, 'provider');
          return;
        }

        let wav: ArrayBuffer;
        try {
          wav = await takeBlobToWav(activeTake.blob);
        } catch {
          if (isCurrent()) {
            markFailure(takeId, 'conversion');
          }
          return;
        }
        if (!isCurrent()) {
          return;
        }
        if (!isWithinGeminiInlineAudioLimit(wav.byteLength)) {
          markFailure(takeId, 'too-large');
          return;
        }

        // Audio needs a longer budget than a text request. A timeout aborts
        // the fetch but stays distinguishable from a lifecycle abort, which
        // must remain silent.
        const requestController = new AbortController();
        const abortRequest = () => requestController.abort();
        if (controller.signal.aborted) {
          requestController.abort();
        } else {
          controller.signal.addEventListener('abort', abortRequest, {
            once: true,
          });
        }
        timeoutId = setTimeout(() => {
          timedOut = true;
          requestController.abort();
        }, TAKE_SCORE_TIMEOUT_MS);

        let result: AiAudioTranscript;
        try {
          result = await transcribeAiAudio(
            config.provider,
            {
              apiKey: config.apiKey,
              model: config.model,
              effort: config.effort,
              audioBase64: bytesToBase64(new Uint8Array(wav)),
              sessionId: ai.sessionId,
              signal: requestController.signal,
            },
            fetch,
          );
        } finally {
          if (timeoutId !== null) {
            clearTimeout(timeoutId);
            timeoutId = null;
          }
          controller.signal.removeEventListener('abort', abortRequest);
        }

        if (!isCurrent()) {
          return;
        }
        if (result.text === null) {
          markFailure(takeId, 'no-transcript');
          return;
        }

        const score = scoreTakeTranscript({
          sentence: targetText,
          transcript: result.text,
          ignoreEdgeExtras: tolerance,
        });
        if (score === null) {
          markFailure(takeId, 'no-transcript');
          return;
        }

        setEntries((previous) => ({
          ...previous,
          [takeId]: {
            status: 'scored',
            transcript: result.text,
            sentence: targetText,
            ignoreEdgeExtras: tolerance,
            score,
            failure: null,
          },
        }));
      } catch (error) {
        if (!isCurrent()) {
          return;
        }
        if (isAiAbortError(error)) {
          // The request controller aborts on timeout and on lifecycle cleanup.
          // Only a timeout is a user-visible failure; cleanup stays silent.
          if (timedOut) {
            markFailure(takeId, 'timeout');
          }
          return;
        }
        const kind = aiFailureKind(error);
        markFailure(takeId, kind === 'empty' ? 'no-transcript' : kind);
      } finally {
        if (timeoutId !== null) {
          clearTimeout(timeoutId);
        }
        if (controllersRef.current.get(takeId) === controller) {
          controllersRef.current.delete(takeId);
        }
      }
    })();
  }, [markFailure]);

  const setIgnoreEdgeExtras = useCallback((value: boolean) => {
    const { activeTake } = liveRef.current;
    if (activeTake === null) {
      return;
    }
    const takeId = activeTake.id;

    setEntries((previous) => {
      const entry = previous[takeId];
      if (
        entry === undefined ||
        entry.transcript === null ||
        entry.sentence === null ||
        entry.status === 'scoring'
      ) {
        return previous;
      }
      const score = scoreTakeTranscript({
        sentence: entry.sentence,
        transcript: entry.transcript,
        ignoreEdgeExtras: value,
      });
      if (score === null) {
        return previous;
      }
      return {
        ...previous,
        [takeId]: {
          ...entry,
          status: 'scored',
          ignoreEdgeExtras: value,
          score,
          failure: null,
        },
      };
    });
  }, []);

  const pinnedTarget =
    input.activeTake !== null
      ? (targetPins[input.activeTake.id] ?? null)
      : null;
  const currentTarget = input.targetText?.trim() ?? null;
  const hint =
    takeScoreTargetHint(pinnedTarget) ??
    takeScoreProviderHint(input.supportsAudioInput);
  const entry = input.activeTake
    ? (entries[input.activeTake.id] ?? null)
    : null;
  const scoring = entry?.status === 'scoring';

  return {
    status: entry?.status ?? 'idle',
    failure: entry?.failure ?? null,
    result: entry?.score?.result ?? null,
    transcript: entry?.transcript ?? null,
    percent: entry?.score?.percent ?? null,
    ignoreEdgeExtras: entry?.ignoreEdgeExtras ?? true,
    canScore:
      input.providerReady &&
      !input.disabled &&
      input.activeTake !== null &&
      hint === null &&
      !scoring,
    hint,
    targetChanged:
      entry?.status === 'scored' &&
      pinnedTarget !== null &&
      currentTarget !== null &&
      currentTarget !== pinnedTarget,
    score,
    setIgnoreEdgeExtras,
  };
}
