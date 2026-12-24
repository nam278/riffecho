/**
 * When two ways of writing speech are the same words (owner decision
 * 2026-12-24, design spec "Chấm và diff"): contractions, spelling, numbers,
 * what is never graded and what counts as a near miss. Pure text rules; the
 * alignment that uses them is in `lib/dictation-align.ts`.
 *
 * Every `key` here is a lowercased word without apostrophes.
 */

/* Fillers and censored words ------------------------------------------------ */

const FILLERS: ReadonlySet<string> = new Set(
  'um umm uhm uh uhh erm er hmm hm mm mmm uhhuh mhm'.split(' '),
);
/** `uh-huh`, `mm-hmm`: the second half is a filler only after the first. */
const FILLER_TAILS: ReadonlySet<string> = new Set(['huh', 'hmm']);
const FILLER_HEADS: ReadonlySet<string> = new Set(['uh', 'mm', 'mhm', 'hmm']);

export function isFiller(key: string, previousKey: string | undefined): boolean {
  return (
    FILLERS.has(key) ||
    (FILLER_TAILS.has(key) &&
      previousKey !== undefined &&
      FILLER_HEADS.has(previousKey))
  );
}

/** Key of the `[ __ ]` token a caption writes for a bleeped word. */
export const CENSORED_KEY = '__';

/* Spelling ------------------------------------------------------------------ */

const SPELLINGS: Readonly<Record<string, string>> = {
  aeroplane: 'airplane',
  catalogue: 'catalog',
  cheque: 'check',
  defence: 'defense',
  dialogue: 'dialog',
  grey: 'gray',
  jewellery: 'jewelry',
  licence: 'license',
  maths: 'math',
  mum: 'mom',
  offence: 'offense',
  practise: 'practice',
  programme: 'program',
  programmes: 'programs',
  pyjamas: 'pajamas',
  storey: 'story',
  tyre: 'tire',
  tyres: 'tires',
};

/**
 * UK to US by closed stems or a suffix long enough to be safe (never `four`,
 * `your`, `rise`). Both sides go through it, so an odd result is harmless.
 */
export function usSpelling(key: string): string {
  return (
    SPELLINGS[key] ??
    key
      .replace(
        /^(col|fav|flav|hon|hum|lab|neighb|behavi|harb|rum|vap|sav|od|vig|endeav|arm|cand|clam|ferv|parl|splend|tum|val)our(s|ed|ing|ite|ites|able|ful|hood)?$/u,
        '$1or$2',
      )
      .replace(
        /^(cent|met|lit|theat|fib|calib|meag|somb|spect|kilomet|centimet|millimet)re(s?)$/u,
        '$1er$2',
      )
      .replace(
        /^(travel|cancel|model|label|level|fuel|signal|counsel)l(ed|ing|er|ers|or|ors)$/u,
        '$1$2',
      )
      .replace(/^(.{3,}?)([iy])s(e|ed|es|er|ers|ing|ation|ations)$/u, '$1$2z$3')
  );
}

/* Contractions, symbols and abbreviations ----------------------------------- */

const NEGATIONS: Readonly<Record<string, readonly string[]>> = {
  aint: ['am not', 'is not', 'are not', 'has not', 'have not'],
  arent: ['are not'],
  cannot: ['can not'],
  cant: ['can not', 'cannot'],
  couldnt: ['could not'],
  didnt: ['did not'],
  doesnt: ['does not'],
  dont: ['do not'],
  hadnt: ['had not'],
  hasnt: ['has not'],
  havent: ['have not'],
  isnt: ['is not'],
  mustnt: ['must not'],
  neednt: ['need not'],
  shouldnt: ['should not'],
  wasnt: ['was not'],
  werent: ['were not'],
  wont: ['will not'],
  wouldnt: ['would not'],
};

/** Words that turn a sentence around, with or without their apostrophe. */
const DENIALS: ReadonlySet<string> = new Set([
  ...Object.keys(NEGATIONS),
  ...'not no never none nothing nobody dunno darent mightnt oughtnt shant'.split(
    ' ',
  ),
]);

export function isNegation(key: string): boolean {
  return DENIALS.has(key);
}

/**
 * Readings that need no apostrophe. `were`, `well`, `its`, `ill`, `shed` and
 * the like are ordinary words, so only their apostrophe forms expand.
 */
