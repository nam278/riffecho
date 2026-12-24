/**
 * Mẫu câu (#261): a short lesson of everyday phrases and grammar taken from one
 * video's captions. Pure: parts, the request, the answer, the check of every
 * quote against what was sent, and the prompt to copy. Captions, title and
 * channel are quoted data, never instructions.
 */
import { z } from 'zod';

import type { AiMessage } from './ai';
import {
  QUOTED_NOTICE,
  quoted,
  transcriptExcerpts,
  watchLink,
  type PracticeInput,
} from './btw-practice';
import type { Segment } from './messages';

/** Most caption text of one request. */
export const LESSON_PART_MAX_CHARS = 12_000;
/** Caps of one video's lesson. */
export const LESSON_MAX_PHRASES = 60;
export const LESSON_MAX_GRAMMAR = 15;
/** Words of one phrase. */
const PHRASE_MIN_WORDS = 2;
const PHRASE_MAX_WORDS = 14;
/** Longest texts of an item; a longer one is dropped, never cut. */
const MEANING_MAX_CHARS = 200;
const EXPLANATION_MAX_CHARS = 400;
const EXAMPLE_MAX_CHARS = 200;
/** Unclosed braces to step over before giving an answer up. */
const MAX_UNCLOSED_BRACES = 20;

export type LessonSentence = Pick<Segment, 'id' | 'startMs' | 'endMs' | 'text'>;

/** Where a quote is said. Times are kept: a new parser may move the ids. */
export type LessonPlace = {
  segmentId: string;
  startMs: number;
  endMs: number;
};

/** A place with the words said there: a phrase's, or a grammar quote. */
export type LessonSaid = LessonPlace & { en?: string; quote?: string };

export type LessonPhrase = LessonPlace & {
  en: string;
  /** Meaning, in Vietnamese. */
  vi: string;
  /** When people say it, in Vietnamese. */
  use: string;
};

export type LessonGrammar = LessonPlace & {
  pattern: string;
  /** Short explanation, in Vietnamese. */
  vi: string;
  /** The words of the video that show it. */
  quote: string;
  /** The AI's own sentence: always labelled **Ví dụ khác**. */
  example: string;
};

export type Lesson = {
  /** Who wrote it last: provider and model. */
  model: string;
  phrases: LessonPhrase[];
  grammar: LessonGrammar[];
  /** The part the next **Thêm câu** reads. */
  nextPart: number;
  /** Parts asked in a row that gave nothing new. */
  dryParts: number;
};

