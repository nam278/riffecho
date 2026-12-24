/**
 * Auto-caption segmentation (owner decision 2026-12-24, design spec §6.4).
 * Fixtures are short invented excerpts shaped like real srv3/json3 bodies.
 */
import { describe, expect, it } from 'vitest';

import { isCreditCue } from '@/lib/segmentation';
import {
  PARSER_VERSION,
  mergeCuesIntoSegments,
  parseJson3,
  parseSrv3,
  parseTranscriptBody,
  type Segment,
} from '@/lib/youtube';

/** ASR `<p>`: one `<s>` per word, offsets relative to the cue start. */
function asr(t: number, words: Array<[string, number]>, d = 6000): string {
  const inner = words
    .map(([word, offset], index) =>
      index === 0 ? `<s>${word}</s>` : `<s t="${offset}"> ${word}</s>`,
    )
    .join('');
  return `<p t="${t}" d="${d}" w="1">${inner}</p><p t="${t + 10}" d="10" w="1" a="1">\n</p>`;
}

/** Words spoken one every `step` ms starting at `t`, as a single ASR cue. */
function run(t: number, sentence: string, step = 400): string {
  return asr(
    t,
    sentence.split(' ').map((word, index) => [word, index * step]),
  );
}

const human = (t: number, d: number, text: string) =>
  `<p t="${t}" d="${d}">${text}</p>`;

const doc = (...paragraphs: string[]) =>
  `<?xml version="1.0" encoding="utf-8" ?><timedtext format="3"><body>${paragraphs.join('\n')}</body></timedtext>`;

function segmentsOf(body: string): Segment[] {
  const parsed = parseTranscriptBody(body);
  if (!parsed.ok) throw new Error(parsed.reason);
  return parsed.segments;
}

const texts = (body: string) => segmentsOf(body).map((segment) => segment.text);

function expectWellFormed(segments: readonly Segment[]) {
  for (const [index, segment] of segments.entries()) {
    expect(segment.id).toBe(`seg_${segment.startMs}`);
    expect(segment.endMs).toBeGreaterThan(segment.startMs);
    expect(segment.endMs - segment.startMs).toBeLessThanOrEqual(12_000);
    const next = segments[index + 1];
    if (next) expect(segment.endMs).toBeLessThanOrEqual(next.startMs);
  }
}

describe('parser version', () => {
  it('is 8, so cached transcripts re-segment', () => {
    expect(PARSER_VERSION).toBe(8);
  });
});

