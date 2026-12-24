/**
 * Fair checking (owner decision 2026-12-24, design spec "Chấm và diff"): a
 * spoken sentence can be written many ways, and audio runs a word or two off
 * the caption.
 */
import { describe, expect, it } from 'vitest';

import {
  checkDictation,
  checkDictationSegment,
  createDictationSession,
  dictationRightWords,
  dictationSummary,
  dictationWordCount,
  type DictationResult,
  type DictationWordKind,
} from '@/lib/dictation';
import {
  dictationGameAccuracy,
  dictationGameCheckedResult,
  isPerfectDictationResult,
} from '@/lib/dictation-game/profile';

function check(
  original: string,
  typed: string,
  ignoreEdgeExtras = false,
): DictationResult {
  const result = checkDictation(original, typed, { ignoreEdgeExtras });
  if (result === null) throw new Error('nothing typed');
  return result;
}

const kinds = (result: DictationResult): DictationWordKind[] =>
  result.words.map((word) => word.kind);

/** Every graded word right and nothing left over. */
function expectAllCorrect(original: string, typed: string) {
  const result = check(original, typed);
  expect({
    typed,
    correct: result.correct,
    near: result.near,
    missing: result.missing,
    wrong: result.wrong,
    extras: result.extras,
  }).toEqual({
    typed,
    correct: result.total,
    near: 0,
    missing: 0,
    wrong: 0,
    extras: [],
  });
}

/** A pair that must hold written either way. */
function bothWays(pairs: Array<[string, string]>) {
  it.each(pairs)('%s = %s', (first, second) => {
    expectAllCorrect(first, second);
    expectAllCorrect(second, first);
  });
}

describe('contractions', () => {
  bothWays([
    ["I'm here", 'I am here'],
    ["don't stop", 'do not stop'],
    ["it's cold", 'it is cold'],
    ["it's been fun", 'it has been fun'],
    ["we'll see", 'we will see'],
    ["they've gone", 'they have gone'],
    ["he'd go", 'he would go'],
    ["he'd gone", 'he had gone'],
    ["I can't go", 'I cannot go'],
    ['I cannot go', 'I can not go'],
    ["I won't go", 'I will not go'],
    ["let's go", 'let us go'],
    ["we're gonna win", 'we are going to win'],
    ['I wanna know', 'I want to know'],
    ['I gotta run', 'I got to run'],
    ['it is kinda odd', 'it is kind of odd'],
    ["'cause I said so", 'because I said so'],
    ["tell 'em now", 'tell them now'],
    ['lemme see', 'let me see'],
    ['I dunno why', "I don't know why"],
    ["I'm sure", 'Im sure'],
    ["don't", 'dont'],
    ["they've", 'theyve'],
    ["the dog's gone", 'the dog is gone'],
    ["we're late", 'were late'],
    ["we'll try", 'well try'],
    ["it's fine", 'its fine'],
  ]);
});

describe('joined and split words', () => {
  bothWays([
    ['every day matters', 'everyday matters'],
    ['a non-procrastinator', 'a nonprocrastinator'],
    ['ice cream please', 'icecream please'],
    ['the U.S. team', 'the US team'],
  ]);
});

describe('numbers', () => {
  bothWays([
    ['I have 25 cats', 'I have twenty five cats'],
    ['I have 25 cats', 'I have twenty-five cats'],
    ['it costs 1,000 now', 'it costs 1000 now'],
    ['it costs 1,000 now', 'it costs one thousand now'],
    ['0 chance', 'zero chance'],
    ['a 100 times', 'a hundred times'],
    ['about 2,500,000 people', 'about two million five hundred thousand people'],
    ['about 345,678 miles', 'about three hundred and forty five thousand six hundred and seventy eight miles'],
    ['5 million views', 'five million views'],
    ['the 1st time', 'the first time'],
    ['the 21st century', 'the twenty first century'],
    ['back in 2019', 'back in twenty nineteen'],
    ['back in 1905', 'back in nineteen oh five'],
    ['born in 1984', 'born in nineteen eighty four'],
    ['pay $20 now', 'pay twenty dollars now'],
    ['lost $5 million', 'lost five million dollars'],
    ['up 5% today', 'up five percent today'],
    ['up 5% today', 'up five per cent today'],
    ['meet at 3:30 sharp', 'meet at three thirty sharp'],
    ['it was 3.5 degrees', 'it was three point five degrees'],
  ]);

  it.each([
    ['four of them', 'for of them'],
    ['for of them', 'four of them'],
    ['I have 25 cats', 'I have 52 cats'],
    ['pay $20 now', 'pay twenty now'],
    ['back in 2019', 'back in twenty ninety'],
  ])('keeps %s apart from %s', (original, typed) => {
    const result = check(original, typed);
    expect(result.correct + result.near).toBeLessThan(result.total);
  });
});