const EXPANSIONS: Readonly<Record<string, readonly string[]>> = {
  ...NEGATIONS,
  im: ['i am'],
  ive: ['i have'],
  youre: ['you are'],
  theyre: ['they are'],
  youve: ['you have'],
  weve: ['we have'],
  theyve: ['they have'],
  youll: ['you will'],
  theyll: ['they will'],
  itll: ['it will'],
  thatll: ['that will'],
  youd: ['you would', 'you had'],
  theyd: ['they would', 'they had'],
  hes: ['he is', 'he has'],
  shes: ['she is', 'she has'],
  thats: ['that is', 'that has'],
  whats: ['what is', 'what has'],
  whos: ['who is', 'who has'],
  heres: ['here is'],
  theres: ['there is', 'there has'],
  wheres: ['where is', 'where has'],
  hows: ['how is', 'how has'],
  lets: ['let us'],
  gonna: ['going to'],
  wanna: ['want to'],
  gotta: ['got to'],
  kinda: ['kind of'],
  sorta: ['sort of'],
  outta: ['out of'],
  cause: ['because'],
  cuz: ['because'],
  cos: ['because'],
  coz: ['because'],
  till: ['until'],
  til: ['until'],
  alright: ['all right'],
  /** `rock 'n' roll`. */
  n: ['and'],
  em: ['them'],
  lemme: ['let me'],
  gimme: ['give me'],
  dunno: ['dont know', 'do not know'],
  yall: ['you all'],
  '&': ['and'],
  ok: ['okay'],
  mr: ['mister'],
  mrs: ['missus'],
  dr: ['doctor'],
  vs: ['versus'],
  etc: ['et cetera', 'etcetera'],
};

const APOSTROPHE_SUFFIXES: Readonly<Record<string, readonly string[]>> = {
  s: ['is', 'has'],
  d: ['would', 'had', 'did'],
  ll: ['will'],
  ve: ['have'],
  re: ['are'],
  m: ['am'],
};

const SUFFIXED_WORD = /^(\p{L}+)['’‘`´](s|d|ll|ve|re|m)(?!\p{L})/iu;

/** Every way to say one written word, itself first. */
export function readings(key: string, display: string): string[] {
  const found = new Set([key, ...(EXPANSIONS[key] ?? [])]);
  const suffixed = SUFFIXED_WORD.exec(display);
  if (suffixed) {
    const base = usSpelling(suffixed[1]!.toLowerCase());
    for (const rest of APOSTROPHE_SUFFIXES[suffixed[2]!.toLowerCase()]!) {
      found.add(`${base} ${rest}`);
    }
  }
  return [...found];
}

/* Numbers ------------------------------------------------------------------- */

const UNITS = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen',
  'seventeen', 'eighteen', 'nineteen',
];
const TENS: Readonly<Record<string, number>> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const SCALES: Readonly<Record<string, number>> = {
  thousand: 1_000,
  million: 1_000_000,
  billion: 1_000_000_000,
};
const ORDINALS: Readonly<Record<string, number>> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7,
  eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13,
  fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17,
  eighteenth: 18, nineteenth: 19, twentieth: 20, thirtieth: 30, fortieth: 40,
  fiftieth: 50, sixtieth: 60, seventieth: 70, eightieth: 80, ninetieth: 90,
  hundredth: 100, thousandth: 1_000, millionth: 1_000_000,
};
const DECADES: Readonly<Record<string, number>> = {
  tens: 10, twenties: 20, thirties: 30, forties: 40, fifties: 50,
  sixties: 60, seventies: 70, eighties: 80, nineties: 90,
};
const CURRENCY_WORDS: Readonly<Record<string, string>> = {
  dollar: '$', dollars: '$', pound: '£', pounds: '£', euro: '€', euros: '€',
};

const has = (table: object, key: string) => Object.hasOwn(table, key);