describe('credit cues', () => {
  it.each([
    'Transcriber: Trang Nguyen\nReviewer: Hồng Khánh LÊ',
    'Translator: Nhu PHAM Reviewer: Ai Van Tran',
    'TRANSLATOR: Anh Tran',
    'Translator: ANH TRAN',
    'TRANSLATOR: J. Smith',
    'Translated by John Smith.',
    'Subtitles by the Amara.org community',
    'Captioning by CaptionMax',
    'Người dịch: Trần Thị Thu\nNgười hiệu đính: Lê Anh',
    'Biên dịch: Nguyễn Văn A & Phạm B',
    'Hiệu đính: Mai',
    'Dịch bởi Ngọc Anh',
    // Name particles, and a year at the end.
    'Translated by: van der Berg',
    'Người dịch: Ana María de la Cruz',
    'Reviewer: Ludwig von Stein, Marco da Silva',
    'Translator: Omar bin Khalid\nReviewer: Ahmed al Farsi',
    'Subtitles by Luca di Marco and Juan del Río',
    'Subtitles by: ZDF, 2020',
    'Captioning by CaptionMax (2019)',
    "Translator: Conan O'Brien",
    // A calendar word is a name where no year follows, and a name may be
    // signed before one.
    'Reviewer: April May',
    'Người dịch: Trần Thị Thu, 2020',
    'Reviewer: Lupita D’Angelo',
    // Xuân, thu and đông are given names; a season only on their own.
    'Người dịch: Lê Xuân 2020',
    'Biên dịch: Đỗ Đông, 2021',
  ])('drops %j', (credit) => {
    expect(isCreditCue(credit)).toBe(true);
  });

  it.each([
    'Translator: it is a strange job to have, honestly.',
    'The reviewer: a person nobody likes.',
    'Translated by a machine, the sentence made no sense.',
    'Người dịch giỏi luôn đọc hết câu.',
    'My translator, Anna, is here.',
    'Reviewed by 2015, the plan was dead.',
    // In capitals a sentence looks like a list of names.
    'TRANSLATOR: WE ARE VERY HAPPY',
    'TRANSLATOR: ANH TRAN',
    // Ordinary words are not names.
    'Editor: No.',
    'Translator: Thank You',
    'Reviewer: Yes',
    'Transcriber: I',
    'Editor: We Do',
    'Editor: This',
    'TRANSLATOR: GO ON',
    // A particle or a year is not a name by itself.
    'Editor: de la',
    'Translator: Anna van',
    'Subtitles by 2020',
    'Editor: No, 2020',
    'Translator: la di da',
    // An exclamation, a question or a contraction is somebody speaking.
    'Editor: Go!',
    'Editor: Really?',
    'Translator: Goodbye!',
    "Editor: I'm Anna",
    'Editor: I’m Anna',
    "Editor: Let's Go",
    "Editor: Can't Stop",
    'Người dịch: Vâng',
    // Answers and greetings, with nothing to mark them as said.
    'Người dịch: Dạ',
    'Người dịch: Không',
    'Người dịch: Có',
    'Người dịch: Chào',
    'Translator: Goodbye',
    'Editor: Great.',
    // A year after a preposition, a month or a season is a date being said.
    'Editor: In 2020.',
    'Editor: Since 2010',
    'Editor: By 2020.',
    'Editor: Within 2020',
    'Editor: Through 2020',
    'Người dịch: Trước 2020',
    'Người dịch: Sau 2015',
    'Người dịch: Khoảng 2010',
    'Người dịch: Tới 2010',
    'Người dịch: Hồi 2015',
    'Người dịch: Hè 2019',
    'Người dịch: Xuân 2020',
    'Người dịch: Thu 2020',
    'Người dịch: Đông 2020',
    'Reviewer: March 2019',
    'Translator: Summer 2020.',
    'Editor: Christmas 1999',
    'Người dịch: Tháng Ba 2020',
    'Người dịch: Mùa Thu 2020',
    'Người dịch: Từ Năm 2020',
    // Sayings that look like signed names.
    'Editor: Viva la Vida',
    'Editor: Vive la France',
    'Translator: Hasta la Vista',
  ])('keeps %j', (speech) => {
    expect(isCreditCue(speech)).toBe(false);
  });

  it('drops them only before the first and after the last spoken cue', () => {
    const body = doc(
      run(0, '[Music]', 100),
      run(1000, 'Transcriber: Trang Nguyen', 100),
      run(4000, 'So this is where my talk begins today.', 400),
      run(8000, 'Editor: Anna Lee', 400),
      run(12000, 'And that is the end of my talk for today.', 400),
      run(17000, 'Reviewer: Peter Van', 100),
      run(19000, '[Applause]', 100),
    );
    const spoken = texts(body).join(' ');
    expect(spoken).toContain('Editor: Anna Lee');
    expect(spoken).not.toContain('Transcriber');
    expect(spoken).not.toContain('Reviewer');
    const parsed = parseTranscriptBody(body, undefined, { perCue: true });
    expect(parsed.ok && parsed.segments.map((line) => line.text)).toEqual([
      'So this is where my talk begins today.',
      'Editor: Anna Lee',
      'And that is the end of my talk for today.',
    ]);
  });

  it('leaves them out of the sentences and of translated lines', () => {
    const body = doc(
      run(0, 'Transcriber: Trang Nguyen Reviewer: Peter Van', 100),
      run(4000, 'So this is where my talk begins today.', 400),
    );
    expect(texts(body)).toEqual(['So this is where my talk begins today.']);
    const parsed = parseTranscriptBody(body, undefined, { perCue: true });
    expect(parsed.ok && parsed.segments.map((line) => line.text)).toEqual([
      'So this is where my talk begins today.',
    ]);
  });
});

