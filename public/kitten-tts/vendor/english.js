// Text to phoneme chunks for the English voices of Kitten TTS 2 Nano, Pico and Mini, as in their training:
// text normalisation -> misaki's lexicon -> CMUdict -> a small BART for the words neither knows, then the
// folds and the symbol filter of the model's vocabulary, and long text cut into chunks at sentence ends.
//
// Ported from kittenml 0.9.8 (kittentts2_tiny/frontend: __init__.py, english.py, phonemize_v1.py,
// phonemize_v2.py; KittenML, Apache-2.0), Python to JavaScript, behaviour kept.

import { G2P, Lexicon, decimalValue } from './misaki_en.js';
import { normalize as ttsNormalize } from './tts_norm.js';

export const MAX_PHON = 350;                 // the longest phoneme string one model call is given
const DIGITS = 'zero one two three four five six seven eight nine'.split(' ');
const cp = String.fromCodePoint;

// phonemize_v1.FOLD: symbols the vocabulary has no row for, folded onto the nearest one or removed.
const FOLD = [[0x32A, ''], [0x329, ''], [0x30D, ''], [0x32F, ''], [0x26D, 'l'], [0x26B, 'l'], [0x275, cp(0xF8)],
  [0x3B5, cp(0x25B)], [0x5, ''], [0x6, ''], [0x7, ''], [0x8, ''], [0x7B, ''], [0x7D, ''], [0x5B, ''],
  [0x5D, ''], [0xBF, ''], [0xA1, ''], [0x202F, ' ']].map(([from, to]) => [cp(from), to]);
// phonemize_v2.FOLD_EXTRA: applied on top for the Mini (phonemizer v2).
const FOLD_EXTRA = [[0x2009, ' '], [0x9, ' '], [0xAB, ''], [0xBB, ''], [0x2018, ''], [0x2019, ''], [0x27, ''],
  [0x7E, ''], [0xB7, ''], [0x23, ''], [0x67, cp(0x261)]].map(([from, to]) => [cp(from), to]);
// Latin letters that Unicode decomposition leaves whole.
const TRANSLIT = { 'ø': 'o', 'Ø': 'O', 'ß': 'ss', 'æ': 'ae', 'Æ': 'AE', 'œ': 'oe', 'Œ': 'OE', 'ł': 'l', 'Ł': 'L', 'đ': 'd', 'Đ': 'D', '’': "'" };

const PY_SPACE_ENDS = /^[\t-\r\x1c-\x1f\x85\p{Z}]+|[\t-\r\x1c-\x1f\x85\p{Z}]+$/gu;
const pyStrip = (s) => s.replace(PY_SPACE_ENDS, '');
const SENTENCE_END = /(?<=[.!?…।])[\t-\r\x1c-\x1f\x85\p{Z}]+|(?<=[。！？])/u;
const byCodePoint = (a, b) => a.codePointAt(0) - b.codePointAt(0);

/** phonemize_v2.fold_extra */
export function foldExtra(ps) {
  for (const [from, to] of FOLD_EXTRA) ps = ps.replaceAll(from, to);
  return ps;
}

const combiningCache = new Map();
/** unicodedata.combining(ch) != 0 for a character that is already decomposed: marks reorder, starters do not. */
function isCombining(ch) {
  if (ch.codePointAt(0) < 0x300) return false;
  let known = combiningCache.get(ch);
  if (known === undefined) {
    const low = `a${ch}${cp(0x334)}`;            // U+0334 has combining class 1
    const high = `a${cp(0x93C)}${ch}`;           // U+093C has combining class 7
    known = low.normalize('NFD') !== low || high.normalize('NFD') !== high;
    combiningCache.set(ch, known);
  }
  return known;
}

