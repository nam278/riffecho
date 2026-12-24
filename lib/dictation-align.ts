/**
 * One weighted word alignment between the sentence and what was typed or
 * heard (design spec "Chấm và diff"). Groups of words can match each other
 * (`I'm` / `I am`, `$20` / `twenty dollars`); the word rules live in
 * `lib/dictation-words.ts`. Pure.
 */

import {
  CENSORED_KEY,
  isNearMiss,
  numberReadings,
  readings,
  isMisspelling,
} from './dictation-words';

export type AlignWord = {
  /** Comparable form: lowercased, apostrophe-free, US spelling. */
  key: string;
  display: string;
};

export type AlignedKind = 'correct' | 'near' | 'wrong' | 'missing' | 'ignored';

export type Alignment = {
  /** One per original word. */
  kinds: AlignedKind[];
  /** For each typed word: it matched, was paired or absorbed, or neither. */
  typed: Array<'matched' | 'used' | 'unused'>;
};

/** Longest run on either side of a group. */
const MAX_GROUP = 5;
/** A large number said in words against its digits. */
const MAX_NUMBER_GROUP = 14;
/** Longest run whose letters may join into one word. */
const MAX_JOIN = 3;
const MAX_READINGS = 64;

/** Scores per original word; a group is worth a little less than exact. */
const SCORE = {
  match: 100,
  near: 60,
  /** A repeat the learner left out, or a bleeped word taking a typed one. */
  forgiven: 2,
  /** Pairing two different words beats reading them as missing plus extra. */
  wrong: 1,
  /** A typed word left over, so a group that takes it in wins. */
  extra: -2,
} as const;

type Run = {
  readings: ReadonlySet<string>;
  /** Some word in the run can be said another way. */
  varied: boolean;
  /** The letters run together, or null when the run has other characters. */
  letters: string | null;
  numbers: readonly string[];
  censored: boolean;
};

function describeRun(words: readonly AlignWord[]): Run {
  let joined = [''];
  let varied = false;
  for (const word of words) {
    const options = readings(word.key, word.display);
    varied ||= options.length > 1;
    joined = joined
      .flatMap((prefix) =>
        options.map((option) => (prefix ? `${prefix} ${option}` : option)),
      )
      .slice(0, MAX_READINGS);
  }
  const keys = words.map((word) => word.key);
  const letters = keys.join('');
  return {
    readings: new Set(joined),
    varied,
    letters: /^\p{L}+$/u.test(letters) ? letters : null,
    numbers: numberReadings(keys),
    censored: keys.includes(CENSORED_KEY),
  };
}

/** `runs[start][length - 1]`, filled on demand. */
function runCache(words: readonly AlignWord[]) {
  const cache: Run[][] = words.map(() => []);
  return (start: number, length: number): Run =>
    (cache[start]![length - 1] ??= describeRun(
      words.slice(start, start + length),
    ));
}

const shares = (first: Iterable<string>, second: ReadonlySet<string>) => {
  for (const item of first) {
    if (second.has(item)) return true;
  }
  return false;
};

function sameRun(
  first: Run,
  second: Run,
  firstLength: number,
  secondLength: number,
): boolean {
  if (first.censored || second.censored) {
    return false;
  }
  if (
    first.numbers.length > 0 &&
    shares(first.numbers, new Set(second.numbers))
  ) {
    return true;
  }
  if (firstLength > MAX_GROUP || secondLength > MAX_GROUP) {
    return false;
  }
  if ((first.varied || second.varied) && shares(first.readings, second.readings)) {
    return true;
  }
  return (
    Math.min(firstLength, secondLength) === 1 &&
    Math.max(firstLength, secondLength) <= MAX_JOIN &&
    first.letters !== null &&
    first.letters === second.letters
  );
}