describe('punctuated auto captions', () => {
  const body = doc(
    run(0, 'I wanted to show you the two brains we scanned', 400),
    run(4400, 'in the lab. The first one belongs to a very calm', 400),
    run(9200, 'person. Now here is the other brain for you to see.', 400),
  );

  it('cuts at sentence ends found inside a cue', () => {
    expect(texts(body)).toEqual([
      'I wanted to show you the two brains we scanned in the lab.',
      'The first one belongs to a very calm person.',
      'Now here is the other brain for you to see.',
    ]);
  });

  it('takes each start from the word offset and ends after the last word', () => {
    const segments = segmentsOf(body);
    // "The" is the 4th word of the second cue; "Now" the 2nd of the third.
    expect(segments.map((segment) => segment.startMs)).toEqual([0, 5600, 9600]);
    // "lab." starts at 5200: estimated word end plus the 300 ms tail, never
    // past the next sentence.
    expect(segments[0]?.endMs).toBe(5600);
    expectWellFormed(segments);
  });
});

describe('unpunctuated auto captions', () => {
  it('cuts at pauses and conjunctions, never after a dangling word', () => {
    const body = doc(
      run(0, 'so in college i was a government major which means i had to'),
      run(5200, 'write a lot of papers now when a normal student writes a paper'),
      run(10800, 'they might spread the work out a little like this and you know'),
      run(16400, 'you get started maybe a little slowly but you get enough done'),
    );
    const result = texts(body);

    expect(result.join(' ').split(' ')).toHaveLength(51);
    for (const text of result) {
      expect(text.split(' ').at(-1)).not.toMatch(
        /^(a|an|the|of|to|in|and|or|but|so|i|you|my|is|was|had)$/,
      );
    }
    expectWellFormed(segmentsOf(body));
  });
});

describe('noise inside captions', () => {
  it('drops a tag in the middle of a sentence without breaking or shifting it', () => {
    const body = doc(
      asr(1000, [
        ['that', 0],
        ['did', 400],
        ['[Applause]', 800],
        ['not', 1600],
        ['happen', 2000],
        ['to', 2400],
        ['me.', 2800],
      ]),
    );
    expect(segmentsOf(body)).toEqual([
      {
        id: 'seg_1000',
        startMs: 1000,
        endMs: 1000 + 2800 + 200 + 3 * 85 + 300,
        text: 'that did not happen to me.',
      },
    ]);
  });

  it('drops music, sound and marker-only cues without inventing segments', () => {
    const body = doc(
      human(0, 1500, '[♪♪♪]'),
      human(2000, 1500, '(Laughter and applause)'),
      human(4000, 900, '&gt;&gt;&gt;'),
      human(5000, 3000, 'Welcome back to the show.'),
    );
    expect(texts(body)).toEqual(['Welcome back to the show.']);
    expect(segmentsOf(body)[0]?.startMs).toBe(5000);
  });

  it('reports empty segments for a track made of noise only', () => {
    const parsed = parseTranscriptBody(doc(human(0, 1500, '[Music]')));
    expect(parsed.ok && parsed.segments).toEqual([]);
  });

  it('keeps a censored word and other round brackets', () => {
    expect(
      texts(
        doc(
          human(0, 4000, 'What the [&#160;__&#160;] is going on (I mean it) here?'),
        ),
      ),
    ).toEqual(['What the [ __ ] is going on (I mean it) here?']);
  });

  it('keeps lyric text and drops the notes around it', () => {
    const body = doc(
      human(1000, 3000, "♪ We're no strangers to love ♪"),
      human(5000, 4000, '♪ You know the rules\nand so do I ♪'),
    );
    expect(texts(body).join(' ')).toBe(
      "We're no strangers to love You know the rules and so do I",
    );
  });

  it('cuts where the speaker changes and removes the markers', () => {
    const body = doc(
      run(0, '&gt;&gt; do you ever leave important things to the very end'),
      run(5200, '&gt;&gt; yes almost every single time that happens to me'),
    );
    expect(texts(body)).toEqual([
      'do you ever leave important things to the very end',
      'yes almost every single time that happens to me',
    ]);
  });

  it('removes speaker labels, leading dashes and sound words in a human track', () => {
    const body = doc(
      human(0, 4000, 'TIM URBAN: In college, I was a government major. (Laughter)'),
      human(4200, 3000, "- Which means what?\n- (Sigh) It means papers."),
      human(7400, 4000, 'HOST: Lots of them, I am afraid. (Video) Yes.'),
    );
    const joined = texts(body).join(' ');
    expect(joined).toBe(
      'In college, I was a government major. Which means what? It means papers. Lots of them, I am afraid. (Video) Yes.',
    );
    expect(texts(body)[0]).toBe('In college, I was a government major.');
  });

  it('keeps capitals before a colon when they are not a label', () => {
    expect(
      texts(doc(human(0, 3000, 'SO THE ANSWER IS: NO, WE CANNOT DO THAT'))),
    ).toEqual(['SO THE ANSWER IS: NO, WE CANNOT DO THAT']);
    expect(
      texts(doc(human(0, 3000, 'DNA: the molecule that carries it all.'))),
    ).toEqual(['DNA: the molecule that carries it all.']);
  });
});

