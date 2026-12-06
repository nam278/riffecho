/**
 * Take scoring (v1.30, ticket #108).
 *
 * Luyện reuses the Nghe chép word-diff engine so a transcript heard by Gemini
 * is judged with the same alignment, near-miss detection and edge-extras
 * tolerance as typed dictation. Pure: no AI, Chrome or storage here.
 */

import {
  checkDictation,
  dictationWordCount,
  type DictationResult,
} from './dictation';

export type TakeScore = {
  result: DictationResult;
  /** Rounded word accuracy; the UI labels it as words, never pronunciation. */
  percent: number;
};

/**
 * Per-take target sentences, keyed by take id. Pinned when a take first
 * appears so a later manual seek cannot score the recording against a
 * different sentence.
 */
export type TakeScoreTargetPins = Record<number, string>;

export type TakeScoreTargetPinInput = {
  id: number;
};

/**
 * Add pins for new takes, keep every existing pin (even when the current
 * sentence changes), and drop takes that no longer exist. Empty/absent
 * sentences leave a take unpinned so the UI can show the missing-target hint.
 * Returns the same object when nothing changed, keeping render identity stable.
 */
export function pinTakeScoreTargets(
  pins: TakeScoreTargetPins,
  takes: readonly TakeScoreTargetPinInput[],
  currentSentence: string | null,
): TakeScoreTargetPins {
  const sentence = currentSentence?.trim() ?? '';
  const next: TakeScoreTargetPins = {};

  for (const take of takes) {
    const pinned = pins[take.id];
    if (pinned !== undefined) {
      next[take.id] = pinned;
    } else if (sentence.length > 0) {
      next[take.id] = sentence;
    }
  }

  const nextKeys = Object.keys(next);
  const pinKeys = Object.keys(pins);
  const unchanged =
    nextKeys.length === pinKeys.length &&
    nextKeys.every((key) => pins[Number(key)] === next[Number(key)]);
  return unchanged ? pins : next;
}

export type TakeScoreInput = {
  sentence: string;
  transcript: string;
  /**
   * Tolerate words outside the sentence's leading/trailing edge. Defaults to
   * on because take audio can catch a neighbour; the UI can recompute with it
   * off from the stored transcript without another upload.
   */
  ignoreEdgeExtras?: boolean;
};

export function takeScorePercent(
  result: Pick<DictationResult, 'correct' | 'total'>,
): number {
  if (!Number.isFinite(result.total) || result.total <= 0) {
    return 0;
  }
  return Math.round((result.correct / result.total) * 100);
}

/**
 * Compare a heard transcript with the target sentence. Empty/punctuation-only
 * transcripts and empty sentences return null so the UI can show the
 * empty-transcript state instead of a fake zero.
 */
export function scoreTakeTranscript(
  input: TakeScoreInput,
): TakeScore | null {
  if (dictationWordCount(input.sentence) === 0) {
    return null;
  }

  const result = checkDictation(input.sentence, input.transcript, {
    ignoreEdgeExtras: input.ignoreEdgeExtras ?? true,
  });
  if (result === null || result.total === 0) {
    return null;
  }

  return { result, percent: takeScorePercent(result) };
}