/** A capitalised word that does not open a sentence. */
function isName(words: readonly AlignWord[], index: number): boolean {
  const word = words[index]!.display;
  return (
    index > 0 &&
    /^\p{Lu}/u.test(word) &&
    !/['’‘`´]\p{L}/u.test(word) &&
    !/[.?!]\s*$/u.test(words[index - 1]!.display)
  );
}

type Step = {
  originals: number;
  typed: number;
  kind: AlignedKind;
};

export function alignWords(
  original: readonly AlignWord[],
  typed: readonly AlignWord[],
): Alignment {
  const n = original.length;
  const m = typed.length;
  const originalRun = runCache(original);
  const typedRun = runCache(typed);
  const isDigits = (word: AlignWord) => /\p{N}/u.test(word.key);
  /** `end` closes a pair of words that says the pair before it again. */
  const pairAgain = (end: number) =>
    end >= 3 &&
    end < n &&
    original[end]!.key === original[end - 2]!.key &&
    original[end - 1]!.key === original[end - 3]!.key;
  const repeat = original.map(
    (word, index) =>
      (index > 0 && original[index - 1]!.key === word.key) ||
      pairAgain(index) ||
      pairAgain(index + 1),
  );

  const best = Array.from({ length: n + 1 }, () =>
    new Array<number>(m + 1).fill(0),
  );
  const steps: Step[][] = Array.from({ length: n + 1 }, () => []);

  for (let i = n; i >= 0; i -= 1) {
    for (let j = m; j >= 0; j -= 1) {
      if (i === n && j === m) continue;
      let score = Number.NEGATIVE_INFINITY;
      const consider = (
        originals: number,
        typedCount: number,
        kind: AlignedKind,
        points: number,
      ) => {
        const total = points + best[i + originals]![j + typedCount]!;
        // Strictly greater: on a tie the step tried first wins.
        if (total > score) {
          score = total;
          steps[i]![j] = { originals, typed: typedCount, kind };
        }
      };

      if (i < n && j < m) {
        const word = original[i]!;
        const censored = word.key === CENSORED_KEY;
        if (
          !censored &&
          (word.key === typed[j]!.key ||
            sameRun(originalRun(i, 1), typedRun(j, 1), 1, 1))
        ) {
          consider(1, 1, 'correct', SCORE.match);
        } else if (
          !censored &&
          isNearMiss(word.key, typed[j]!.key, isName(original, i))
        ) {
          consider(1, 1, 'near', SCORE.near);
        }

        // `alot`: the letters of `a lot` run together, but a slip, not exact.
        const slipOfTwo =
          i + 1 < n &&
          isMisspelling(`${word.key} ${original[i + 1]!.key}`, typed[j]!.key);
        if (slipOfTwo) consider(2, 1, 'near', SCORE.near * 2);

        for (let a = 1; a <= MAX_NUMBER_GROUP && i + a <= n; a += 1) {
          for (let b = 1; b <= MAX_NUMBER_GROUP && j + b <= m; b += 1) {
            const long = a > MAX_GROUP || b > MAX_GROUP;
            if ((a === 1 && b === 1) || (long && a > 1 && b > 1)) continue;
            if (slipOfTwo && a === 2 && b === 1) continue;
            // A long run only ever stands for one number in digits.
            if (long && !isDigits(a === 1 ? word : typed[j]!)) continue;
            if (sameRun(originalRun(i, a), typedRun(j, b), a, b)) {
              consider(a, b, 'correct', SCORE.match * a - 1);
            }
          }
        }

        if (censored) consider(1, 1, 'ignored', SCORE.forgiven);
        else consider(1, 1, 'wrong', SCORE.wrong);
      }
      if (i < n) {
        if (original[i]!.key === CENSORED_KEY) consider(1, 0, 'ignored', 0);
        else if (repeat[i]) consider(1, 0, 'ignored', SCORE.forgiven);
        else consider(1, 0, 'missing', 0);
      }
      if (j < m) consider(0, 1, 'missing', SCORE.extra);
      best[i]![j] = score;
    }
  }

  const kinds: AlignedKind[] = [];
  const used: Alignment['typed'] = new Array(m).fill('unused');
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    const step = steps[i]![j]!;
    for (let index = 0; index < step.originals; index += 1) {
      kinds.push(step.kind);
    }
    if (step.originals > 0) {
      const state =
        step.kind === 'correct' || step.kind === 'near' ? 'matched' : 'used';
      used.fill(state, j, j + step.typed);
    }
    i += step.originals;
    j += step.typed;
  }

  return { kinds, typed: used };
}