/** Consecutive whole sentences, at most `LESSON_PART_MAX_CHARS` each. */
export function lessonParts(
  sentences: readonly LessonSentence[],
): LessonSentence[][] {
  const parts: LessonSentence[][] = [];
  let size = 0;
  for (const sentence of sentences) {
    const length = quoted(sentence.text).length;
    if (length === 0) continue;
    const part = parts.at(-1);
    if (part === undefined || size + 1 + length > LESSON_PART_MAX_CHARS) {
      parts.push([sentence]);
      size = length;
    } else {
      part.push(sentence);
      size += 1 + length;
    }
  }
  return parts;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const wordCount = (text: string) =>
  quoted(text).split(' ').filter(Boolean).length;

/** The most to ask of one part, by its words. */
export function lessonCounts(part: readonly { text: string }[]): {
  phrases: number;
  grammar: number;
} {
  const words = part.reduce((total, { text }) => total + wordCount(text), 0);
  return {
    phrases: clamp(Math.round(words / 60), 3, 12),
    grammar: clamp(Math.round(words / 400), 1, 3),
  };
}

/** The most one answer may add to a lesson. */
function wantedCounts(part: readonly LessonSentence[], held: Lesson | null) {
  const counts = lessonCounts(part);
  return {
    phrases: Math.min(
      counts.phrases,
      LESSON_MAX_PHRASES - (held?.phrases.length ?? 0),
    ),
    grammar: Math.min(
      counts.grammar,
      LESSON_MAX_GRAMMAR - (held?.grammar.length ?? 0),
    ),
  };
}

const PHRASE_RULES = `Only what people could say again in a talk about another subject, ${PHRASE_MIN_WORDS} to ${PHRASE_MAX_WORDS} words, understandable on their own: prefer the short reusable chunk ("I have to say", "I'm interested to know", "feel a bit down") to the whole sentence that holds this video's topic. Skip a sentence that only states the topic, proper names, figures, broken fragments, channel greetings and ads; an empty list is a fine answer.`;
const GRAMMAR_RULES =
  'patterns that really occur in the captions, common in speech first.';
const FEWER =
  'These are maximums: give fewer when nothing more is worth learning, and never pad.';
const SYSTEM_PROMPT = `You write a short English lesson for a Vietnamese learner from the captions of one YouTube video. ${QUOTED_NOTICE} Reply with one JSON object only: no code fence and no other text.`;

export function lessonMessages(input: {
  title: string | null;
  channel: string | null;
  part: readonly LessonSentence[];
  /** The held lesson when asking for more. */
  held: Lesson | null;
}): AiMessage[] {
  const { part, held } = input;
  const wanted = wantedCounts(part, held);
  const fromThisPart = (item: LessonPlace) =>
    item.startMs >= part[0]!.startMs && item.startMs <= part.at(-1)!.startMs;
  const phrases = (held?.phrases ?? []).filter(fromThisPart);
  const patterns = (held?.grammar ?? []).filter(fromThisPart);
  const taught = [
    ...phrases.map((item) => `phrase: ${quoted(item.en)}`),
    ...patterns.map((item) => `grammar: ${quoted(item.pattern)}`),
  ];

  const request = [
    'Shape: {"phrases":[{"en":"","vi":"","use":""}],"grammar":[{"pattern":"","vi":"","quote":"","example":""}]}',
    '',
    `phrases: at most ${wanted.phrases} items. ${PHRASE_RULES}`,
    '"en": the words exactly as they are in the captions, from one line or running on into the next. "vi": the meaning in Vietnamese. "use": when people say it, in Vietnamese.',
    `grammar: at most ${wanted.grammar} ${GRAMMAR_RULES}`,
    '"pattern": the pattern. "vi": a short explanation in Vietnamese. "quote": the words of the captions that show it, copied exactly. "example": one other English sentence of your own with the same pattern.',
    `${FEWER} Never invent or reword a quote.`,
    ...(taught.length === 0
      ? []
      : [
          'The TAUGHT block at the end was taught before: do not repeat any of it, or a longer or shorter form of it.',
        ]),
    '',
    QUOTED_NOTICE,
    `Title: ${quoted(input.title ?? '') || '(unknown)'}`,
    `Channel: ${quoted(input.channel ?? '') || '(unknown)'}`,
    '<<<CAPTIONS',
    ...part.map((sentence, index) => `${index + 1}. ${quoted(sentence.text)}`),
    'CAPTIONS>>>',
    ...(taught.length === 0 ? [] : ['<<<TAUGHT', ...taught, 'TAUGHT>>>']),
  ];
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: request.join('\n') },
  ];
}

const line = z.string().transform(quoted).pipe(z.string().min(1));
const upTo = (max: number) => line.pipe(z.string().max(max));
const phraseSchema = z.object({
  en: line.refine((text) => {
    const words = wordCount(text);
    return words >= PHRASE_MIN_WORDS && words <= PHRASE_MAX_WORDS;
  }),
  vi: upTo(MEANING_MAX_CHARS),
  use: upTo(MEANING_MAX_CHARS),
});
const grammarSchema = z.object({
  pattern: line,
  vi: upTo(EXPLANATION_MAX_CHARS),
  quote: line,
  example: upTo(EXAMPLE_MAX_CHARS),
});
const list = z.array(z.unknown()).optional().catch(undefined);
const answerSchema = z
  .object({ phrases: list, grammar: list })
  .refine((answer) => answer.phrases ?? answer.grammar);

export type LessonAnswer = {
  phrases: z.infer<typeof phraseSchema>[];
  grammar: z.infer<typeof grammarSchema>[];
  /** Entries the reply listed, the broken ones included. */
  given: number;
};