describe('symbols, abbreviations and spelling', () => {
  bothWays([
    ['rock & roll', 'rock and roll'],
    ['OK then', 'okay then'],
    ['Mr Smith', 'Mister Smith'],
    ['Mr. and Mrs. Smith', 'mister and missus Smith'],
    ['Dr. Lee', 'Doctor Lee'],
    ['cats vs dogs', 'cats versus dogs'],
    ['pens etc', 'pens et cetera'],
    ['my favourite colour', 'my favorite color'],
    ['they organised it', 'they organized it'],
    ['the city centre', 'the city center'],
    ['travelling light', 'traveling light'],
    ['a grey day', 'a gray day'],
  ]);

  it('never turns four, hour or your into another word', () => {
    expect(check('four hours', 'for hors').correct).toBe(0);
    expect(check('your tour', 'yor tor').correct).toBe(0);
  });
});

describe('words that are not graded', () => {
  it('leaves fillers out of the total, typed or not', () => {
    const skipped = check('So, um, uh-huh, we left.', 'so we left');
    expect(kinds(skipped)).toEqual([
      'correct',
      'ignored',
      'ignored',
      'ignored',
      'correct',
      'correct',
    ]);
    expect(skipped).toMatchObject({ total: 3, correct: 3, missing: 0 });

    const added = check('we left', 'um we er left hmm');
    expect(added).toMatchObject({ total: 2, correct: 2, extras: [] });
    expect(added.ignoredExtras).toEqual([]);
    expect(dictationWordCount('um, we erm left')).toBe(2);
  });

  it('forgives a stutter in the original typed once', () => {
    const once = check('I I think that that works', 'I think that works');
    expect(once).toMatchObject({ total: 4, correct: 4, missing: 0 });
    expect(kinds(once).filter((kind) => kind === 'ignored')).toHaveLength(2);
    expect(check('had had enough', 'had had enough')).toMatchObject({
      total: 3,
      correct: 3,
    });
  });

  it('forgives a repeat of a matched word in the answer', () => {
    expect(check('the cat sat', 'the the cat sat sat')).toMatchObject({
      total: 3,
      correct: 3,
      extras: [],
      ignoredExtras: [],
    });
  });

  it('lets a censored word absorb whatever was typed for it', () => {
    for (const typed of ['what the hell is that', 'what the is that']) {
      const result = check('What the [ __ ] is that?', typed);
      expect(result).toMatchObject({ total: 4, correct: 4, extras: [] });
      expect(result.words[2]).toMatchObject({
        kind: 'ignored',
        display: '[ __ ]',
      });
    }
  });

  it('keeps the original text intact in the diff', () => {
    const original = 'Um, what the [ __ ] is $20?';
    expect(
      check(original, 'what is twenty dollars')
        .words.map((word) => word.separator + word.display)
        .join(''),
    ).toBe(original);
  });

  it('has nothing to grade in a sentence of fillers', () => {
    expect(check('Um, uh.', 'um')).toMatchObject({
      total: 0,
      correct: 0,
      missing: 0,
    });
  });
});