/** Words misaki's lexicon lacks: CMUdict first, the BART for the rest (english.Fallback). */
export class Fallback {
  /**
   * @param {object|Map} cmu   g2p/cmu_misaki_us.json of the model repository
   * @param {{generate: (ids: number[], maxLength: number) => number[]}} bart
   * @param {object} bartConfig  g2p/g2p_bart_en_us/config.json
   */
  constructor(cmu, bart, bartConfig) {
    this.cmu = cmu instanceof Map ? cmu : new Map(Object.entries(cmu));
    this.bart = bart;
    this.g2i = new Map();
    this.i2p = new Map();
    Array.from(bartConfig.grapheme_chars).forEach((c, i) => { if (i > 3) this.g2i.set(c, i); });
    Array.from(bartConfig.phoneme_chars).forEach((c, i) => { if (i > 3) this.i2p.set(i, c); });
    this.maxLen = bartConfig.max_position_embeddings;
    const letters = [...this.g2i.keys()].map((c) => c.replace(/[\\\]^-]/g, '\\$&')).join('');
    this.pieces = new RegExp(`(\\p{Nd}+)|([${letters}]+)|(.)`, 'gsu');
    this.memo = new Map();
    this.used = [];
    this.skipped = [];
  }

  reset() {
    this.used = [];
    this.skipped = [];
  }

  _bart(word) {
    let known = this.memo.get(word);
    if (known === undefined) {
      const chars = Array.from(word);
      const step = this.maxLen - 2;                        // room for the start and end tokens
      let out = '';
      for (let i = 0; i < chars.length; i += step) {
        const ids = [1, ...chars.slice(i, i + step).map((c) => this.g2i.get(c)), 2];
        for (const t of this.bart.generate(ids, this.maxLen)) out += this.i2p.get(t) ?? '';
      }
      known = out.replaceAll('ɾ', 'T').replaceAll('ʔ', 't');   // as misaki does to its own lexicon output
      this.memo.set(word, known);
    }
    return known;
  }

  _cmu(word) {
    const w = word.toLowerCase();
    if (this.cmu.has(w)) return this.cmu.get(w);
    if (w.endsWith("'s") && this.cmu.has(w.slice(0, -2))) {          // possessive, misaki's -s rule
      const stem = this.cmu.get(w.slice(0, -2));
      const last = stem[stem.length - 1];
      return stem + ('ptkfθ'.includes(last) ? 's' : ('szʃʒʧʤ'.includes(last) ? 'ᵻz' : 'z'));
    }
    return null;
  }

  /** One spelled word: CMUdict whole, else its hyphen parts, else the BART. */
  _word(word, sources) {
    const ps = this._cmu(word);
    if (ps === null && word.includes('-')) {
      return word.split('-').filter((p) => p).map((p) => this._word(p, sources)).join(' ');
    }
    sources.add(ps ? 'CMUdict' : 'BART');
    return ps || this._bart(word);
  }

  say(text) {
    // fold accents and the typographic apostrophe so "café" and "it’s" stay sayable
    let t = Array.from(text, (c) => TRANSLIT[c] ?? c).join('').normalize('NFKD');
    t = Array.from(t).filter((c) => !isCombining(c)).join('');
    const out = [];
    const sources = new Set();
    for (const [, digits, letters, other] of t.matchAll(this.pieces)) {
      if (digits) out.push(Array.from(digits, (d) => this._word(DIGITS[decimalValue(d)], sources)).join(' '));
      else if (letters !== undefined) {
        const core = letters.replace(/^['\-.]+|['\-.]+$/g, '');
        if (core) out.push(this._word(core, sources));
      } else if (other !== undefined && pyStrip(other)) this.skipped.push(other);
    }
    return [out.filter((p) => p).join(' '), [...sources].sort().join('+')];
  }

  /** misaki's fallback hook: a token its lexicon cannot say -> [phonemes, rating] or [null, null]. */
  call(token) {
    const [ps, source] = this.say(token.text);
    if (!ps) {
      this.skipped.push(token.text);
      return [null, null];
    }
    this.used.push([token.text, ps, source]);
    return [ps, 2];
  }
}