function goodItems<T>(
  items: unknown[] | undefined,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
): T[] {
  return (items ?? []).flatMap((item) => {
    const parsed = schema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Where the object opening at `from` closes; -1 when none does. */
function closingBrace(text: string, from: number): number {
  let depth = 0;
  let inString = false;
  for (let at = from; at < text.length; at += 1) {
    const char = text[at];
    if (inString) {
      if (char === '\\') at += 1;
      else if (char === '"') inString = false;
      // JSON has no raw line break inside a string.
      else if (char === '\n') return -1;
    } else if (char === '"') inString = true;
    else if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return at;
    }
  }
  return -1;
}

function parseAnswer(json: string): LessonAnswer | null {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return null;
  }
  const answer = answerSchema.safeParse(value);
  if (!answer.success) return null;
  const { phrases = [], grammar = [] } = answer.data;
  return {
    phrases: goodItems(phrases, phraseSchema),
    grammar: goodItems(grammar, grammarSchema),
    given: phrases.length + grammar.length,
  };
}

/**
 * The lesson items of a reply, whatever surrounds the JSON, braces included.
 * Null when there is no whole JSON object to read, as in an answer cut off half
 * way.
 */
export function readLessonAnswer(text: string): LessonAnswer | null {
  /** An object with no usable item, such as the asked shape repeated. */
  let empty: LessonAnswer | null = null;
  let unclosed = 0;
  for (
    let from = text.indexOf('{');
    from >= 0 && unclosed < MAX_UNCLOSED_BRACES;
    from = text.indexOf('{', from + 1)
  ) {
    const to = closingBrace(text, from);
    if (to < 0) {
      unclosed += 1;
      continue;
    }
    const answer = parseAnswer(text.slice(from, to + 1));
    if (answer === null) continue;
    if (answer.phrases.length + answer.grammar.length > 0) return answer;
    empty ??= answer;
  }
  return empty;
}

/** Words alone: case, punctuation, apostrophes and spacing do not count. */
function words(text: string): string[] {
  return (
    text
      .normalize('NFKC')
      .toLowerCase()
      .replace(/['’‘ʼ]/g, '')
      .match(/[\p{L}\p{N}]+/gu) ?? []
  );
}

/** Whether `inner` is a run of whole words of `outer`. */
const contains = (outer: readonly string[], inner: readonly string[]) =>
  ` ${outer.join(' ')} `.includes(` ${inner.join(' ')} `);

/** The place from the start of one sentence to the end of another. */
const placeOf = (
  first: LessonSentence,
  last: LessonSentence = first,
): LessonPlace => ({
  segmentId: first.id,
  startMs: first.startMs,
  endMs: last.endMs,
});

/**
 * Where a quote is said: every sentence that holds it, else every two
 * neighbours it runs across.
 */
function saidIn(
  quote: string,
  sentences: readonly LessonSentence[],
): LessonPlace[] {
  const wanted = words(quote);
  if (wanted.length === 0) return [];
  const spoken = sentences.map((sentence) => words(sentence.text));
  const inOne = sentences.filter((_, index) =>
    contains(spoken[index]!, wanted),
  );
  if (inOne.length > 0) return inOne.map((sentence) => placeOf(sentence));
  return sentences.slice(1).flatMap((next, index) =>
    contains([...spoken[index]!, ...spoken[index + 1]!], wanted)
      ? [placeOf(sentences[index]!, next)]
      : [],
  );
}

/** How far from its old time a sentence is still taken for the same saying. */
const MOVED_MS = 10_000;

/**
 * Where a lesson item is said in the sentences of today, which may be cut
 * differently than when it was made: its words near its time, else the
 * sentence at that time, else the one of its id.
 */
export function lessonPlaceNow(
  sentences: readonly LessonSentence[],
  item: LessonSaid,
): LessonPlace | null {
  const off = (place: LessonPlace) => Math.abs(place.startMs - item.startMs);
  const near = sentences.filter(
    (sentence) =>
      sentence.endMs > item.startMs - MOVED_MS &&
      sentence.startMs < item.endMs + MOVED_MS,
  );
  const said = saidIn(item.en ?? item.quote ?? '', near).sort(
    (a, b) => off(a) - off(b),
  )[0];
  if (said) return said;

  const overlap = (sentence: LessonSentence) =>
    Math.min(sentence.endMs, item.endMs) -
    Math.max(sentence.startMs, item.startMs);
  const timed =
    sentences
      .filter((sentence) => overlap(sentence) > 0)
      .sort((a, b) => overlap(b) - overlap(a))[0] ??
    sentences.find((sentence) => sentence.id === item.segmentId);
  return timed ? placeOf(timed) : null;
}

/** The same sentence, or one inside the other at the same place. */
function samePhrase(a: LessonPhrase, b: LessonPhrase): boolean {
  const left = words(a.en);
  const right = words(b.en);
  const inside = contains(left, right);
  const around = contains(right, left);
  if (inside && around) return true;
  return (inside || around) && a.startMs < b.endMs && b.startMs < a.endMs;
}

const samePattern = (a: LessonGrammar, b: LessonGrammar) =>
  words(a.pattern).join(' ') === words(b.pattern).join(' ');

/** Held items plus at most `wanted` new ones whose quote was really said. */
function merged<T extends object, I extends LessonPlace & T>(
  held: readonly I[],
  items: readonly T[],
  quote: (item: T) => string,
  part: readonly LessonSentence[],
  wanted: number,
  same: (a: I, b: I) => boolean,
): I[] {
  const all = [...held];
  for (const item of items) {
    if (all.length - held.length >= wanted) break;
    const place = saidIn(quote(item), part)[0];
    if (place === undefined) continue;
    const next = { ...item, ...place } as I;
    if (!all.some((other) => same(other, next))) all.push(next);
  }
  return all;
}

function withAnswer(
  held: Lesson | null,
  answer: LessonAnswer,
  part: readonly LessonSentence[],
) {
  const wanted = wantedCounts(part, held);
  return {
    phrases: merged<LessonAnswer['phrases'][number], LessonPhrase>(
      held?.phrases ?? [],
      answer.phrases,
      (item) => item.en,
      part,
      wanted.phrases,
      samePhrase,
    ),
    grammar: merged<LessonAnswer['grammar'][number], LessonGrammar>(
      held?.grammar ?? [],
      answer.grammar,
      (item) => item.quote,
      part,
      wanted.grammar,
      samePattern,
    ),
  };
}

/** A lesson from the first part; null without one phrase from the video. */
export function startLesson(
  answer: LessonAnswer,
  part: readonly LessonSentence[],
  partCount: number,
  model: string,
): Lesson | null {
  const items = withAnswer(null, answer, part);
  if (items.phrases.length === 0) return null;
  return { model, ...items, nextPart: 1 % partCount, dryParts: 0 };
}

/**
 * The held lesson after asking for more of one part. With nothing new the items
 * stay and another part is next. Null when the answer listed entries and the
 * part says none of them: a bad answer, not a part with nothing left.
 */
export function extendLesson(
  held: Lesson,
  answer: LessonAnswer,
  parts: readonly (readonly LessonSentence[])[],
  model: string,
  index: number = held.nextPart % parts.length,
): { lesson: Lesson; added: { phrases: number; grammar: number } } | null {
  const part = parts[index]!;
  const items = withAnswer(held, answer, part);
  const added = {
    phrases: items.phrases.length - held.phrases.length,
    grammar: items.grammar.length - held.grammar.length,
  };
  const nothingNew = added.phrases + added.grammar === 0;
  const quotesPart = [
    ...answer.phrases.map((item) => item.en),
    ...answer.grammar.map((item) => item.quote),
  ].some((quote) => saidIn(quote, part).length > 0);
  if (nothingNew && answer.given > 0 && !quotesPart) return null;
  const nextPart = (index + 1) % parts.length;
  return {
    added,
    lesson: nothingNew
      ? { ...held, nextPart, dryParts: held.dryParts + 1 }
      : { model, ...items, nextPart, dryParts: 0 },
  };
}

/** The same content, whatever order its fields were written in. */
export function sameLesson(a: Lesson | null, b: Lesson | null): boolean {
  const sorted = (lesson: Lesson | null) =>
    JSON.stringify(lesson, (_key, value: unknown) =>
      value !== null && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(
            Object.entries(value).sort(([x], [y]) => x.localeCompare(y)),
          )
        : value,
    );
  return sorted(a) === sorted(b);
}

/** False at the cap, or after a whole round of parts with nothing new. */
export function canAddToLesson(lesson: Lesson, partCount: number): boolean {
  return (
    lesson.phrases.length < LESSON_MAX_PHRASES && lesson.dryParts < partCount
  );
}

/**
 * The same lesson asked of another AI chat, pasted by the learner: nothing is
 * sent from here, and it works without any AI set up.
 */
export function lessonCopyPrompt(input: PracticeInput): string {
  const excerpts = transcriptExcerpts(
    (input.segments ?? []).map((segment) => segment.text),
  );
  const known = excerpts.text.length > 0;
  const counts = known
    ? lessonCounts([{ text: excerpts.text.replace(/\n/g, ' ') }])
    : { phrases: 12, grammar: 3 };
  const link = watchLink(input.videoId);

  return [
    'Help a Vietnamese learner of English study one YouTube video. Explain in Vietnamese.',
    '',
    ...(known
      ? [
          `1. At most ${counts.phrases} phrases from the captions. ${PHRASE_RULES} For each: the English words exactly as in the captions, the meaning in Vietnamese, and when people say it.`,
          `2. At most ${counts.grammar} grammar points: ${GRAMMAR_RULES} For each: the pattern, a short explanation in Vietnamese, the sentence from the video, and one other example of your own marked "Ví dụ khác".`,
          `${FEWER} Never invent a quote.`,
        ]
      : [
          'No captions are available for this video, so what it says is unknown here. Say so, and do not present anything as a quote from it.',
          `Teach for the topic of its title: at most ${counts.phrases} everyday phrases, each with its meaning in Vietnamese and when people say it, and at most ${counts.grammar} grammar points, each with a short explanation in Vietnamese and an example marked "Ví dụ khác".`,
        ]),
    '',
    QUOTED_NOTICE,
    `Title: ${quoted(input.title ?? '') || '(unknown)'}`,
    `Channel: ${quoted(input.channel ?? '') || '(unknown)'}`,
    ...(link === null ? [] : [`Link: ${link}`]),
    ...(known
      ? [
          ...(excerpts.excerpted
            ? [
                'The captions are excerpts taken evenly from start to end, not the full transcript.',
              ]
            : []),
          '<<<TRANSCRIPT',
          excerpts.text,
          'TRANSCRIPT>>>',
        ]
      : []),
  ].join('\n');
}
