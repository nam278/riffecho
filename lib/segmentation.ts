/**
 * Caption cues → drill sentences (design spec §6.4, owner decision
 * 2026-12-24). Pure TypeScript.
 *
 * Three steps: timed words out of the cues, caption noise out of the words,
 * then a dynamic program that chooses where one sentence ends and the next
 * begins. Cuts fall between words, so a sentence may start and end inside a
 * cue.
 */

import type { Segment } from './messages';

/** One timed piece of a cue (an srv3 `<s>`, a json3 `seg`). */
export type CaptionWordTiming = {
  text: string;
  /** Start relative to the cue start. */
  offsetMs: number;
};

/** A parsed caption cue before segmentation. */
export type CaptionCue = {
  startMs: number;
  /** Next cue start (design spec §6.1). */
  endMs: number;
  text: string;
  /** Display end, only when the cue leaves the screen before `endMs`. */
  displayEndMs?: number;
  /** Timed pieces of `text`, only when the source carries offsets. */
  words?: CaptionWordTiming[];
};

/* -------------------------------------------------------------------------- */
/* Word timing                                                                */
/* -------------------------------------------------------------------------- */

/** A spoken word ends this long after its start, plus a share per letter. */
const WORD_BASE_MS = 200;
const WORD_PER_CHAR_MS = 85;
/** A sentence keeps this much audio after its estimated last word. */
const TAIL_MS = 300;
/** Longest time one timed piece is stretched over when nothing follows it. */
const PIECE_MIN_WINDOW_MS = 1500;
const PIECE_PER_CHAR_MS = 90;
/** Slowest believable reading of an untimed cue that stays on screen. */
const CUE_BASE_MS = 1500;
const CUE_PER_CHAR_MS = 150;

type Word = {
  text: string;
  startMs: number;
  endMs: number;
  /** The start came from the source rather than from interpolation. */
  anchored: boolean;
  /** A different speaker starts with this word. */
  speakerBreak: boolean;
};

type TimedToken = {
  text: string;
  startMs: number;
  anchored: boolean;
  speakerBreak: boolean;
  /** Last word of an untimed cue: it lasts as long as the cue is shown. */
  holdUntilMs: number | null;
};

/* -------------------------------------------------------------------------- */
/* Noise                                                                      */
/* -------------------------------------------------------------------------- */

/** Stands in for `[ __ ]` while the other noise is removed. */
const CENSOR_MARK = '\uE000';
const CENSORED = /\[\s*_{2,}\s*\]/g;
const SQUARE_TAG = /\[[^[\]]*\]/g;
const MUSIC_NOTE = /[♩♪♫♬]/g;
const ROUND_TAG = /\(([^()]{1,60})\)/g;
const SOUND_WORDS = new Set(
  (
    'laughter laugh laughs laughing applause applauds applauding music ' +
    'cheering cheers cheer clapping claps sigh sighs sighing chuckle chuckles ' +
    'chuckling gasp gasps gasping cough coughs coughing groan groans whistle ' +
    'whistles whistling'
  ).split(' '),
);
const SOUND_CONNECTORS = new Set(
  'and audience crowd playing plays ends end stops continues soft loud'.split(
    ' ',
  ),
);
/** Start of a line of dialogue: cue start, `>>`, or a finished sentence. */
const LINE_START = String.raw`(^\s*|>>+\s*|[.?!…]["'”’)\]]*\s+)`;
const DIALOGUE_DASH = new RegExp(
  `${LINE_START}([-–—]+)(?=\\s|\\p{L}|["'“‘])`,
  'gu',
);
/** `TIM URBAN:`, `MAN 1:`, `HOST:` at the start of a line. */
const SPEAKER_LABEL = new RegExp(
  `${LINE_START}([-–—]?\\s*[A-Z][A-Z.'&#-]+(?: [A-Z0-9.'&#-]+){0,3}:)(?!\\s*[a-z])`,
  'g',
);
/**
 * In an all-caps cue capitals prove nothing, so only these labels are dropped,
 * and only where the cue starts.
 */
const CAPS_LABEL =
  /^(\s*(?:>>+\s*)?)((?:[-–—]\s*)?(?:MAN|WOMAN|BOY|GIRL|HOST|NARRATOR|ANNOUNCER|REPORTER|AUDIENCE|ALL|BOTH)(?: \d+)?:)/;