describe('edge slack', () => {
  const eight = 'maybe we should leave before the rain starts';
  const twelve =
    'so then maybe we should all leave before the heavy rain really starts';

  it('forgives one word per edge of a 5 to 9 word sentence', () => {
    const result = check(eight, 'we should leave before the rain', true);
    expect(result).toMatchObject({
      total: 6,
      correct: 6,
      missing: 0,
      edgeForgiven: true,
    });
    expect(kinds(result)[0]).toBe('ignored');
    expect(kinds(result).at(-1)).toBe('ignored');
  });

  it('forgives no more than one there', () => {
    const result = check(eight, 'should leave before the rain starts', true);
    expect(result).toMatchObject({ total: 7, correct: 6, missing: 1 });
  });

  it('forgives two words per edge from 10 words', () => {
    const result = check(
      twelve,
      'maybe we should all leave before the heavy rain',
      true,
    );
    expect(result).toMatchObject({ total: 9, correct: 9, missing: 0 });
  });

  it.each([
    [eight, 'baby we should leave before the rain starts'],
    [eight, 'maybe we should leave before the rain stops'],
    ['one two three four five', 'five two three four one'],
    ['this is the answer today', 'this is the answer yesterday'],
    [
      'they told me it was a big mistake for him',
      'we said me it was a big mistake for him',
    ],
    [
      'I would say that is quite true at all okay',
      'he will say that is quite true at all okay',
    ],
    ['alpha bravo charlie delta echo', 'x bravo charlie delta y'],
  ])('shows a substituted edge word: %s <= %s', (original, typed) => {
    const result = check(original, typed, true);
    expect(result.wrong).toBeGreaterThan(0);
    expect(result.correct).toBeLessThan(result.total);
    expect(result.edgeForgiven).toBeUndefined();
    expect(isPerfectDictationResult(result)).toBe(false);
  });

  it('forgives nothing at an edge where a typed word is left over', () => {
    // Two words heard where one was said: the missing word was not skipped.
    const result = check(eight, 'may bee we should leave before the rain starts', true);
    expect(result.missing + result.wrong).toBeGreaterThan(0);
    expect(result.edgeForgiven).toBeUndefined();
  });

  it.each([
    ['not all of them agree here', 'all of them agree here', 'not'],
    ["don't go into that old house", 'go into that old house', "don't"],
    ['Never go into that old house', 'go into that old house', 'Never'],
    ['nobody saw the man leave here', 'saw the man leave here', 'nobody'],
    ['we found the answer is no', 'we found the answer is', 'no'],
    [
      "I can't go into that old house tonight my friend",
      'go into that old house tonight my friend',
      "can't",
    ],
  ])('never forgives a negation: %s <= %s', (original, typed, negation) => {
    const result = check(original, typed, true);
    expect(result.words.find((word) => word.display === negation)?.kind).toBe(
      'missing',
    );
    expect(isPerfectDictationResult(result)).toBe(false);
  });

  it.each(['never', 'not', 'no', "can't", 'nothing'])(
    'keeps a typed %s outside the sentence as a real extra',
    (negation) => {
      const result = check(
        'we should leave before dark',
        `${negation} we should leave before dark`,
        true,
      );
      expect(result.extras).toEqual([negation]);
      expect(result.ignoredExtras).toEqual([]);
      expect(isPerfectDictationResult(result)).toBe(false);
    },
  );

  it('keeps the count of a forgiven word but is not perfect', () => {
    const result = check('one two three four five', 'one two three four', true);
    expect(result).toMatchObject({
      total: 4,
      correct: 4,
      missing: 0,
      edgeForgiven: true,
    });
    expect(isPerfectDictationResult(result)).toBe(false);
  });

  it('stays perfect with extra words around the sentence', () => {
    const result = check(
      'we should leave before dark',
      'so yeah we should leave before dark okay',
      true,
    );
    expect(result.ignoredExtras).toEqual(['so', 'yeah', 'okay']);
    expect(result.edgeForgiven).toBeUndefined();
    expect(isPerfectDictationResult(result)).toBe(true);
  });

  it('gives nothing to a short sentence', () => {
    expect(check('we should leave', 'should leave', true)).toMatchObject({
      total: 3,
      correct: 2,
      missing: 1,
    });
  });

  it('gives nothing when less than half of the rest is right', () => {
    const result = check(eight, 'completely different words came out here', true);
    expect(result.total).toBe(8);
    expect(result.correct).toBe(0);
  });

  it('is strict with the toggle off', () => {
    expect(check(eight, 'we should leave before the rain')).toMatchObject({
      total: 8,
      correct: 6,
      missing: 2,
    });
  });
});