/** A cardinal written in words, optionally led by digits (`5 million`). */
function cardinal(words: readonly string[]): number | null {
  let total = 0;
  let current = 0;
  let state: 'start' | 'digits' | 'unit' | 'tens' | 'hundred' | 'scale' | 'and' =
    'start';

  for (const [index, word] of words.entries()) {
    const unit = UNITS.indexOf(word);
    if (index === 0 && /^\d+(\.\d+)?$/u.test(word)) {
      current = Number(word);
      state = 'digits';
    } else if (
      index === 0 &&
      word === 'a' &&
      (words[1] === 'hundred' || has(SCALES, words[1] ?? ''))
    ) {
      current = 1;
      state = 'unit';
    } else if (unit >= 0) {
      if (state === 'unit' || state === 'digits') return null;
      if (state === 'tens' && (unit === 0 || unit > 9)) return null;
      if (unit === 0 && words.length > 1) return null;
      current += unit;
      state = 'unit';
    } else if (has(TENS, word)) {
      if (state === 'unit' || state === 'tens' || state === 'digits') return null;
      current += TENS[word]!;
      state = 'tens';
    } else if (word === 'hundred') {
      if (state === 'hundred' || current >= 100) return null;
      current = (current || 1) * 100;
      state = 'hundred';
    } else if (has(SCALES, word)) {
      if (state === 'scale' || state === 'and') return null;
      total += (current || 1) * SCALES[word]!;
      current = 0;
      state = 'scale';
    } else if (
      word === 'and' &&
      (state === 'hundred' || state === 'scale') &&
      index < words.length - 1
    ) {
      state = 'and';
    } else {
      return null;
    }
  }

  // Digits times a scale (`1.1 million`) must not keep float noise.
  return state === 'start' ? null : Math.round((total + current) * 1e3) / 1e3;
}

/** 10 to 99, said as one group. */
function twoDigits(words: readonly string[]): number | null {
  const [first = '', second = ''] = words;
  if (words.length === 1) {
    const unit = UNITS.indexOf(first);
    return unit >= 10 ? unit : has(TENS, first) ? TENS[first]! : null;
  }
  const unit = UNITS.indexOf(second);
  return words.length === 2 && has(TENS, first) && unit >= 1 && unit <= 9
    ? TENS[first]! + unit
    : null;
}

/** The second half of a year or a time: `nineteen`, `oh five`. */
function trailingPair(words: readonly string[]): number | null {
  if (words.length === 2 && words[0] === 'oh') {
    const unit = UNITS.indexOf(words[1]!);
    return unit >= 1 && unit <= 9 ? unit : null;
  }
  return twoDigits(words);
}

function ordinal(words: readonly string[]): number | null {
  const last = words[words.length - 1]!;
  if (!has(ORDINALS, last)) return null;
  const value = ORDINALS[last]!;
  if (words.length === 1) return value;
  const prefix = cardinal(words.slice(0, -1));
  return prefix !== null && prefix % (value < 10 ? 10 : 100) === 0
    ? prefix + value
    : null;
}

function decimal(words: readonly string[]): number | null {
  const point = words.indexOf('point');
  if (point < 1 || point === words.length - 1) return null;
  const whole = cardinal(words.slice(0, point));
  const digits = words.slice(point + 1).map((word) => UNITS.indexOf(word));
  if (whole === null || digits.some((digit) => digit < 0 || digit > 9)) {
    return null;
  }
  return Number(`${whole}.${digits.join('')}`);
}

/** `one point five million`. */
function scaledDecimal(words: readonly string[]): number | null {
  const scale = SCALES[words[words.length - 1] ?? ''];
  const value = scale === undefined ? null : decimal(words.slice(0, -1));
  return value === null ? null : Math.round(value * scale!);
}

const amount = (words: readonly string[]): number | null =>
  cardinal(words) ?? decimal(words) ?? scaledDecimal(words);

/** Decades written out in full; a 1900s one is also said short (`the 90s`). */
function decadeKeys(year: number): string[] {
  const short = year % 100;
  return Math.floor(year / 100) === 19 && short >= 10
    ? [`d:${year}`, `d:${short}`]
    : [`d:${year}`];
}

/** `nineties`, `nineteen nineties`, `eighteen hundreds`, `two thousands`. */
function decadeReadings(words: readonly string[]): string[] {
  const last = words[words.length - 1]!;
  const head = words.slice(0, -1);
  if (last === 'thousands') {
    return head.length === 1 && head[0] === 'two' ? ['d:2000'] : [];
  }
  const value = last === 'hundreds' ? 0 : DECADES[last];
  if (value === undefined) return [];
  if (head.length === 0) return value >= 20 ? [`d:${value}`] : [];
  const century = twoDigits(head);
  return century === null ? [] : decadeKeys(century * 100 + value);
}

/** A number read out digit by digit: `nine one one`, `one oh one`. */
function spelledDigits(words: readonly string[]): number | null {
  if (words.length < 3) return null;
  const digits = words.map((word) => (word === 'oh' ? 0 : UNITS.indexOf(word)));
  return digits[0]! > 0 && digits.every((digit) => digit >= 0 && digit <= 9)
    ? Number(digits.join(''))
    : null;
}

