/**
 * Shared dictation diff engine and Nghe chép session rules (v1.10, issues
 * #46/#48/#49/#52). Since v1.33, Luyện **Kiểm tra** reuses the same engine to
 * diff the settled Máy nghe transcript against the target sentence, so
 * tokenization, alignment, near-miss detection and edge tolerance never fork
 * between the two modes.
 *
 * The engine is pure: normalization, tokenization, word alignment, near-miss
 * detection and counts. A session lives in side-panel memory only: the current
 * sentence, the local 0.75x/1x rate, the edge-extras tolerance, per-sentence
 * drafts and entries. Nothing here touches storage, Chrome or React.
 */

import { alignWords, type AlignWord } from './dictation-align';
import {
  CENSORED_KEY,
  isFiller,
  isNegation,
  usSpelling,
} from './dictation-words';
import { formatTime } from './format';
import { lruSet } from './lru';
import type { Segment } from './messages';
import { resolveSegmentId } from './modes';

export const DICTATION_RATES = [0.75, 1] as const;

export type DictationRate = (typeof DICTATION_RATES)[number];

export const DEFAULT_DICTATION_RATE: DictationRate = 1;

/* -------------------------------------------------------------------------- */
/* Pure engine                                                                */
/* -------------------------------------------------------------------------- */

export type DictationToken = {
  /** Lowercased, apostrophe-free word used for alignment. */
  normalized: string;
  /**
   * Original-cased word plus its trailing punctuation for inline rendering.
   * A non-speech annotation that trails the final word of the sentence also
   * stays here, so the answer renders it at the end.
   */
  display: string;
  /**
   * Exact source text between the previous word's region and this word
   * (whitespace, hyphen/dash runs and any skipped non-speech annotation).
   * Rendering `separator + display` in order reproduces the original sentence
   * without inventing spaces.
   */
  separator: string;
};

/**
 * `ignored` words are shown but not graded: fillers, a repeat the learner left
 * out, a bleeped word and a forgiven edge word.
 */
export type DictationWordKind =
  | 'correct'
  | 'missing'
  | 'wrong'
  | 'near'
  | 'ignored';

export type DictationWord = {
  kind: DictationWordKind;
  /** Original display token. */
  display: string;
  /** Exact separator that preceded this word in the original sentence. */
  separator: string;
};

export type DictationResult = {
  /**
   * One entry per original spoken word (non-speech annotations excluded), in
   * the original sentence order.
   */
  words: DictationWord[];
  /** Typed display words with no original counterpart inside the sentence. */
  extras: string[];
  /**
   * Typed display words tolerated beyond the sentence's leading/trailing edge
   * when `ignoreEdgeExtras` is on (audio bleeding in from a neighbour). They
   * never count toward `extras`, the word counts or accuracy.
   */
  ignoredExtras: string[];
  correct: number;
  near: number;
  missing: number;
  wrong: number;
  /** Graded original words (every kind but `ignored`). */
  total: number;
  /**
   * An edge word of the sentence was left out and forgiven: the counts stand,
   * but the answer is not perfect. Absent otherwise (and on older results).
   */
  edgeForgiven?: boolean;
};

/**
 * Words that count as right. Near misses count only when at least half of the
 * graded words are exact, so a sentence of look-alikes does not pass.
 */
export function dictationRightWords(
  result: Pick<DictationResult, 'correct' | 'near' | 'total'>,
): number {
  return result.correct * 2 >= result.total
    ? result.correct + result.near
    : result.correct;
}

export type DictationCheckOptions = {
  /**
   * The audio may run a word or two off the caption: tolerate typed words
   * before the first and after the last match, and forgive an edge word or two
   * of the sentence. Defaults to false here; the dictation session defaults it
   * to true.
   */
  ignoreEdgeExtras?: boolean;
};

/**
 * A bleeped word, a number with its own punctuation and symbols, `&`, or a
 * run of letters and digits with inner apostrophes.
 */