describe('cut choice', () => {
  it('cuts at long laughter even after a dangling word', () => {
    const body = doc(
      run(0, 'so then I told him all about the'),
      asr(7800, [
        ['whole', 0],
        ['silly', 400],
        ['thing', 800],
      ]),
    );
    expect(texts(body)).toEqual([
      'so then I told him all about the',
      'whole silly thing',
    ]);
  });

  it('leaves a lone word on its own rather than spanning a long silence', () => {
    const body = doc(
      run(0, 'we were waiting there for such a long time'),
      run(7000, 'wow'),
      run(12_000, 'and then the doors finally opened for all of us'),
    );
    expect(texts(body)).toEqual([
      'we were waiting there for such a long time',
      'wow',
      'and then the doors finally opened for all of us',
    ]);
  });

  it('does not treat titles, initials or decimals as sentence ends', () => {
    const body = doc(
      human(
        0,
        7000,
        'Yesterday Mr. Jones and Dr. Lee paid 3.5 million to the U.S. team.',
      ),
      human(7000, 3000, 'Nobody else was told about it.'),
    );
    expect(texts(body)).toEqual([
      'Yesterday Mr. Jones and Dr. Lee paid 3.5 million to the U.S. team.',
      'Nobody else was told about it.',
    ]);
  });

  it('keeps utterances separated by a long pause apart, however short', () => {
    const body = doc(
      run(0, 'good morning'),
      run(9000, 'how are you doing this fine day my friends'),
    );
    expect(texts(body)).toEqual([
      'good morning',
      'how are you doing this fine day my friends',
    ]);
    expectWellFormed(segmentsOf(body));
  });

  it('splits a single very long cue', () => {
    const sentence =
      'We started small. Then we grew quickly and hired many people. ' +
      'After that the whole team moved to a new building near the river. ' +
      'Nobody expected it to work but it really did in the end.';
    const segments = mergeCuesIntoSegments([
      { startMs: 0, endMs: 24_000, text: sentence },
    ]);

    expect(segments.length).toBeGreaterThan(1);
    expect(segments.map((segment) => segment.text).join(' ')).toBe(sentence);
    expectWellFormed(segments);
  });

  it('never overlaps and keeps ids unique when cues share a start', () => {
    const segments = mergeCuesIntoSegments([
      { startMs: 1000, endMs: 1000, text: 'One two three four five six.' },
      { startMs: 1000, endMs: 1000, text: 'Seven eight nine ten eleven.' },
      { startMs: 1001, endMs: 5000, text: 'Twelve thirteen fourteen.' },
    ]);
    expectWellFormed(segments);
    expect(new Set(segments.map((segment) => segment.id)).size).toBe(
      segments.length,
    );
  });

  it('lets a lone filler between pauses join a neighbour', () => {
    const body = doc(
      run(0, 'and that is the whole idea behind it'),
      run(4600, 'um'),
      run(6800, 'so let us look at the next part now'),
    );
    expect(texts(body).some((text) => text === 'um')).toBe(false);
  });

  it('keeps one line per cue for a translated track', () => {
    const parsed = parseTranscriptBody(
      doc(
        human(0, 6000, 'xin chào'),
        human(2000, 6000, '[Âm nhạc]'),
        human(4000, 1500, 'mọi người.'),
        human(9000, 2000, 'Tạm biệt.'),
      ),
      undefined,
      { perCue: true },
    );
    expect(parsed.ok && parsed.segments).toEqual([
      { id: 'seg_0', startMs: 0, endMs: 2000, text: 'xin chào' },
      { id: 'seg_4000', startMs: 4000, endMs: 5500, text: 'mọi người.' },
      { id: 'seg_9000', startMs: 9000, endMs: 11_000, text: 'Tạm biệt.' },
    ]);
  });

  it('stays fast on a three hour track', () => {
    const paragraphs: string[] = [];
    for (let index = 0; index < 4200; index += 1) {
      paragraphs.push(
        run(index * 2600, 'and then we kept talking about the work', 300),
      );
    }
    const cues = parseSrv3(doc(...paragraphs));
    const started = performance.now();
    const segments = mergeCuesIntoSegments(cues);
    // Measured well under 300 ms; the generous bound only catches a
    // quadratic regression on a slow CI runner.
    expect(performance.now() - started).toBeLessThan(10_000);
    expect(segments.length).toBeGreaterThan(1000);
  }, 30_000);
});