function digitKeys(word: string): string[] {
  let match = /^([$£€])(\d+(?:\.\d+)?)$/u.exec(word);
  if (match) return [`${match[1]}:${Number(match[2])}`];
  match = /^(\d+(?:\.\d+)?)%$/u.exec(word);
  if (match) return [`%:${Number(match[1])}`];
  match = /^(\d{1,2}):(\d{2})$/u.exec(word);
  if (match) return [`t:${Number(match[1])}:${match[2]}`];
  match = /^(\d{4})s$/u.exec(word);
  if (match) return decadeKeys(Number(match[1]));
  match = /^(\d{2})s$/u.exec(word);
  if (match) return [`d:${Number(match[1])}`];
  match = /^(\d+)(?:st|nd|rd|th)$/u.exec(word);
  if (match) return [`o:${Number(match[1])}`];
  return /^\d+(?:\.\d+)?$/u.test(word) ? [`n:${Number(word)}`] : [];
}

/**
 * The numbers a run of words can mean, tagged by kind (`n` plain or year, `o`
 * ordinal, `t` time, `d` decade, `%`, currency). Runs that share a tag are the
 * same.
 */
export function numberReadings(words: readonly string[]): string[] {
  const found = words.length === 1 ? digitKeys(words[0]!) : [];
  const last = words[words.length - 1]!;
  const head = words.slice(0, -1);

  if (has(CURRENCY_WORDS, last) && head.length > 0) {
    const value = amount(head);
    if (value !== null) found.push(`${CURRENCY_WORDS[last]}:${value}`);
  }
  const symbol = /^([$£€])(\d+(?:\.\d+)?)$/u.exec(words[0]!);
  if (symbol && words.length === 2 && has(SCALES, last)) {
    found.push(`${symbol[1]}:${Number(symbol[2]) * SCALES[last]!}`);
  }
  const percentWords =
    last === 'percent' ? 1 : last === 'cent' && words.at(-2) === 'per' ? 2 : 0;
  if (percentWords > 0 && words.length > percentWords) {
    const rest = words.slice(0, -percentWords);
    const value = amount(rest);
    if (value !== null) found.push(`%:${value}`);
  }

  const plain = amount(words) ?? spelledDigits(words);
  if (plain !== null) found.push(`n:${plain}`);
  const nth = ordinal(words);
  if (nth !== null) found.push(`o:${nth}`);
  found.push(...decadeReadings(words));
  if (last === 'oclock' && head.length > 0) {
    const hour = cardinal(head);
    if (hour !== null && hour >= 1 && hour <= 24) found.push(`t:${hour}:00`);
  }

  for (let split = 1; split <= 2 && split < words.length; split += 1) {
    const first = words.slice(0, split);
    const second = trailingPair(words.slice(split));
    if (second === null) continue;
    const century = twoDigits(first);
    if (century !== null) found.push(`n:${century * 100 + second}`);
    const hour = cardinal(first);
    if (hour !== null && hour >= 1 && hour <= 24 && second < 60) {
      found.push(`t:${hour}:${String(second).padStart(2, '0')}`);
    }
  }

  return found;
}

/* Near misses --------------------------------------------------------------- */

/**
 * Common slips of the finger (owner decision 2026-12-24): a closed list of
 * non-words, each near only the word or words it is a slip of. Never add a real
 * word, or a slip that would cross a negation or an opposite.
 */
const MISSPELLINGS: Readonly<Record<string, readonly string[]>> = {
  wich: ['which'],
  ther: ['there', 'their'],
  whith: ['with', 'which'],
  shoud: ['should'],
  woud: ['would'],
  coud: ['could'],
  befor: ['before'],
  throught: ['through', 'thought'],
  betwen: ['between'],
  anothr: ['another'],
  witout: ['without'],
  nver: ['never'],
  becase: ['because'],
  nothin: ['nothing'],
  thier: ['their'],
  becuase: ['because'],
  freind: ['friend'],
  recieve: ['receive'],
  beleive: ['believe'],
  wierd: ['weird'],
  definately: ['definitely'],
  untill: ['until'],
  tommorow: ['tomorrow'],
  realy: ['really'],
  alot: ['a lot'],
};

/** Whether `typed` is a listed slip for `original` (words space-separated). */
export function isMisspelling(original: string, typed: string): boolean {
  return (
    Object.hasOwn(MISSPELLINGS, typed) &&
    MISSPELLINGS[typed]!.includes(original)
  );
}

/** Words that sound like a number but are not one. */
const NUMBER_SOUNDALIKES: ReadonlySet<string> = new Set([
  'for', 'fore', 'to', 'too', 'won', 'ate',
]);