/** tts_norm -> misaki lexicon -> CMUdict -> BART -> the model's phoneme vocabulary (english.EnglishG2P). */
export class EnglishG2P {
  /**
   * @param {object} o
   * @param {Record<string, number>} o.vocab  the model's vocab.json
   * @param {object} o.nlp                    a SpacyEnglish (tokenizer and tagger)
   * @param {object} o.gold                   misaki's us_gold.json
   * @param {object} o.silver                 misaki's us_silver.json
   * @param {Fallback} o.fallback
   */
  constructor({ vocab, nlp, gold, silver, fallback }) {
    // English always filters with the v1 symbol set, as in training (v2 = v1 + U+0289).
    this.vocab = new Set(Object.keys(vocab).filter((k) => k !== cp(0x289)));
    this.fallback = fallback;
    // unk "": a token nothing can say is reported in `skipped`, not marked in the phoneme string
    this.g2p = new G2P({ nlp, lexicon: new Lexicon(gold, silver), fallback: (tk) => fallback.call(tk), unk: '' });
  }

  /** @returns {{text: string, phonemes: string, fallback: Array, skipped: string[], dropped: string[]}} */
  call(text, normalise = true) {
    text = normalise ? ttsNormalize(text) : text;
    this.fallback.reset();
    const [raw, tokens] = this.g2p.call(text);
    let ps = pyStrip(raw || '');
    for (const [from, to] of FOLD) ps = ps.replaceAll(from, to);
    const chars = Array.from(ps);
    const dropped = [...new Set(chars.filter((c) => !this.vocab.has(c)))].sort(byCodePoint);
    if (dropped.length) ps = chars.filter((c) => this.vocab.has(c)).join('');
    const unsaid = tokens.filter((tk) => tk.phonemes === null).map((tk) => tk.text);
    const skipped = [...new Set([...this.fallback.skipped, ...unsaid])];
    return { text, phonemes: ps, fallback: this.fallback.used.slice(), skipped, dropped };
  }
}

/** Cut one over-long phoneme string at spaces. */
function wrap(ps) {
  const out = [];
  while (ps.length > MAX_PHON) {
    let cut = ps.lastIndexOf(' ', MAX_PHON - 1);
    if (cut <= 0) cut = MAX_PHON;
    out.push(ps.slice(0, cut));
    ps = pyStrip(ps.slice(cut));
  }
  if (ps) out.push(ps);
  return out;
}

/**
 * text -> the phoneme chunks the model will speak. Text of up to MAX_PHON phonemes is one chunk; longer text
 * is cut at sentence ends, then at spaces (frontend.front_end).
 * @returns {{chunks: string[], result: object}}
 */
export function frontEnd(g2p, text) {
  const whole = g2p.call(text);
  if (whole.phonemes.length <= MAX_PHON) return { chunks: whole.phonemes ? [whole.phonemes] : [], result: whole };
  const chunks = [];
  let cur = '';
  const report = { fallback: [], skipped: [], dropped: [] };
  const key = (x) => JSON.stringify(x);
  for (const sentence of whole.text.split(SENTENCE_END)) {
    if (!pyStrip(sentence)) continue;
    const r = g2p.call(sentence, false);
    for (const k of Object.keys(report)) {
      for (const x of r[k]) if (!report[k].some((y) => key(y) === key(x))) report[k].push(x);
    }
    for (const ps of wrap(r.phonemes)) {
      if (cur && cur.length + 1 + ps.length > MAX_PHON) {
        chunks.push(cur);
        cur = ps;
      } else cur = pyStrip(`${cur} ${ps}`);
    }
  }
  if (cur) chunks.push(cur);
  return { chunks, result: { ...whole, phonemes: chunks.join(' | '), ...report } };
}

/** The text front end of one model repository (frontend.Frontend), English only. */
export class Frontend {
  /**
   * @param {'v1'|'v2'} phonemizer  the repository's phonemizer version (v2: the Mini)
   * @param {EnglishG2P} english
   */
  constructor(phonemizer, english) {
    this.phonemizer = phonemizer;
    this.english = english;
  }

  /** text -> {chunks, result} */
  call(text, language = 'en') {
    if (language !== 'en') {
      throw new Error(`kitten-tts-2-browser speaks English only so far: no phonemizer for ${JSON.stringify(language)}`);
    }
    const out = frontEnd(this.english, text || '');
    if (this.phonemizer === 'v2') out.chunks = out.chunks.map(foldExtra);
    return out;
  }
}