const WORD_PATTERN =
  /\[\s*_+\s*\]|[$£€]?\d+(?:,\d{3}(?!\d))*(?:[.:]\d+)*%?(?![\p{L}\p{N}])|&|[\p{L}\p{N}]+(?:['’‘`´][\p{L}\p{N}]+)*/gu;
/** Hyphen and dash variants split words; they are never glued into one token. */
const SEPARATOR_CHAR = /[\s\-\u2010-\u2015\u2212]/u;
const WORD_CHAR = /[\p{L}\p{N}]/u;
const APOSTROPHE_PATTERN = /['’‘`´]/g;
const MUSIC_NOTE = '♪';

function normalizeWord(word: string): string {
  if (word.startsWith('[')) {
    return CENSORED_KEY;
  }
  return word
    .normalize('NFKC')
    .toLowerCase()
    .replace(APOSTROPHE_PATTERN, '')
    .replace(/,/g, '');
}

type AnnotationSpan = {
  /** Offset of the opening `[` or `♪`. */
  start: number;
  /** Offset just past the closing `]` or `♪`. */
  end: number;
};

/**
 * Closed non-speech annotations, left to right: `[...]` spans and `♪ ... ♪`
 * spans. Both may contain spaces, punctuation and the other marker. An opening
 * marker without its partner is left in place, so it never swallows the rest
 * of the sentence.
 */
function annotationSpans(source: string): AnnotationSpan[] {
  const spans: AnnotationSpan[] = [];
  let index = 0;

  while (index < source.length) {
    const open = source[index];
    if (open === '[' || open === MUSIC_NOTE) {
      const close = source.indexOf(
        open === '[' ? ']' : MUSIC_NOTE,
        index + 1,
      );
      if (close !== -1) {
        spans.push({ start: index, end: close + 1 });
        index = close + 1;
        continue;
      }
    }
    index += 1;
  }

  return spans;
}

/**
 * Split text into normalized spoken words while keeping each word's original
 * casing, trailing punctuation and the exact separators between words.
 * Apostrophes stay inside a word (`can't` is one token) but are removed from
 * the normalized form; hyphens/dashes and whitespace separate words and live
 * in the following token's `separator`; other punctuation trails the previous
 * word for display but still separates words (`Hello,world` → `Hello,` +
 * `Hello`'s separator + `world` + trailing `!`).
 *
 * Closed non-speech annotations (`[music]`, `♪ ... ♪`, issue #113) contribute
 * no words: their text stays in the surrounding separator (or the final
 * word's display when it trails the sentence), so counts and alignment ignore
 * it while rendering still reproduces the original answer. Concatenating every
 * `separator + display` reproduces the source exactly (after NFKC) whenever
 * the source contains at least one spoken word; annotation-only text yields no
 * tokens.
 */
export function tokenizeDictation(text: string): DictationToken[] {
  const source = text.normalize('NFKC');
  const spans = annotationSpans(source);
  const tokens: DictationToken[] = [];
  /** End of the previous token's display (word + trailing punctuation). */
  let consumed = 0;
  let spanIndex = 0;

  for (const match of source.matchAll(WORD_PATTERN)) {
    const normalized = normalizeWord(match[0]);
    if (normalized.length === 0) {
      continue;
    }
    const index = match.index ?? 0;
    while (spanIndex < spans.length && spans[spanIndex]!.end <= index) {
      spanIndex += 1;
    }
    // A word inside a closed annotation is not spoken text.
    const activeSpan = spans[spanIndex];
    if (
      activeSpan !== undefined &&
      activeSpan.start < index &&
      index < activeSpan.end
    ) {
      continue;
    }

    let end = index + match[0].length;
    // Punctuation directly after the word stays in its display; whitespace,
    // hyphens/dashes, the next word and an annotation belong to the separator
    // or next token.
    while (end < source.length) {
      const char = source[end]!;
      if (SEPARATOR_CHAR.test(char) || WORD_CHAR.test(char)) {
        break;
      }
      if (spans[spanIndex]?.start === end) {
        break;
      }
      end += 1;
    }

    tokens.push({
      normalized,
      display: source.slice(index, end),
      separator: source.slice(consumed, index),
    });
    consumed = end;
  }

  const last = tokens[tokens.length - 1];
  if (last !== undefined && consumed < source.length) {
    // Trailing whitespace/hyphens stay with the final word so the rendered
    // diff reproduces the sentence exactly.
    last.display += source.slice(consumed);
  }

  return tokens;
}

/**
 * Normalized, space-joined spoken words used for comparison. Non-speech
 * annotations contribute nothing.
 */
export function normalizeDictationText(text: string): string {
  return tokenizeDictation(text)
    .map((token) => token.normalized)
    .join(' ');
}

/** The words that get compared: fillers never do. */
function alignable(
  tokens: readonly DictationToken[],
): Array<AlignWord & { index: number }> {
  return tokens.flatMap((token, index) =>
    isFiller(token.normalized, tokens[index - 1]?.normalized)
      ? []
      : [{ key: usSpelling(token.normalized), display: token.display, index }],
  );
}

/** Graded word count; annotations, fillers and bleeped words are 0. */
export function dictationWordCount(text: string): number {
  return alignable(tokenizeDictation(text)).filter(
    (word) => word.key !== CENSORED_KEY,
  ).length;
}

/**
 * Forgive up to one (5 words) or two (10 words) words the learner did not type
 * at each end, when at least half of the rest is right. An edge where another
 * word was said instead (`substituted`) is left as it is, and a negation is
 * never forgiven. Returns whether anything was.
 */
function forgiveEdges(
  kinds: DictationWordKind[],
  negations: ReadonlySet<number>,
  substituted: { start: boolean; end: boolean },
): boolean {
  const graded = kinds.flatMap((kind, index) =>
    kind === 'ignored' ? [] : [index],
  );
  const limit = graded.length >= 10 ? 2 : graded.length >= 5 ? 1 : 0;
  const edge = (indices: readonly number[]) => {
    const found: number[] = [];
    for (const index of indices.slice(0, limit)) {
      if (kinds[index] !== 'missing' || negations.has(index)) break;
      found.push(index);
    }
    return found;
  };
  const forgiven = new Set([
    ...(substituted.start ? [] : edge(graded)),
    ...(substituted.end ? [] : edge([...graded].reverse())),
  ]);
  const rest = graded.filter((index) => !forgiven.has(index));
  const exact = rest.filter((index) => kinds[index] === 'correct').length;
  if (forgiven.size === 0 || exact * 2 < rest.length) {
    return false;
  }
  for (const index of forgiven) kinds[index] = 'ignored';
  return true;
}

/**
 * Compare a typed sentence with the original (design spec "Chấm và diff").
 * Words align by meaning, not only spelling: contractions, joined or split
 * words, numbers, abbreviations and UK/US spelling count as correct, and a
 * small slip is `near` (highlighted; see `dictationRightWords`).
 * Fillers, repeats, bleeped words and, with `ignoreEdgeExtras`, a word or two
 * at either end are `ignored`: not graded and not penalised. Closed
 * non-speech annotations (`[music]`, `♪ ... ♪`) are not words at all.
 *
 * Typed words with no counterpart are `extras`; with `ignoreEdgeExtras` those
 * before the first or after the last correct match go to `ignoredExtras`,
 * except a negation.
 *
 * Empty, whitespace-only or punctuation-only input is a no-op (`null`).
 */
export function checkDictation(
  original: string,
  typed: string,
  options: DictationCheckOptions = {},
): DictationResult | null {
  const originalTokens = tokenizeDictation(original);
  const typedTokens = tokenizeDictation(typed);
  if (typedTokens.length === 0) {
    return null;
  }

  const spoken = alignable(originalTokens);
  const answer = alignable(typedTokens);
  const alignment = alignWords(spoken, answer);
  const kinds: DictationWordKind[] = new Array(originalTokens.length).fill(
    'ignored',
  );
  spoken.forEach((word, index) => {
    kinds[word.index] = alignment.kinds[index]!;
  });

  /** A typed word left over that only repeats a matched neighbour. */
  const repeatsMatch = (index: number) =>
    [-1, 1].some((direction) => {
      for (
        let other = index + direction;
        answer[other]?.key === answer[index]!.key;
        other += direction
      ) {
        if (alignment.typed[other] === 'matched') return true;
      }
      return false;
    });

  /** The same for a pair of words said twice over. */
  const repeatsMatchedPair = (index: number) =>
    [index - 1, index].some(
      (start) =>
        alignment.typed[start] === 'unused' &&
        alignment.typed[start + 1] === 'unused' &&
        [-2, 2].some((offset) =>
          [start, start + 1].every(
            (at) =>
              alignment.typed[at + offset] === 'matched' &&
              answer[at + offset]!.key === answer[at]!.key,
          ),
        ),
    );

  const tolerateEdge = options.ignoreEdgeExtras === true;
  const first = alignment.typed.indexOf('matched');
  const last = alignment.typed.lastIndexOf('matched');
  const extras: string[] = [];
  const ignoredExtras: string[] = [];
  /** A typed word over at an edge: what is missing there was said otherwise. */
  const leftOver = { start: false, end: false };
  answer.forEach((word, index) => {
    if (
      alignment.typed[index] !== 'unused' ||
      repeatsMatch(index) ||
      repeatsMatchedPair(index)
    ) {
      return;
    }
    const start = first < 0 || index < first;
    const end = first < 0 || index > last;
    const tolerated =
      tolerateEdge && (start || end) && !isNegation(word.key);
    (tolerated ? ignoredExtras : extras).push(word.display);
    leftOver.start ||= start;
    leftOver.end ||= end;
  });

  let edgeForgiven = false;
  if (tolerateEdge) {
    const matched = (kind: DictationWordKind) =>
      kind === 'correct' || kind === 'near';
    const hits = kinds.flatMap((kind, index) =>
      matched(kind) ? [index] : [],
    );
    const from = hits[0] ?? 0;
    const to = hits.at(-1) ?? -1;
    const wrongIn = (start: number, end: number) =>
      kinds.slice(start, end).includes('wrong');
    const negations = new Set(
      originalTokens.flatMap((token, index) =>
        isNegation(token.normalized) ? [index] : [],
      ),
    );
    edgeForgiven = forgiveEdges(kinds, negations, {
      // A typed leftover only counts against an edge that is missing words.
      start: leftOver.start || wrongIn(0, from),
      end: leftOver.end || wrongIn(to + 1, kinds.length),
    });
  }

  const count = (kind: DictationWordKind) =>
    kinds.filter((item) => item === kind).length;

  return {
    words: originalTokens.map((token, index) => ({
      kind: kinds[index]!,
      display: token.display,
      separator: token.separator,
    })),
    extras,
    ignoredExtras,
    correct: count('correct'),
    near: count('near'),
    missing: count('missing'),
    wrong: count('wrong'),
    total: originalTokens.length - count('ignored'),
    ...(edgeForgiven ? { edgeForgiven } : {}),
  };
}

/* -------------------------------------------------------------------------- */
/* Session and queue                                                          */
/* -------------------------------------------------------------------------- */

export type DictationCheckedEntry = {
  status: 'checked';
  /** Raw text the learner typed; also mirrored in `drafts`. */
  typed: string;
  result: DictationResult;
};

/** Xem đáp án: the answer was shown; never counted in accuracy. */
export type DictationRevealedEntry = {
  status: 'revealed';
  /** Raw draft at reveal time (may be empty). */
  typed: string;
  /** Diff against the draft, or null when the draft had no words. */
  result: DictationResult | null;
};

/** Sentences the learner has moved past with Bỏ qua. Never counted as done. */
export type DictationSkippedEntry = {
  status: 'skipped';
};

export type DictationEntry =
  | DictationCheckedEntry
  | DictationRevealedEntry
  | DictationSkippedEntry;

export type DictationSummary = {
  /** Checked + revealed sentences. */
  attempted: number;
  total: number;
  /** Words counted as right (`dictationRightWords`), over checked entries. */
  correct: number;
  /** Graded words aggregated over checked entries only. */
  words: number;
  /** Near-misses aggregated over checked entries only. */
  near: number;
  /** Sentences the learner revealed with Xem đáp án. */
  revealed: number;
  skipped: number;
};

export type DictationSession = {
  currentSegmentId: string | null;
  /** Local to Nghe chép; the saved Luyện rate is never mutated. */
  rate: DictationRate;
  /**
   * Tolerate typed words past the sentence's leading/trailing edge (typically
   * audio bleeding in from the neighbouring sentence). Per video, panel memory
   * only; a fresh session starts with it on.
   */
  ignoreEdgeExtras: boolean;
  entries: Readonly<Record<string, DictationEntry>>;
  /** Per-sentence textarea drafts, kept across navigation. */
  drafts: Readonly<Record<string, string>>;
};

export const MAX_DICTATION_SESSIONS = 10;

/** Session-map key for a panel that has no active video yet. */
export const DICTATION_NO_VIDEO_KEY = 'no-video';

export function isDictationRate(value: unknown): value is DictationRate {
  return DICTATION_RATES.some((rate) => rate === value);
}

export function createDictationSession(
  segments: readonly Pick<Segment, 'id' | 'startMs'>[],
  preferredSegmentId: string | null,
  /** Mirrors the global Settings toggle; defaults on for direct callers. */
  ignoreEdgeExtras = true,
): DictationSession {
  return {
    currentSegmentId:
      resolveSegmentId(segments, preferredSegmentId) ?? segments[0]?.id ?? null,
    rate: DEFAULT_DICTATION_RATE,
    ignoreEdgeExtras,
    entries: {},
    drafts: {},
  };
}

/**
 * Index of the session's sentence. A stale id (a re-segmented transcript)
 * means the sentence nearest in time, else the first.
 */
export function dictationCurrentIndex(
  session: DictationSession | null,
  segments: readonly Pick<Segment, 'id' | 'startMs'>[],
): number {
  if (session === null || segments.length === 0) {
    return -1;
  }
  const id = resolveSegmentId(segments, session.currentSegmentId);
  const index = segments.findIndex((segment) => segment.id === id);
  return index >= 0 ? index : 0;
}

/**
 * Fit a stored session to the current transcript: entries and drafts without a
 * sentence are dropped, as is any answer whose stored words are no longer the
 * sentence's words, so an old diff never shows on new text.
 */
export function reconcileDictationSession(
  session: DictationSession,
  segments: readonly Pick<Segment, 'id' | 'startMs' | 'text'>[],
): DictationSession {
  const texts = new Map(segments.map((segment) => [segment.id, segment.text]));
  const outdated = new Set<string>();
  const entries: Record<string, DictationEntry> = {};

  for (const [segmentId, entry] of Object.entries(session.entries)) {
    const text = texts.get(segmentId);
    const words = entry.status === 'skipped' ? null : entry.result?.words;
    if (
      text !== undefined &&
      words &&
      normalizeDictationText(
        words.map((word) => word.separator + word.display).join(''),
      ) !== normalizeDictationText(text)
    ) {
      outdated.add(segmentId);
    } else if (text !== undefined) {
      entries[segmentId] = entry;
    }
  }

  const drafts = Object.fromEntries(
    Object.entries(session.drafts).filter(
      ([segmentId]) => texts.has(segmentId) && !outdated.has(segmentId),
    ),
  );

  return {
    ...session,
    currentSegmentId:
      resolveSegmentId(segments, session.currentSegmentId) ??
      segments[0]?.id ??
      null,
    entries,
    drafts,
  };
}

export function dictationEntry(
  session: DictationSession,
  segmentId: string,
): DictationEntry | null {
  return session.entries[segmentId] ?? null;
}

export function dictationDraft(
  session: DictationSession,
  segmentId: string,
): string {
  return session.drafts[segmentId] ?? '';
}

export type DictationStatus = DictationEntry['status'];

/**
 * Ids whose entry has the given status. The concealed queue needs one set per
 * status; this is the single pure filter they all delegate to.
 */
export function idsByStatus(
  session: Pick<DictationSession, 'entries'>,
  status: DictationStatus,
): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const [segmentId, entry] of Object.entries(session.entries)) {
    if (entry.status === status) {
      ids.add(segmentId);
    }
  }
  return ids;
}

export function dictationSkippedIds(
  session: Pick<DictationSession, 'entries'>,
): ReadonlySet<string> {
  return idsByStatus(session, 'skipped');
}

export function dictationCheckedIds(
  session: Pick<DictationSession, 'entries'>,
): ReadonlySet<string> {
  return idsByStatus(session, 'checked');
}

export function dictationRevealedIds(
  session: Pick<DictationSession, 'entries'>,
): ReadonlySet<string> {
  return idsByStatus(session, 'revealed');
}

/** Update one sentence's draft without touching other sentences' text. */
export function setDictationDraft(
  session: DictationSession,
  segmentId: string,
  draft: string,
): DictationSession {
  if ((session.drafts[segmentId] ?? '') === draft) {
    return session;
  }
  if (draft.length === 0) {
    if (!(segmentId in session.drafts)) {
      return session;
    }
    const drafts = { ...session.drafts };
    delete drafts[segmentId];
    return { ...session, drafts };
  }
  return {
    ...session,
    drafts: { ...session.drafts, [segmentId]: draft },
  };
}

/**
 * Hidden local phrases typed in the Nghe chép answer input. All four are
 * trimmed, case-insensitive and separator-insensitive (spaces/hyphens become
 * underscores); none of them appear in the UI.
 *
 * - `RIFFECHO` checks the current sentence as perfect.
 * - `RIFFECHO_PERFECT` opens the whole Tây Du Ký collection of every shipped
 *   volume; the game layer owns the profile patch.
 * - `RIFFECHO_BOSS` moves the journey to just before the next chapter boss;
 *   the game layer owns the profile patch.
 * - `RIFFECHO_QUYEN` starts the next volume at once, like Thỉnh Kinh without
 *   reaching 81; the game layer owns the profile patch.
 *
 * The dictation layer only needs to know that every phrase is a perfect
 * answer; `dictationBypassAction` tells the game layer which command it was.
 * No exclamation-mark variant is accepted.
 */
export type DictationBypassAction = 'sentence' | 'unlock' | 'boss' | 'volume';

export const DICTATION_BYPASS_PHRASE = 'RIFFECHO';
export const DICTATION_UNLOCK_PHRASE = 'RIFFECHO_PERFECT';
export const DICTATION_BOSS_PHRASE = 'RIFFECHO_BOSS';
export const DICTATION_VOLUME_PHRASE = 'RIFFECHO_QUYEN';

function normalizeDictationBypass(text: string): string {
  return text
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_')
    .replace(/_+/g, '_');
}

export function dictationBypassAction(
  text: string,
): DictationBypassAction | null {
  const normalized = normalizeDictationBypass(text);
  if (normalized === DICTATION_BYPASS_PHRASE) {
    return 'sentence';
  }
  if (normalized === DICTATION_UNLOCK_PHRASE) {
    return 'unlock';
  }
  if (normalized === DICTATION_BOSS_PHRASE) {
    return 'boss';
  }
  if (normalized === DICTATION_VOLUME_PHRASE) {
    return 'volume';
  }
  return null;
}

export function isDictationBypass(text: string): boolean {
  return dictationBypassAction(text) !== null;
}

/**
 * Check one sentence from the original text and the learner's draft. Empty or
 * punctuation-only input returns the session unchanged, so it never marks the
 * sentence checked. A checked entry stays checked until `retryDictationSegment`.
 * A hidden bypass phrase is diffed against the original text, so it always
 * produces a perfect result.
 */
export function checkDictationSegment(
  session: DictationSession,
  segmentId: string,
  originalText: string,
  typed: string,
): DictationSession {
  // A revealed answer is locked until Thử lại; checking must not replace it.
  if (session.entries[segmentId]?.status === 'revealed') {
    return session;
  }
  const result = checkDictation(
    originalText,
    isDictationBypass(typed) ? originalText : typed,
    {
      ignoreEdgeExtras: session.ignoreEdgeExtras,
    },
  );
  if (result === null) {
    return session;
  }
  return {
    ...session,
    entries: {
      ...session.entries,
      [segmentId]: { status: 'checked', typed, result },
    },
    drafts: { ...session.drafts, [segmentId]: typed },
  };
}

/**
 * Result to forward to a check listener, or null when the transition did not
 * mark the sentence checked. Reveal, skip, retry, empty input and a locked
 * revealed answer all leave a non-checked (or unchanged) entry, so they never
 * reach a listener. The panel tracks per-session dedupe; this helper only
 * answers "did this action check the sentence?".
 */
export function checkedDictationResult(
  before: DictationSession,
  after: DictationSession,
  segmentId: string,
): DictationResult | null {
  if (after === before) {
    return null;
  }
  const entry = after.entries[segmentId];
  return entry?.status === 'checked' ? entry.result : null;
}

/**
 * Xem đáp án: mark the sentence revealed without counting it. The diff is
 * computed only from what the learner had typed, so an empty draft shows the
 * plain original answer instead of a fake all-missing result. A checked entry
 * is never replaced.
 */
export function revealDictationSegment(
  session: DictationSession,
  segmentId: string,
  originalText: string,
  typed: string,
): DictationSession {
  const status = session.entries[segmentId]?.status;
  if (status === 'checked' || status === 'revealed') {
    return session;
  }
  return {
    ...session,
    entries: {
      ...session.entries,
      [segmentId]: {
        status: 'revealed',
        typed,
        result: checkDictation(originalText, typed, {
          ignoreEdgeExtras: session.ignoreEdgeExtras,
        }),
      },
    },
    drafts: { ...session.drafts, [segmentId]: typed },
  };
}

/** Thử lại: clear the sentence's draft and entry so it can be typed again. */
export function retryDictationSegment(
  session: DictationSession,
  segmentId: string,
): DictationSession {
  const hasEntry = segmentId in session.entries;
  const hasDraft = segmentId in session.drafts;
  if (!hasEntry && !hasDraft) {
    return session;
  }

  const entries = { ...session.entries };
  delete entries[segmentId];
  const drafts = { ...session.drafts };
  delete drafts[segmentId];
  return { ...session, entries, drafts };
}

export function selectDictationSegment(
  session: DictationSession,
  segmentId: string,
  segments: readonly Pick<Segment, 'id'>[],
): DictationSession {
  if (!segments.some((segment) => segment.id === segmentId)) {
    return session;
  }
  if (session.currentSegmentId === segmentId) {
    return session;
  }
  return { ...session, currentSegmentId: segmentId };
}

/** Move by `delta` without wrapping; a boundary keeps the same session. */
export function moveDictation(
  session: DictationSession,
  segments: readonly Pick<Segment, 'id' | 'startMs'>[],
  delta: -1 | 1,
): DictationSession {
  const index = dictationCurrentIndex(session, segments);
  if (index < 0) {
    return {
      ...session,
      currentSegmentId: segments[0]?.id ?? null,
    };
  }

  const nextIndex = Math.min(
    segments.length - 1,
    Math.max(0, index + delta),
  );
  const target = segments[nextIndex];
  if (!target || target.id === session.currentSegmentId) {
    return session;
  }
  return { ...session, currentSegmentId: target.id };
}

/**
 * Mark the current sentence skipped and advance. A checked sentence keeps its
 * checked entry (never overwritten by Bỏ qua) but the queue still advances.
 * Skipping the last sentence keeps the queue there; it is still not done.
 */
export function skipDictationSegment(
  session: DictationSession,
  segments: readonly Pick<Segment, 'id' | 'startMs'>[],
): DictationSession {
  const index = dictationCurrentIndex(session, segments);
  const current = index >= 0 ? segments[index] : undefined;
  if (!current) {
    return session;
  }

  const target = segments[index + 1] ?? current;
  const status = session.entries[current.id]?.status;
  const entries =
    status === 'checked' || status === 'revealed'
      ? session.entries
      : {
          ...session.entries,
          [current.id]: { status: 'skipped' as const },
        };

  return {
    ...session,
    currentSegmentId: target.id,
    entries,
  };
}

/**
 * From the last sentence, go back to the first one with no entry, so the gaps
 * and the summary stay reachable. No gap keeps the session.
 */
export function toFirstUnanswered(
  session: DictationSession,
  segments: readonly Pick<Segment, 'id' | 'startMs'>[],
): DictationSession {
  const gap = segments.find((segment) => !session.entries[segment.id]);
  return gap ? selectDictationSegment(session, gap.id, segments) : session;
}

/** Whether a sentence other than the current one is still unanswered. */
export function hasDictationGapElsewhere(
  session: Pick<DictationSession, 'entries'>,
  segments: readonly Pick<Segment, 'id'>[],
  currentIndex: number,
): boolean {
  return segments.some(
    (segment, index) => index !== currentIndex && !session.entries[segment.id],
  );
}

export function setDictationRate(
  session: DictationSession,
  rate: unknown,
): DictationSession {
  if (!isDictationRate(rate) || rate === session.rate) {
    return session;
  }
  return { ...session, rate };
}

/** Toggle the per-video edge-extras tolerance; an unchanged value is a no-op. */
export function setDictationIgnoreEdgeExtras(
  session: DictationSession,
  ignoreEdgeExtras: boolean,
): DictationSession {
  if (session.ignoreEdgeExtras === ignoreEdgeExtras) {
    return session;
  }
  return { ...session, ignoreEdgeExtras };
}

/**
 * Concealed list label: sentence number, timestamp and status only. The
 * sentence text and translation must never reach the accessible name before
 * the learner checks or reveals the answer.
 */
export function dictationRowLabel(
  index: number,
  segment: Pick<Segment, 'startMs' | 'endMs'>,
  skipped = false,
  checked = false,
  revealed = false,
): string {
  const range = `${formatTime(segment.startMs / 1000)} đến ${formatTime(
    segment.endMs / 1000,
  )}`;
  const status = checked
    ? ', đã kiểm tra'
    : revealed
      ? ', đã xem đáp án'
      : skipped
        ? ', đã bỏ qua'
        : '';
  return `Câu ${index + 1}, ${range}${status}`;
}

/**
 * End-of-queue counts. Only checked entries contribute accuracy; revealed
 * entries are attempted but excluded, and skipped entries are only counted as
 * skipped. Entries for stale transcripts (ids no longer in `segments`) are
 * ignored.
 */
export function dictationSummary(
  session: Pick<DictationSession, 'entries'>,
  segments: readonly Pick<Segment, 'id'>[],
): DictationSummary {
  let checked = 0;
  let revealed = 0;
  let skipped = 0;
  let correct = 0;
  let words = 0;
  let near = 0;

  for (const segment of segments) {
    const entry = session.entries[segment.id];
    if (entry === undefined) {
      continue;
    }
    if (entry.status === 'checked') {
      checked += 1;
      correct += dictationRightWords(entry.result);
      words += entry.result.total;
      near += entry.result.near;
    } else if (entry.status === 'revealed') {
      revealed += 1;
    } else {
      skipped += 1;
    }
  }

  return {
    attempted: checked + revealed,
    total: segments.length,
    correct,
    words,
    near,
    revealed,
    skipped,
  };
}

/** True when every current sentence has a checked, revealed or skipped entry. */
export function isDictationComplete(
  session: Pick<DictationSession, 'entries'>,
  segments: readonly Pick<Segment, 'id'>[],
): boolean {
  return (
    segments.length > 0 &&
    segments.every((segment) => session.entries[segment.id] !== undefined)
  );
}

/**
 * Insert or refresh one video's session, moving it to the newest slot and
 * evicting the oldest session above the cap. Shares the `/btw` LRU order.
 */
export function writeDictationSession(
  store: ReadonlyMap<string, DictationSession>,
  videoKey: string,
  session: DictationSession,
): Map<string, DictationSession> {
  return lruSet(store, videoKey, session, MAX_DICTATION_SESSIONS);
}