describe('cue timing kept by the parsers', () => {
  it('keeps srv3 word offsets and a display end that precedes the next cue', () => {
    expect(
      parseSrv3(
        doc(
          '<p t="0" d="900"><s>one</s><s t="400"> two</s></p>',
          '<p t="5000" d="900">three</p>',
        ),
      ),
    ).toEqual([
      {
        startMs: 0,
        endMs: 5000,
        displayEndMs: 900,
        text: 'one two',
        words: [
          { text: 'one', offsetMs: 0 },
          { text: 'two', offsetMs: 400 },
        ],
      },
      { startMs: 5000, endMs: 5900, text: 'three' },
    ]);
  });

  it('keeps json3 tOffsetMs, also after the rolling-window dedupe', () => {
    const body = JSON.stringify({
      events: [
        {
          tStartMs: 0,
          dDurationMs: 4000,
          segs: [{ utf8: 'we' }, { utf8: ' tried', tOffsetMs: 500 }],
        },
        {
          tStartMs: 2000,
          dDurationMs: 4000,
          segs: [
            { utf8: 'tried' },
            { utf8: ' again', tOffsetMs: 300 },
            { utf8: ' today.', tOffsetMs: 900 },
          ],
        },
      ],
    });
    expect(parseJson3(body)[1]?.words).toEqual([
      { text: 'again', offsetMs: 300 },
      { text: 'today.', offsetMs: 900 },
    ]);
    expect(segmentsOf(body)).toEqual([
      {
        id: 'seg_0',
        startMs: 0,
        endMs: 2900 + 200 + 6 * 85 + 300,
        text: 'we tried again today.',
      },
    ]);
  });
});

describe('labels in all-caps tracks', () => {
  it.each([
    'MAN',
    'WOMAN 2',
    'BOY',
    'GIRL',
    'HOST',
    'NARRATOR',
    'ANNOUNCER',
    'REPORTER',
    'AUDIENCE',
    'ALL',
    'BOTH',
  ])('removes %s: at a cue start and cuts there', (label) => {
    const body = doc(
      human(0, 4000, 'WE ARE GOING HOME RIGHT NOW'),
      human(4000, 4000, `${label}: NOT WITHOUT THE OTHERS TODAY`),
    );
    expect(texts(body)).toEqual([
      'WE ARE GOING HOME RIGHT NOW',
      'NOT WITHOUT THE OTHERS TODAY',
    ]);
  });

  it('removes a label behind a speaker marker or a dash', () => {
    expect(
      texts(doc(human(0, 4000, '&gt;&gt; MAN 1: STOP RIGHT THERE NOW'))),
    ).toEqual(['STOP RIGHT THERE NOW']);
    expect(
      texts(doc(human(0, 4000, '- HOST: WELCOME TO THE SHOW'))),
    ).toEqual(['WELCOME TO THE SHOW']);
  });

  it('keeps other capitals and a listed word further into the cue', () => {
    for (const text of [
      'PLAN B: WE GO HOME TODAY',
      'WE ASKED THE MAN: WHERE IS IT',
      'TO ONE AND ALL: GOOD NIGHT',
    ]) {
      expect(texts(doc(human(0, 4000, text)))).toEqual([text]);
    }
  });
});