describe('near misses', () => {
  it.each([
    ['planet', 'planat'],
    ['government', 'goverment'],
    ['government', 'govermant'],
    ['walking', 'walk'],
    ['cats', 'cat'],
    ['stopped', 'stop'],
    ['making', 'make'],
  ])('%s ~ %s', (original, typed) => {
    expect(kinds(check(original, typed))).toEqual(['near']);
  });

  it('gives names a third of their letters', () => {
    expect(kinds(check('ask Siobhan', 'ask Shivohn'))).toEqual([
      'correct',
      'wrong',
    ]);
    expect(kinds(check('ask Kathryn', 'ask Catherin'))).toEqual([
      'correct',
      'wrong',
    ]);
    expect(kinds(check('ask Kathryn', 'ask Cathryne'))).toEqual([
      'correct',
      'near',
    ]);
    // The same distance on an ordinary or a first word is wrong.
    expect(kinds(check('ask kitchen', 'ask kitshun'))).toEqual([
      'correct',
      'wrong',
    ]);
    expect(kinds(check('Kathryn asked', 'Cathryne asked'))).toEqual([
      'wrong',
      'correct',
    ]);
  });

  it.each([
    ['want', "won't"],
    ["can't", 'can'],
    ["couldn't", 'could'],
    ['the', 'thing'],
    ['cat', 'cut'],
    ['this', 'these'],
  ])('%s is not near %s', (original, typed) => {
    expect(kinds(check(original, typed))).toEqual(['wrong']);
  });

  it.each([
    ['they', 'then'],
    ['them', 'then'],
    ['than', 'that'],
    ['these', 'those'],
    ['there', 'where'],
    ['were', 'where'],
    ['when', 'then'],
    ['this', 'his'],
    ['would', 'could'],
    ['some', 'same'],
    ['more', 'mode'],
    ['most', 'must'],
    ['went', 'want'],
    ['with', 'wish'],
    ['will', 'well'],
    ['here', 'hero'],
    ['have', 'gave'],
    ['ever', 'even'],
    ['came', 'come'],
    ['give', 'gave'],
  ])('the common word %s is not near %s', (original, typed) => {
    expect(kinds(check(original, typed))).toEqual(['wrong']);
    expect(kinds(check(typed, original))).toEqual(['wrong']);
  });

  it.each([
    ['want', 'wants'],
    ['wanted', 'want'],
    ['thing', 'things'],
    ['live', 'living'],
  ])('keeps the inflection %s ~ %s', (original, typed) => {
    expect(kinds(check(original, typed))).toEqual(['near']);
  });

  it.each([
    ['possible', 'impossible'],
    ['expected', 'unexpected'],
    ['important', 'unimportant'],
    ['legal', 'illegal'],
    ['regular', 'irregular'],
    ['correct', 'incorrect'],
    ['agreed', 'disagreed'],
    ['stop', 'nonstop'],
    ['increase', 'decrease'],
    ['increased', 'decreased'],
    ['increasing', 'decreases'],
    ['Tuesday', 'Thursday'],
    ['Sunday', 'Monday'],
    ['June', 'July'],
    ['never', 'ever'],
    ['none', 'gone'],
    ['nothing', 'noting'],
    ['cannot', 'carrot'],
  ])('%s is never near %s', (original, typed) => {
    // After another word, so a capitalised one also gets the name allowance.
    expect(kinds(check(`on ${original}`, `on ${typed}`))[1]).toBe('wrong');
    expect(kinds(check(`on ${typed}`, `on ${original}`))[1]).toBe('wrong');
  });

  it('still forgives a slip in a weekday or a month', () => {
    expect(kinds(check('on Thursday', 'on Thursdy'))).toEqual([
      'correct',
      'near',
    ]);
    expect(kinds(check('in September', 'in Septembr'))).toEqual([
      'correct',
      'near',
    ]);
  });

  it.each([
    [
      'I think they would want these there when this went well',
      'I think then could went those where then his want well',
    ],
    [
      'They would never give them some more love',
      'Then could ever gave then same mode live',
    ],
  ])('fails a sentence of look-alike words: %s', (original, typed) => {
    for (const edge of [false, true]) {
      const result = check(original, typed, edge);
      expect(dictationRightWords(result) * 2).toBeLessThan(result.total);
      expect(dictationGameAccuracy(result)).toBeLessThan(0.5);
    }
  });

  it.each([
    ['which', 'wich'],
    ['there', 'ther'],
    ['their', 'ther'],
    ['with', 'whith'],
    ['which', 'whith'],
    ['should', 'shoud'],
    ['would', 'woud'],
    ['could', 'coud'],
    ['before', 'befor'],
    ['through', 'throught'],
    ['thought', 'throught'],
    ['between', 'betwen'],
    ['another', 'anothr'],
    ['without', 'witout'],
    ['never', 'nver'],
    ['because', 'becase'],
    ['nothing', 'nothin'],
    ['their', 'thier'],
    ['because', 'becuase'],
    ['friend', 'freind'],
    ['receive', 'recieve'],
    ['believe', 'beleive'],
    ['weird', 'wierd'],
    ['definitely', 'definately'],
    ['until', 'untill'],
    ['tomorrow', 'tommorow'],
    ['really', 'realy'],
  ])('takes the slip of the finger %s ~ %s as near', (original, typed) => {
    const result = check(`we see ${original} now`, `we see ${typed} now`);
    expect(kinds(result)).toEqual(['correct', 'correct', 'near', 'correct']);
    expect(dictationRightWords(result)).toBe(4);
  });

  it('takes alot for a lot as near, not exact', () => {
    const result = check('we see a lot now', 'we see alot now');
    expect(kinds(result)).toEqual(['correct', 'correct', 'near', 'near', 'correct']);
    expect(result.extras).toEqual([]);
    expect(dictationRightWords(result)).toBe(5);
    // Written properly it is exact.
    expectAllCorrect('we see a lot now', 'we see a lot now');
  });

  it.each([
    // Real words next to a listed slip stay plain mistakes.
    ['their', 'the'],
    ['which', 'witch'],
    ['never', 'ever'],
    ['nothing', 'noting'],
    ['with', 'without'],
    // A slip is only near the word it is a slip of.
    ['never', 'nothin'],
    ['nothing', 'nver'],
    ['could', 'shoud'],
  ])('does not stretch the slips to %s ~ %s', (original, typed) => {
    expect(kinds(check(`on ${original}`, `on ${typed}`))[1]).toBe('wrong');
  });

  it('counts near words only once half the graded words are exact', () => {
    const half = check('green planets orbit quickly', 'green planets orbits quickl');
    expect(half).toMatchObject({ correct: 2, near: 2, total: 4 });
    expect(dictationRightWords(half)).toBe(4);
    expect(dictationGameAccuracy(half)).toBe(1);

    const less = check('green planets orbit quickly', 'green planet orbits quickl');
    expect(less).toMatchObject({ correct: 1, near: 3, total: 4 });
    expect(dictationRightWords(less)).toBe(1);
    expect(dictationGameAccuracy(less)).toBe(0.25);
    expect(kinds(less)).toEqual(['correct', 'near', 'near', 'near']);
  });

  it('counts a near word as correct in the summary', () => {
    const segments = [
      { id: 'seg_0', startMs: 0, endMs: 2000, text: 'two green planets' },
      { id: 'seg_2000', startMs: 2000, endMs: 4000, text: 'huge red rockets' },
    ];
    let session = createDictationSession(segments, null);
    session = checkDictationSegment(
      session,
      'seg_0',
      segments[0]!.text,
      'two green planet',
    );
    session = checkDictationSegment(
      session,
      'seg_2000',
      segments[1]!.text,
      'hug red rocket',
    );
    // The second sentence has one exact word of three: its near words are
    // counted as near, not as right.
    expect(dictationSummary(session, segments)).toMatchObject({
      correct: 4,
      words: 6,
      near: 3,
    });
  });
});