const SPEAKER_CHANGE = />>+/g;
/** A token with none of these is punctuation, not a word. */
const SPOKEN = new RegExp(`[\\p{L}\\p{N}&%$€£${CENSOR_MARK}]`, 'u');

function isSoundNote(inner: string): boolean {
  const words = inner.toLowerCase().match(/\p{L}+/gu) ?? [];
  return (
    words.some((word) => SOUND_WORDS.has(word)) &&
    words.every((word) => SOUND_WORDS.has(word) || SOUND_CONNECTORS.has(word))
  );
}

const blank = (text: string) => ' '.repeat(text.length);

/**
 * Blank every non-spoken part of a cue without moving any other character, so
 * each word still maps to the timed piece it came from. `breaks` are the
 * positions where another speaker takes over.
 */
function removeNoise(raw: string): { clean: string; breaks: number[] } {
  const breaks: number[] = [];
  let clean = raw
    .replace(CENSORED, (match) => CENSOR_MARK.repeat(match.length))
    .replace(SQUARE_TAG, blank)
    .replace(ROUND_TAG, (match, inner: string) =>
      isSoundNote(inner) ? blank(match) : match,
    )
    .replace(MUSIC_NOTE, ' ');
  // Capitals before a colon are a label only in a mixed-case cue.
  clean = clean.replace(
    /\p{Ll}/u.test(clean) ? SPEAKER_LABEL : CAPS_LABEL,
    (_match, lead: string, label: string, offset: number) => {
      breaks.push(offset + lead.length);
      return lead + blank(label);
    },
  );
  clean = clean
    .replace(
      DIALOGUE_DASH,
      (_match, lead: string, dash: string) => lead + blank(dash),
    )
    .replace(SPEAKER_CHANGE, (match, offset: number) => {
      breaks.push(offset);
      return blank(match);
    });
  return { clean, breaks: breaks.sort((a, b) => a - b) };
}

/* -------------------------------------------------------------------------- */
/* Credits                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Human caption tracks, English and translated, often open or close with who
 * made them. Such a cue is nobody speaking.
 */
const CREDIT_LABELS = [
    '(?:transcriber|translator|reviewer|editor)s?\\s*:',
    '(?:translated|reviewed|transcribed|subtitled|captioned)\\s+by(?![\\p{L}])\\s*:?',
    '(?:subtitles?|captions?|captioning|subtitling)\\s+by(?![\\p{L}])\\s*:?',
    '(?:(?:người\\s+)?(?:dịch|biên\\s+dịch|phiên\\s+dịch|hiệu\\s+đính|duyệt|chép\\s+lời|đánh\\s+giá|xem\\s+xét)|dịch\\s+giả|biên\\s+tập|phụ\\s+đề|chuyển\\s+ngữ)\\s*:',
    '(?:dịch|biên\\s+dịch|hiệu\\s+đính|phụ\\s+đề)\\s+bởi(?![\\p{L}])\\s*:?',
];
/** Captured, so `split` keeps each label beside the names after it. */
const CREDIT_LABEL = new RegExp(`(${CREDIT_LABELS.join('|')})`, 'giu');
/** Words a list of names may hold without a capital. */
const CREDIT_JOINERS = new Set(['and', 'và', 'the', 'community']);
const MAX_CREDIT_NAMES = 8;
/** Small words inside a name, never a name by themselves. */
const NAME_PARTICLES = new Set('van der von de la del da di bin al'.split(' '));
const YEAR = /^(?:19|20)\d\d$/;
/** Capitalised or not, none of these is anybody's name. */
const NOT_NAMES = new Set(
  (
    'yes no ok okay we i you she they it this that these those thank thanks ' +
    'what why how is are was were not very here there now so well please ' +
    'sorry hello nothing never our your their goodbye great ' +
    'vâng dạ không có chào viva vive hasta'
  ).split(' '),
);
/**
 * Prepositions, months and seasons: before a year they make a date somebody
 * says, not a signature. Without one, `April` or `May` is still a name.
 */