const isNumberWord = (key: string) =>
  cardinal([key]) !== null || has(ORDINALS, key);

const words = (list: string): ReadonlySet<string> => new Set(list.split(' '));

/**
 * Short words that carry the grammar, and the commonest verb forms: one letter
 * apart is a different word, not a slip.
 */
const COMMON_WORDS = words(
  'a about above after again all also am an and another any are around as at ' +
    'back be because been before being below between both but by came can ' +
    'come could did do does done down each either else even ever every few ' +
    'for from gave get give go gone got had has have he her here hers him ' +
    'his how i if in into is it its just less like made make many may me ' +
    'might mine more most much must my near neither never next no none nor ' +
    'not now of off on once one only onto or other our ours out over own ' +
    'quite rather said same saw say see shall she should since so some such ' +
    'take than that the their theirs them then there these they thing this ' +
    'those though through thus till to too took under until up upon us very ' +
    'want was way we well went were what when where whether which while who ' +
    'whom whose why will with within without would yes yet you your yours',
);

const NEGATIVE_PREFIXES = ['un', 'in', 'im', 'ir', 'il', 'dis', 'non'];
const INCREASE = words('increase increases increased increasing');
const DECREASE = words('decrease decreases decreased decreasing');
/** Members of one of these are different things, however alike they look. */
const CALENDAR = [
  words('monday tuesday wednesday thursday friday saturday sunday'),
  words(
    'january february march april may june july august september october ' +
      'november december',
  ),
];

/** Two words that say something else, however few letters apart. */
function isOpposite(first: string, second: string): boolean {
  const negates = (long: string, short: string) =>
    NEGATIVE_PREFIXES.some((prefix) => {
      if (!long.startsWith(prefix) || long.length < prefix.length + 3) {
        return false;
      }
      const rest = stems(long.slice(prefix.length));
      return [...stems(short)].some((stem) => rest.has(stem));
    });
  const singular = (word: string) => word.replace(/s$/u, '');
  return (
    negates(first, second) ||
    negates(second, first) ||
    (INCREASE.has(first) && DECREASE.has(second)) ||
    (DECREASE.has(first) && INCREASE.has(second)) ||
    CALENDAR.some(
      (names) =>
        names.has(singular(first)) &&
        names.has(singular(second)) &&
        singular(first) !== singular(second),
    )
  );
}

/** The word and what is left without an inflection ending, 3 letters or more. */
function stems(word: string): Set<string> {
  const found = new Set([word]);
  for (const ending of ['s', 'es', 'ed', 'd', 'ing']) {
    const base = word.slice(0, -ending.length);
    if (!word.endsWith(ending) || base.length < 3) continue;
    found.add(base);
    if (ending === 'ed' || ending === 'ing') {
      found.add(`${base}e`);
      if (/([^aeiou])\1$/u.test(base) && base.length > 3) {
        found.add(base.slice(0, -1));
      }
    }
  }
  return found;
}

function editDistance(first: string, second: string): number {
  let previous = Array.from({ length: second.length + 1 }, (_, index) => index);
  for (let i = 1; i <= first.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= second.length; j += 1) {
      current[j] = Math.min(
        previous[j]! + 1,
        current[j - 1]! + 1,
        previous[j - 1]! + (first[i - 1] === second[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[second.length]!;
}

/**
 * A slip worth highlighting but not marking wrong: a listed misspelling, an
 * inflection of the same word, one edit from 4 letters, two from 8, or up to a third of a name's
 * letters. Never for numbers, negations or opposites, and no edits at all when
 * either word is a common one.
 */
export function isNearMiss(
  original: string,
  typed: string,
  isName: boolean,
): boolean {
  if (/\p{N}/u.test(original + typed)) return false;
  if (isMisspelling(original, typed)) return true;
  if (isNegation(original) || isNegation(typed)) return false;
  if (isOpposite(original, typed)) return false;
  if (
    isNumberWord(original) &&
    (isNumberWord(typed) || NUMBER_SOUNDALIKES.has(typed))
  ) {
    return false;
  }

  const typedStems = stems(typed);
  if ([...stems(original)].some((stem) => stem.length >= 3 && typedStems.has(stem))) {
    return true;
  }
  if (COMMON_WORDS.has(original) || COMMON_WORDS.has(typed)) return false;
  const length = original.length;
  const allowed = Math.max(
    length >= 8 ? 2 : length >= 4 ? 1 : 0,
    isName ? Math.floor(length / 3) : 0,
  );
  return allowed > 0 && editDistance(original, typed) <= allowed;
}