describe('hidden bypass phrase', () => {
  it('is still a perfect answer on any sentence', () => {
    const text = 'Um, I I paid $20 for [ __ ], 5% of the U.S. total.';
    const session = checkDictationSegment(
      createDictationSession([{ id: 'seg_0', startMs: 0 }], null),
      'seg_0',
      text,
      'RIFFECHO',
    );
    const entry = session.entries.seg_0;
    const result = entry?.status === 'checked' ? entry.result : null;
    expect(result).toMatchObject({
      near: 0,
      missing: 0,
      wrong: 0,
      extras: [],
    });
    expect(result?.correct).toBe(result?.total);
  });
});

describe('speed', () => {
  it('aligns 30 words against 60 quickly', () => {
    const original = Array.from(
      { length: 30 },
      (_, index) => ['twenty', 'every', "don't", 'planet', 'the'][index % 5],
    ).join(' ');
    const typed = Array.from(
      { length: 60 },
      (_, index) => ['20', 'day', 'do', 'not', 'plane'][index % 5],
    ).join(' ');
    check(original, typed);
    const started = performance.now();
    for (let index = 0; index < 5; index += 1) check(original, typed);
    // Far above the usual time: only a blow-up trips it, not a busy runner.
    expect(performance.now() - started).toBeLessThan(5000);
  }, 20_000);
});