const DATE_WORDS = new Set(
  (
    'in on at of since from until till during before after around circa for ' +
    'to with about near between by within through ' +
    'january february march april may june july august september october ' +
    'november december jan feb mar apr jun jul aug sep sept oct nov dec ' +
    'spring summer autumn fall winter christmas easter ' +
    'vào trong từ đến cuối đầu giữa tháng mùa năm ngày tết ' +
    'trước sau khoảng tới hồi hè'
  ).split(' '),
);
/** Seasons that are also given names: a date only as the word before a year. */
const SEASONS_OR_NAMES = new Set('xuân thu đông'.split(' '));
/** Said, not signed: "Go!", "Really?", "I'm", "Let's". Not "O'Brien". */
const SPOKEN_FORM = /[!?]|['’](?:m|s|t|d|re|ve|ll)$/iu;

/** Whether `token` can be a name after a label written like that. */
function isName(token: string, capsLabel: boolean): boolean {
  // "I." is an initial, "I" is not.
  if (CREDIT_JOINERS.has(token) || /^\p{Lu}\.$/u.test(token)) return true;
  if (
    !/^\p{Lu}/u.test(token) ||
    SPOKEN_FORM.test(token) ||
    NOT_NAMES.has(token.toLowerCase())
  ) {
    return false;
  }
  // Beside a label in capitals, a word in capitals is as likely speech.
  return !capsLabel || /\p{Ll}/u.test(token);
}

/** Whether the whole cue is credit labels, each followed only by names. */
export function isCreditCue(text: string): boolean {
  const [before, ...parts] = text
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .split(CREDIT_LABEL);
  if (before !== '' || parts.length === 0) return false;
  for (let index = 0; index < parts.length; index += 2) {
    const capsLabel = !/\p{Ll}/u.test(parts[index]!);
    const tokens = parts[index + 1]!
      .split(/[\s,;|&/]+/)
      .map((token) => token.replace(/^[-–—.()]+|[-–—()]+$/g, ''))
      .map((token) =>
        /^\p{Lu}\.$/u.test(token) ? token : token.replace(/\.+$/, ''),
      )
      .filter(Boolean);
    // "ZDF, 2020": a year closes a credit, but is nobody on its own.
    if (tokens.length > 1 && YEAR.test(tokens.at(-1)!)) {
      tokens.pop();
      if (
        tokens.some((token) => DATE_WORDS.has(token.toLowerCase())) ||
        (tokens.length === 1 &&
          SEASONS_OR_NAMES.has(tokens[0]!.toLowerCase()))
      ) {
        return false;
      }
    }
    if (
      tokens.length > MAX_CREDIT_NAMES ||
      NAME_PARTICLES.has(tokens.at(-1) ?? '') ||
      !tokens.every(
        (token) => NAME_PARTICLES.has(token) || isName(token, capsLabel),
      )
    ) {
      return false;
    }
  }
  return true;
}

/** Whether somebody says something in the cue. */
function isSpoken(cue: CaptionCue): boolean {
  return !isCreditCue(cue.text) && SPOKEN.test(removeNoise(cue.text).clean);
}

/**
 * `sorted` without the credits before the first and after the last spoken
 * cue. In between, the same words are somebody speaking.
 */
function withoutCredits(sorted: readonly CaptionCue[]): CaptionCue[] {
  const first = sorted.findIndex(isSpoken);
  let last = sorted.length - 1;
  while (last > first && !isSpoken(sorted[last]!)) last -= 1;
  return sorted.filter(
    (cue, index) =>
      (first >= 0 && index > first && index < last) || !isCreditCue(cue.text),
  );
}

type Piece = { text: string; offsetMs: number };

/** The words of one cue with interpolated start times. */
function cueTokens(cue: CaptionCue, nextStartMs: number): TimedToken[] {
  const startMs = Math.max(0, Math.round(cue.startMs));
  const timed = cue.words !== undefined && cue.words.length > 0;
  const pieces: readonly Piece[] = timed
    ? cue.words!
    : [{ text: cue.text, offsetMs: 0 }];

  const raw = pieces.map((piece) => piece.text).join(' ');
  const { clean, breaks } = removeNoise(raw);

  // Where the last word of the cue may still be heard.
  const shownUntilMs = Math.max(
    startMs,
    Math.min(
      cue.endMs,
      cue.displayEndMs ?? cue.endMs,
      startMs + CUE_BASE_MS + raw.length * CUE_PER_CHAR_MS,
    ),
  );

  const tokens: TimedToken[] = [];
  let pieceStart = 0;
  let breakIndex = 0;
  let pendingBreak = false;

  pieces.forEach((piece, index) => {
    const pieceEnd = pieceStart + piece.text.length;
    const from = startMs + Math.max(0, piece.offsetMs);
    const following = pieces[index + 1];
    const until = following
      ? startMs + Math.max(0, following.offsetMs)
      : timed
        ? Math.min(
            nextStartMs,
            from +
              Math.max(
                PIECE_MIN_WINDOW_MS,
                piece.text.length * PIECE_PER_CHAR_MS,
              ),
          )
        : shownUntilMs;

    const found: Array<{ text: string; at: number }> = [];
    for (const match of clean.slice(pieceStart, pieceEnd).matchAll(/\S+/g)) {
      const at = pieceStart + match.index;
      if (!SPOKEN.test(match[0])) {
        // Stray punctuation stays with the word before it.
        const previous = found[found.length - 1] ?? tokens[tokens.length - 1];
        if (previous) {
          previous.text += /^[.?!…,;:]+$/.test(match[0])
            ? match[0]
            : ` ${match[0]}`;
        }
        continue;
      }
      found.push({
        text: match[0].replace(new RegExp(`${CENSOR_MARK}+`, 'g'), '[ __ ]'),
        at,
      });
    }

    const length = found.reduce((sum, word) => sum + word.text.length + 1, 0);
    let spoken = 0;
    found.forEach((word, position) => {
      while (breakIndex < breaks.length && breaks[breakIndex]! <= word.at) {
        breakIndex += 1;
        pendingBreak = true;
      }
      tokens.push({
        text: word.text,
        startMs: Math.round(
          from + (Math.max(0, until - from) * spoken) / length,
        ),
        anchored: position === 0,
        speakerBreak: pendingBreak,
        holdUntilMs: null,
      });
      pendingBreak = false;
      spoken += word.text.length + 1;
    });
    pieceStart = pieceEnd + 1;
  });

  const last = tokens[tokens.length - 1];
  if (!timed && last) {
    last.holdUntilMs = shownUntilMs;
  }
  // A marker after the last word belongs to the next cue's first word.
  if (breakIndex < breaks.length && tokens.length > 0) {
    tokens.push({ ...EMPTY_BREAK, startMs: shownUntilMs });
  }
  return tokens;
}

/** Carries a trailing speaker change to the next cue; never becomes a word. */
const EMPTY_BREAK: TimedToken = {
  text: '',
  startMs: 0,
  anchored: false,
  speakerBreak: true,
  holdUntilMs: null,
};

function timedWords(cues: readonly CaptionCue[]): Word[] {
  const sorted = withoutCredits(
    [...cues].sort((a, b) => a.startMs - b.startMs),
  );
  // The next later start of each cue, found in one backward pass.
  const nextStarts = new Array<number>(sorted.length);
  let later = Number.POSITIVE_INFINITY;
  for (let index = sorted.length - 1; index >= 0; index -= 1) {
    const start = sorted[index]!.startMs;
    const following = sorted[index + 1]?.startMs;
    if (following !== undefined && following > start) later = following;
    nextStarts[index] = later;
  }

  const tokens: TimedToken[] = [];
  let carriedBreak = false;
  for (const [index, cue] of sorted.entries()) {
    const next = nextStarts[index]!;
    for (const token of cueTokens(
      cue,
      Number.isFinite(next) ? next : Math.max(cue.endMs, cue.startMs + 1),
    )) {
      if (token.text === '') {
        carriedBreak = true;
        continue;
      }
      if (carriedBreak) token.speakerBreak = true;
      carriedBreak = false;
      // Strictly increasing starts keep sentences apart and ids unique.
      const previous = tokens[tokens.length - 1];
      if (previous && token.startMs <= previous.startMs) {
        token.startMs = previous.startMs + 1;
      }
      tokens.push(token);
    }
  }

  return tokens.map((token, index) => {
    const nextStart = tokens[index + 1]?.startMs ?? Number.POSITIVE_INFINITY;
    const estimate =
      token.startMs + WORD_BASE_MS + token.text.length * WORD_PER_CHAR_MS;
    let endMs = Math.min(Math.max(nextStart, token.startMs + 80), estimate);
    if (token.holdUntilMs !== null) {
      endMs = Math.max(endMs, Math.min(token.holdUntilMs, nextStart));
    }
    return {
      text: token.text,
      startMs: token.startMs,
      endMs,
      anchored: token.anchored,
      speakerBreak: token.speakerBreak,
    };
  });
}

/* -------------------------------------------------------------------------- */
/* Where to cut                                                               */
/* -------------------------------------------------------------------------- */

const SENTENCE_END = /[.?!…]["'”’)\]]*$/;
/** Dots that do not end a sentence: titles, `e.g.`, `U.S.`, initials. */
const ABBREVIATION =
  /^["'“‘(]*(?:mr|mrs|ms|dr|prof|st|jr|sr|mt|vs|etc|(?:\p{L}\.)+\p{L}|[A-HJ-Z])\.$/iu;
const CLAUSE_END = /[,;:—]["'”’)\]]*$/;
const STRONG_OPENERS = new Set(
  'and but so because then when if while although though now well'.split(' '),
);
const SOFT_OPENERS = new Set(
  (
    'or which who where that what how why before after until since as i you ' +
    'he she we they it there this these'
  ).split(' '),
);
/** A sentence that stops on one of these sounds cut off. */
const DANGLING = new Set(
  (
    "a an the of to in on at for from with by my your his her its our their " +
    "and or but so because if is are was were be been am i'm it's that which " +
    'who i you he she we they this these very as into about can could will ' +
    "would should have has had do does did not don't"
  ).split(' '),
);

const COST = {
  clauseEnd: 5,
  /** A cut with no punctuation at all, in punctuated and bare tracks. */
  midSentence: 14,
  midSentenceBare: 10,
  strongOpener: -4,
  softOpener: -2,
  dangling: 8,
  /** Cutting where a word time was only interpolated. */
  unanchored: 4,
  /** Per 100 ms of pause, up to this much off the cut. */
  pauseMax: 8,
  /** Penalties for what a sentence swallows. */
  innerPause: 8,
  /** On top, for long laughter or music held inside one sentence. */
  innerPausePerSecond: 10,
  innerSpeaker: 8,
  innerSentenceEnd: 1.5,
};

const PAUSE_MS = 1500;
const TARGET_MIN_MS = 4000;
const TARGET_MAX_MS = 8000;
const MIN_MS = 2500;
const MAX_MS = 12_000;
const MIN_WORDS = 4;
const SOFT_MAX_WORDS = 16;
const MAX_WORDS = 28;
/** Share of punctuated words above which a track counts as punctuated. */
const PUNCTUATED_SHARE = 1 / 40;

function endsSentence(word: Word): boolean {
  return SENTENCE_END.test(word.text) && !ABBREVIATION.test(word.text);
}

const bare = (text: string) =>
  text
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/[^a-z']/g, '');

/** Cost of ending a sentence after word `index`. */
function cutCost(
  words: readonly Word[],
  index: number,
  punctuated: boolean,
): number {
  const next = words[index + 1];
  if (!next) return 0;
  const word = words[index]!;
  if (next.speakerBreak || endsSentence(word)) return 0;

  const pause = next.startMs - word.endMs;
  let cost: number;
  if (CLAUSE_END.test(word.text)) {
    cost = COST.clauseEnd;
  } else {
    cost = punctuated ? COST.midSentence : COST.midSentenceBare;
    const opener = bare(next.text);
    if (STRONG_OPENERS.has(opener)) cost += COST.strongOpener;
    else if (SOFT_OPENERS.has(opener)) cost += COST.softOpener;
    // A long pause ends an utterance, whatever word it stops on.
    if (pause < PAUSE_MS && DANGLING.has(bare(word.text))) {
      cost += COST.dangling;
    }
  }
  cost -= Math.min(COST.pauseMax, Math.max(0, pause) / 100);
  if (!next.anchored) cost += COST.unanchored;
  return Math.max(pause >= PAUSE_MS ? 0 : 1, cost);
}

/**
 * Cost of the length of a sentence. Pauses on both sides excuse a short
 * duration, not a lone word, which still joins a neighbour.
 */
function lengthCost(
  durationMs: number,
  wordCount: number,
  isolated: boolean,
): number {
  const seconds = durationMs / 1000;
  let cost = 0;
  if (!isolated) {
    if (durationMs < MIN_MS) cost += 6 + (MIN_MS / 1000 - seconds) * 6;
    else if (durationMs < TARGET_MIN_MS) {
      cost += (TARGET_MIN_MS / 1000 - seconds) * 1.2;
    }
  }
  if (wordCount < MIN_WORDS) cost += (MIN_WORDS - wordCount) * 3;
  if (durationMs > TARGET_MAX_MS) {
    cost += (seconds - TARGET_MAX_MS / 1000) * 3;
  }
  if (wordCount > SOFT_MAX_WORDS) cost += (wordCount - SOFT_MAX_WORDS) * 1.6;
  return cost;
}

/** `[first, afterLast]` word ranges of the cheapest segmentation. */
function chooseRanges(words: readonly Word[]): Array<[number, number]> {
  const count = words.length;
  const punctuated =
    words.filter(endsSentence).length / count > PUNCTUATED_SHARE;
  const pauseAfter = (index: number) =>
    index + 1 < count
      ? words[index + 1]!.startMs - words[index]!.endMs
      : Number.POSITIVE_INFINITY;

  const best = new Array<number>(count + 1).fill(Number.POSITIVE_INFINITY);
  const from = new Array<number>(count + 1).fill(-1);
  best[0] = 0;

  for (let end = 1; end <= count; end += 1) {
    const last = words[end - 1]!;
    const closing = cutCost(words, end - 1, punctuated);
    const closedByPause = pauseAfter(end - 1) >= PAUSE_MS;
    let inner = 0;
    // Grow the sentence backwards; the window bounds the work per word.
    for (let start = end - 1; start >= 0; start -= 1) {
      const length = end - start;
      const durationMs = last.endMs - words[start]!.startMs;
      if (length > MAX_WORDS || (durationMs > MAX_MS && length > 1)) break;
      if (length > 1) {
        const swallowed = pauseAfter(start);
        if (swallowed >= PAUSE_MS) {
          inner +=
            COST.innerPause +
            ((swallowed - PAUSE_MS) / 1000) * COST.innerPausePerSecond;
        }
        if (words[start + 1]!.speakerBreak) inner += COST.innerSpeaker;
        else if (endsSentence(words[start]!)) inner += COST.innerSentenceEnd;
      }
      const isolated =
        closedByPause && (start === 0 || pauseAfter(start - 1) >= PAUSE_MS);
      const total =
        best[start]! +
        lengthCost(durationMs, length, isolated) +
        inner +
        closing;
      if (total < best[end]!) {
        best[end] = total;
        from[end] = start;
      }
    }
  }

  const ranges: Array<[number, number]> = [];
  for (let end = count; end > 0; end = from[end]!) {
    ranges.push([from[end]!, end]);
  }
  return ranges.reverse();
}

/**
 * Merge caption cues into drill sentences: a target of 4–8 s, at least 2.5 s
 * unless pauses isolate it, at most 12 s and 28 words. Noise is removed from
 * the text and a range without a word produces no sentence.
 */
export function mergeCuesIntoSegments(cues: readonly CaptionCue[]): Segment[] {
  const words = timedWords(cues);
  if (words.length === 0) return [];
  const ranges = chooseRanges(words);

  return ranges.map(([first, afterLast]) => {
    const startMs = words[first]!.startMs;
    const nextStartMs = words[afterLast]?.startMs ?? Number.POSITIVE_INFINITY;
    const endMs = Math.max(
      startMs + 1,
      Math.min(
        nextStartMs,
        words[afterLast - 1]!.endMs + TAIL_MS,
        startMs + MAX_MS,
      ),
    );
    return {
      id: `seg_${startMs}`,
      startMs,
      endMs,
      text: words
        .slice(first, afterLast)
        .map((word) => word.text)
        .join(' '),
    };
  });
}

/**
 * One line per cue, noise removed: translated tracks are matched to the
 * English sentences by time, so merging their cues would only blur which
 * sentence a line belongs to.
 */
export function captionLines(cues: readonly CaptionCue[]): Segment[] {
  const sorted = withoutCredits(
    [...cues].sort((a, b) => a.startMs - b.startMs),
  );
  const lines: Segment[] = [];
  for (const cue of sorted) {
    const text = removeNoise(cue.text)
      .clean.replace(new RegExp(`${CENSOR_MARK}+`, 'g'), '[ __ ]')
      .replace(/\s+/g, ' ')
      .trim();
    if (!/[\p{L}\p{N}]/u.test(text)) continue;
    const startMs = Math.max(0, Math.round(cue.startMs));
    const previous = lines[lines.length - 1];
    if (previous && startMs <= previous.startMs) {
      previous.text = `${previous.text} ${text}`;
      continue;
    }
    const endMs = Math.round(
      Math.min(cue.endMs, cue.displayEndMs ?? cue.endMs),
    );
    lines.push({
      id: `seg_${startMs}`,
      startMs,
      endMs: Math.max(startMs + 1, endMs),
      text,
    });
  }
  return lines;
}