describe('the diff handed to the game', () => {
  it('keeps the forgiven edge, so the game sees no perfect sentence', () => {
    const forgiven = check(
      'one two three four five',
      'one two three four',
      true,
    );
    const handed = dictationGameCheckedResult(forgiven);
    expect(handed).toEqual({
      correct: 4,
      near: 0,
      missing: 0,
      wrong: 0,
      total: 4,
      extras: [],
      edgeForgiven: true,
    });
    expect(isPerfectDictationResult(handed)).toBe(false);
  });
});

describe('spoken forms of digits, times and short words', () => {
  bothWays([
    ['it began in the 1990s here', 'it began in the nineteen nineties here'],
    ['born in the 1930s there', 'born in the thirties there'],
    ['back in the 90s', 'back in the nineties'],
    ["back in the '90s", 'back in the 1990s'],
    ['in the 1800s', 'in the eighteen hundreds'],
    ['in the 2000s', 'in the two thousands'],
    ['since the 2010s', 'since the twenty tens'],
    ['we made $1.5 million', 'we made one point five million dollars'],
    ['we made $1.5 million', 'we made 1.5 million dollars'],
    ['a $2.5 billion deal', 'a two point five billion dollars deal'],
    ['be there at 5:00 today', "be there at five o'clock today"],
    ["at 5 o'clock", 'at 5:00'],
    ['call 911 now', 'call nine one one now'],
    ['room 101 please', 'room one oh one please'],
    ['wait till then', 'wait until then'],
    ["wait 'til then", 'wait till then'],
    ["it's alright now", "it's all right now"],
    ['cos I said so', 'because I said so'],
    ['cuz I said so', 'cos I said so'],
    ["rock 'n' roll", 'rock and roll'],
  ]);

  it.each([
    ['in the 1890s', 'in the nineties'],
    ['in the 1890s', 'in the 1990s'],
    ['in the 1990s', 'in 1990'],
    ['pay $1.5 million', 'pay one point five billion dollars'],
    ['at 5:00 sharp', "at four o'clock sharp"],
    ['call 911 now', 'call nine eleven now'],
    ['call 12 now', 'call one two now'],
  ])('keeps %s apart from %s', (original, typed) => {
    const result = check(original, typed);
    expect(result.correct + result.near).toBeLessThan(result.total);
  });

  it.each([
    ['I was I was going home', 'I was going home', 4],
    ['because I I think I think so', 'because I think so', 4],
    ['uh I I mean I mean it', 'I mean it', 3],
    ['he said he said that', 'he said that', 3],
  ])('forgives a repeated pair of words in %s', (original, typed, total) => {
    const result = check(original, typed);
    expect(result).toMatchObject({
      total,
      correct: total,
      missing: 0,
      wrong: 0,
      extras: [],
    });
    expect(isPerfectDictationResult(result)).toBe(true);
  });

  it('forgives a repeated pair of words in the answer', () => {
    expect(check('I was going home', 'I was I was going home')).toMatchObject({
      total: 4,
      correct: 4,
      extras: [],
      ignoredExtras: [],
    });
  });

  it('does not take words that merely recur as a stutter', () => {
    expect(check('day by day we try', 'day by we try')).toMatchObject({
      total: 5,
      missing: 1,
    });
  });
});
