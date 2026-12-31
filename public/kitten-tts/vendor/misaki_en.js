// English grapheme to phoneme, as misaki does it: a lexicon of about 180,000 words, rules for -s / -ed / -ing,
// numbers, capitals and function words, with the part-of-speech tags of spaCy's tagger deciding between
// readings ("read", "lead", "a").
//
// Ported from misaki 0.9.4 (misaki/en.py: Lexicon and G2P, by hexgrad, Apache-2.0), Python to JavaScript.
// The control flow and the order of the rules are kept, so the phoneme string is the same as misaki's.
// Not ported: British English, and the [word](/phonemes/) link markup of G2P.preprocess (Kitten's text
// normaliser removes brackets before this code sees them).

import { cardinal, ordinal, year, fromFloat } from './num2words.js';

const PRIMARY = 'ˈ';
const SECONDARY = 'ˌ';
const STRESSES = SECONDARY + PRIMARY;
const set = (s) => new Set(Array.from(s));
const DIPHTHONGS = set('AIOQWYʤʧ');
const SUBTOKEN_JUNKS = set("',-._‘’/");
const PUNCTS = set(';:,.!?—…"“”');
const NON_QUOTE_PUNCTS = set(';:,.!?—…');
const PUNCT_TAGS = new Set(['.', ',', '-LRB-', '-RRB-', '``', '""', "''", ':', '$', '#', 'NFP']);
const PUNCT_TAG_PHONEMES = { '-LRB-': '(', '-RRB-': ')', '``': '“', '""': '”', "''": '”' };
const CONSONANTS = set('bdfhjklmnpstvwzðŋɡɹɾʃʒʤʧθ');
const US_TAUS = set('AIOWYiuæɑəɛɪɹʊʌ');
const VOWELS = set('AIOQWYaiuæɑɒɔəɛɜɪʊʌᵻ');
const CURRENCIES = { $: ['dollar', 'cent'], '£': ['pound', 'pence'], '€': ['euro', 'cent'] };
const ORDINALS = new Set(['st', 'nd', 'rd', 'th']);
const ADD_SYMBOLS = { '.': 'dot', '/': 'slash' };
const SYMBOLS = { '%': 'percent', '&': 'and', '+': 'plus', '@': 'at' };
const CAP_STRESSES = [0.5, 2];

const SUBTOKEN = /^['‘’]+|\p{Lu}(?=\p{Lu}\p{Ll})|(?:^-)?(?:\p{Nd}?[,.]?\p{Nd})+|[-_]+|['‘’]{2,}|\p{L}*?(?:['‘’]\p{L})*?\p{Ll}(?=\p{Lu})|\p{L}+(?:['‘’]\p{L})*|[^-_\p{L}'‘’\p{Nd}]|['‘’]+$/gu;
const ALPHA = /^\p{L}+$/u;
const ASCII_DIGITS = /^[0-9]+$/;
const DECIMAL = /^\p{Nd}$/u;
const PY_SPACE = /[\t-\r\x1c-\x1f\x85\p{Z}]/u;
const DOUBLED_ING = /([bcdgklmnprstvxz])\1ing$|cking$/;

// Characters Python's str.isdigit() accepts that are not decimal digits and that NFKC leaves alone:
// [first code point, value of the first, how many in a row].
const OTHER_DIGITS = [[0x1369, 1, 9], [0x19DA, 1, 1], [0x24F5, 1, 9], [0x24FF, 0, 1], [0x2776, 1, 9],
  [0x2780, 1, 9], [0x278A, 1, 9], [0x10A40, 1, 4], [0x10E60, 1, 9], [0x11052, 1, 9]];

const isAlpha = (s) => ALPHA.test(s);
const isDigit = (s) => ASCII_DIGITS.test(s);
const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const every = (s, fn) => Array.from(s).every(fn);
const count = (s, ch) => s.split(ch).length - 1;
/** Is every character of `word` one the lexicon is written in (letters, apostrophe, hyphen)? */
const lexiconChars = (word) => /^['\-A-Za-z]*$/.test(word);

/** str.capitalize() */
function capitalize(s) {
  const chars = Array.from(s);
  return chars.length ? chars[0].toUpperCase() + chars.slice(1).join('').toLowerCase() : s;
}

/** The value of a Unicode decimal digit: such digits come in runs of ten, in order. */
export function decimalValue(ch) {
  let cp = ch.codePointAt(0);
  const first = cp;
  while (cp > 0 && DECIMAL.test(String.fromCodePoint(cp - 1))) cp -= 1;
  return (first - cp) % 10;
}

/** Lexicon.numeric_if_needed: a digit of any script as an ASCII digit. */
function numericIfNeeded(ch) {
  if (ch >= '0' && ch <= '9') return ch;
  if (ch.codePointAt(0) < 0x80) return ch;
  if (DECIMAL.test(ch)) return String(decimalValue(ch));
  const cp = ch.codePointAt(0);
  for (const [start, value, n] of OTHER_DIGITS) if (cp >= start && cp < start + n) return String(value + cp - start);
  return ch;
}

function stressWeight(ps) {
  let n = 0;
  if (ps) for (const c of ps) n += DIPHTHONGS.has(c) ? 2 : 1;
  return n;
}

const anyIn = (ps, chars) => Array.from(ps).some((c) => chars.has(c));

/** Move each stress mark to just before the next vowel. */
function restress(ps) {
  const chars = Array.from(ps);
  const keyed = chars.map((c, i) => [i, c]);
  chars.forEach((c, i) => {
    if (STRESSES.includes(c)) {
      let j = i;
      while (j < chars.length && !VOWELS.has(chars[j])) j += 1;
      if (j < chars.length) keyed[i] = [j - 0.5, c];
    }
  });
  keyed.sort((a, b) => a[0] - b[0]);
  return keyed.map((x) => x[1]).join('');
}

export function applyStress(ps, stress) {
  if (stress === null || stress === undefined || ps === null || ps === undefined) return ps;
  if (stress < -1) return ps.replaceAll(PRIMARY, '').replaceAll(SECONDARY, '');
  if (stress === -1 || ((stress === 0 || stress === -0.5) && ps.includes(PRIMARY))) {
    return ps.replaceAll(SECONDARY, '').replaceAll(PRIMARY, SECONDARY);
  }
  const unstressed = !ps.includes(PRIMARY) && !ps.includes(SECONDARY);
  if ((stress === 0 || stress === 0.5 || stress === 1) && unstressed) {
    return anyIn(ps, VOWELS) ? restress(SECONDARY + ps) : ps;
  }
  if (stress >= 1 && !ps.includes(PRIMARY) && ps.includes(SECONDARY)) return ps.replaceAll(SECONDARY, PRIMARY);
  if (stress > 1 && unstressed) return anyIn(ps, VOWELS) ? restress(PRIMARY + ps) : ps;
  return ps;
}

function parentTag(tag) {
  if (tag === null || tag === undefined) return tag;
  if (tag.startsWith('VB')) return 'VERB';
  if (tag.startsWith('NN')) return 'NOUN';
  if (tag.startsWith('ADV') || tag.startsWith('RB')) return 'ADV';
  if (tag.startsWith('ADJ') || tag.startsWith('JJ')) return 'ADJ';
  return tag;
}

function newToken(text, tag, whitespace, extra = {}) {
  return { text, tag, whitespace, phonemes: null, _: { is_head: true, alias: null, stress: null, currency: null, num_flags: '', prespace: false, rating: null, ...extra } };
}

function mergeTokens(tokens, unk = null) {
  const stress = new Set(tokens.map((t) => t._.stress).filter((s) => s !== null && s !== undefined));
  const currency = tokens.map((t) => t._.currency).filter((c) => c !== null && c !== undefined);
  const ratings = tokens.map((t) => t._.rating);
  let phonemes = null;
  if (unk !== null) {
    phonemes = '';
    for (const tk of tokens) {
      if (tk._.prespace && phonemes && !PY_SPACE.test(phonemes[phonemes.length - 1]) && tk.phonemes) phonemes += ' ';
      phonemes += tk.phonemes === null ? unk : tk.phonemes;
    }
  }
  const weight = (tk) => Array.from(tk.text).reduce((n, c) => n + (c === c.toLowerCase() ? 1 : 2), 0);
  let top = tokens[0];
  for (const tk of tokens) if (weight(tk) > weight(top)) top = tk;
  const last = tokens[tokens.length - 1];
  const flags = new Set();
  for (const tk of tokens) for (const c of tk._.num_flags) flags.add(c);
  return {
    text: tokens.slice(0, -1).map((t) => t.text + t.whitespace).join('') + last.text,
    tag: top.tag,
    whitespace: last.whitespace,
    phonemes,
    _: {
      is_head: tokens[0]._.is_head,
      alias: null,
      stress: stress.size === 1 ? [...stress][0] : null,
      currency: currency.length ? currency.reduce((a, b) => (b > a ? b : a)) : null,
      num_flags: [...flags].sort().join(''),
      prespace: tokens[0]._.prespace,
      rating: ratings.some((r) => r === null || r === undefined) ? null : Math.min(...ratings),
    },
  };
}

export class Lexicon {
  /** @param {object} gold misaki's us_gold.json  @param {object} silver us_silver.json */
  constructor(gold, silver) {
    this.gold = gold instanceof Map ? gold : new Map(Object.entries(gold));
    this.silver = silver instanceof Map ? silver : new Map(Object.entries(silver));
  }

  // misaki grows each dictionary once with the capitalised form of every lower-case entry and the
  // lower-case form of every capitalised one. Looked up on demand here instead, to save the memory.
  _grown(dict, word) {
    const direct = dict.get(word);
    if (direct !== undefined || dict.has(word)) return direct;
    const lower = word.toLowerCase();
    if (word !== lower) {
      if (Array.from(lower).length >= 2 && capitalize(lower) === word && dict.has(lower)) return dict.get(lower);
    } else {
      const cap = capitalize(word);
      if (cap !== word && Array.from(cap).length >= 2 && dict.has(cap)) return dict.get(cap);
    }
    return undefined;
  }

  golds(word) { return this._grown(this.gold, word); }

  silvers(word) { return this._grown(this.silver, word); }

  inGolds(word) { return this.golds(word) !== undefined; }

  inSilvers(word) { return this.silvers(word) !== undefined; }

  getNNP(word) {
    const parts = [];
    for (const c of word) {
      if (!isAlpha(c)) continue;
      const ps = this.golds(c.toUpperCase());
      if (ps === undefined || ps === null) return [null, null];
      parts.push(ps);
    }
    const ps = applyStress(parts.join(''), 0);
    const cut = ps.lastIndexOf(SECONDARY);
    return [cut < 0 ? ps : ps.slice(0, cut) + PRIMARY + ps.slice(cut + SECONDARY.length), 3];
  }

  getSpecialCase(word, tag, stress, ctx) {
    if (tag === 'ADD' && has(ADD_SYMBOLS, word)) return this.lookup(ADD_SYMBOLS[word], null, -0.5, ctx);
    if (has(SYMBOLS, word)) return this.lookup(SYMBOLS[word], null, null, ctx);
    const core = word.replace(/^\.+|\.+$/g, '');
    if (core.includes('.') && isAlpha(word.replaceAll('.', ''))
        && Math.max(...word.split('.').map((p) => Array.from(p).length)) < 3) return this.getNNP(word);
    if (word === 'a' || word === 'A') return [tag === 'DT' ? 'ɐ' : 'ˈA', 4];
    if (word === 'am' || word === 'Am' || word === 'AM') {
      if (tag.startsWith('NN')) return this.getNNP(word);
      if (ctx.future_vowel === null || word !== 'am' || (stress && stress > 0)) return [this.golds('am'), 4];
      return ['ɐm', 4];
    }
    if (word === 'an' || word === 'An' || word === 'AN') {
      if (word === 'AN' && tag.startsWith('NN')) return this.getNNP(word);
      return ['ɐn', 4];
    }
    if (word === 'I' && tag === 'PRP') return [`${SECONDARY}I`, 4];
    if ((word === 'by' || word === 'By' || word === 'BY') && parentTag(tag) === 'ADV') return ['bˈI', 4];
    if (word === 'to' || word === 'To' || (word === 'TO' && (tag === 'TO' || tag === 'IN'))) {
      if (ctx.future_vowel === null) return [this.golds('to'), 4];
      return [ctx.future_vowel ? 'tʊ' : 'tə', 4];
    }
    if (word === 'in' || word === 'In' || (word === 'IN' && tag !== 'NNP')) {
      return [(ctx.future_vowel === null || tag !== 'IN' ? PRIMARY : '') + 'ɪn', 4];
    }
    if (word === 'the' || word === 'The' || (word === 'THE' && tag === 'DT')) {
      return [ctx.future_vowel === true ? 'ði' : 'ðə', 4];
    }
    if (tag === 'IN' && /^vs\.?$/i.test(word)) return this.lookup('versus', null, null, ctx);
    if (word === 'used' || word === 'Used' || word === 'USED') {
      const entry = this.golds('used');
      if ((tag === 'VBD' || tag === 'JJ') && ctx.future_to) return [entry.VBD, 4];
      return [entry.DEFAULT, 4];
    }
    return [null, null];
  }

  isKnown(word) {
    if (this.inGolds(word) || has(SYMBOLS, word) || this.inSilvers(word)) return true;
    if (!isAlpha(word) || !lexiconChars(word)) return false;
    if (Array.from(word).length === 1) return true;
    if (word === word.toUpperCase() && this.inGolds(word.toLowerCase())) return true;
    return word.slice(1) === word.slice(1).toUpperCase();
  }

  lookup(word, tag, stress, ctx) {
    let isNNP = null;
    if (word === word.toUpperCase() && !this.inGolds(word)) {
      word = word.toLowerCase();
      isNNP = tag === 'NNP';
    }
    let ps = this.golds(word);
    let rating = 4;
    if ((ps === undefined || ps === null) && !isNNP) {
      ps = this.silvers(word);
      rating = 3;
    }
    if (ps !== null && typeof ps === 'object') {
      if (ctx && ctx.future_vowel === null && has(ps, 'None')) tag = 'None';
      else if (tag === null || tag === undefined || !has(ps, tag)) tag = parentTag(tag);
      ps = tag !== null && tag !== undefined && has(ps, tag) ? ps[tag] : ps.DEFAULT;
    }
    if (ps === undefined) ps = null;
    if (ps === null || (isNNP && !ps.includes(PRIMARY))) {
      [ps, rating] = this.getNNP(word);
      if (ps !== null) return [ps, rating];
    }
    return [applyStress(ps, stress), rating];
  }

  _s(stem) {
    if (!stem) return null;
    const last = stem[stem.length - 1];
    if ('ptkfθ'.includes(last)) return stem + 's';
    if ('szʃʒʧʤ'.includes(last)) return stem + 'ᵻz';
    return stem + 'z';
  }

  stemS(word, tag, stress, ctx) {
    let stem;
    if (word.length < 3 || !word.endsWith('s')) return [null, null];
    if (!word.endsWith('ss') && this.isKnown(word.slice(0, -1))) stem = word.slice(0, -1);
    else if ((word.endsWith("'s") || (word.length > 4 && word.endsWith('es') && !word.endsWith('ies')))
             && this.isKnown(word.slice(0, -2))) stem = word.slice(0, -2);
    else if (word.length > 4 && word.endsWith('ies') && this.isKnown(word.slice(0, -3) + 'y')) stem = word.slice(0, -3) + 'y';
    else return [null, null];
    const [ps, rating] = this.lookup(stem, tag, stress, ctx);
    return [this._s(ps), rating];
  }

  _ed(stem) {
    if (!stem) return null;
    const last = stem[stem.length - 1];
    if ('pkfθʃsʧ'.includes(last)) return stem + 't';
    if (last === 'd') return stem + 'ᵻd';
    if (last !== 't') return stem + 'd';
    if (stem.length < 2) return stem + 'ɪd';
    if (US_TAUS.has(stem[stem.length - 2])) return stem.slice(0, -1) + 'ɾᵻd';
    return stem + 'ᵻd';
  }

  stemEd(word, tag, stress, ctx) {
    let stem;
    if (word.length < 4 || !word.endsWith('d')) return [null, null];
    if (!word.endsWith('dd') && this.isKnown(word.slice(0, -1))) stem = word.slice(0, -1);
    else if (word.length > 4 && word.endsWith('ed') && !word.endsWith('eed') && this.isKnown(word.slice(0, -2))) stem = word.slice(0, -2);
    else return [null, null];
    const [ps, rating] = this.lookup(stem, tag, stress, ctx);
    return [this._ed(ps), rating];
  }

  _ing(stem) {
    if (!stem) return null;
    if (stem.length > 1 && stem[stem.length - 1] === 't' && US_TAUS.has(stem[stem.length - 2])) return stem.slice(0, -1) + 'ɾɪŋ';
    return stem + 'ɪŋ';
  }

  stemIng(word, tag, stress, ctx) {
    let stem;
    if (word.length < 5 || !word.endsWith('ing')) return [null, null];
    if (word.length > 5 && this.isKnown(word.slice(0, -3))) stem = word.slice(0, -3);
    else if (this.isKnown(word.slice(0, -3) + 'e')) stem = word.slice(0, -3) + 'e';
    else if (word.length > 5 && DOUBLED_ING.test(word) && this.isKnown(word.slice(0, -4))) stem = word.slice(0, -4);
    else return [null, null];
    const [ps, rating] = this.lookup(stem, tag, stress, ctx);
    return [this._ing(ps), rating];
  }

  getWord(word, tag, stress, ctx) {
    const special = this.getSpecialCase(word, tag, stress, ctx);
    if (special[0] !== null && special[0] !== undefined) return special;
    const wl = word.toLowerCase();
    if (Array.from(word).length > 1 && isAlpha(word.replaceAll("'", '')) && word !== wl
        && (tag !== 'NNP' || Array.from(word).length > 7)
        && !this.inGolds(word) && !this.inSilvers(word)
        && (word === word.toUpperCase() || word.slice(1) === word.slice(1).toLowerCase())
        && (this.inGolds(wl) || this.inSilvers(wl)
            || [this.stemS, this.stemEd, this.stemIng].some((fn) => fn.call(this, wl, tag, stress, ctx)[0]))) {
      word = wl;
    }
    if (this.isKnown(word)) return this.lookup(word, tag, stress, ctx);
    if (word.endsWith("s'") && this.isKnown(word.slice(0, -2) + "'s")) return this.lookup(word.slice(0, -2) + "'s", tag, stress, ctx);
    if (word.endsWith("'") && this.isKnown(word.slice(0, -1))) return this.lookup(word.slice(0, -1), tag, stress, ctx);
    const s = this.stemS(word, tag, stress, ctx);
    if (s[0] !== null) return s;
    const ed = this.stemEd(word, tag, stress, ctx);
    if (ed[0] !== null) return ed;
    const ing = this.stemIng(word, tag, stress === null ? 0.5 : stress, ctx);
    if (ing[0] !== null) return ing;
    return [null, null];
  }

  static isCurrency(word) {
    if (!word.includes('.')) return true;
    if (count(word, '.') > 1) return false;
    return word.split('.')[1].length < 3;
  }

  getNumber(word, currency, isHead, numFlags) {
    const m = /[a-z']+$/.exec(word);
    const suffix = m ? m[0] : null;
    if (suffix) word = word.slice(0, -suffix.length);
    const result = [];
    if (word.startsWith('-')) {
      result.push(this.lookup('minus', null, null, null));
      word = word.slice(1);
    }
    const extend = (num, first = true, escape = false) => {
      const splits = (escape ? num : cardinal(typeof num === 'string' ? BigInt(num) : num)).split(/[^a-z]+/);
      splits.forEach((w, i) => {
        if (w !== 'and' || numFlags.includes('&')) {
          if (first && i === 0 && splits.length > 1 && w === 'one' && numFlags.includes('a')) result.push(['ə', 4]);
          else result.push(this.lookup(w, null, w === 'point' ? -2 : null, null));
        } else if (w === 'and' && numFlags.includes('n') && result.length) {
          const prev = result[result.length - 1];
          result[result.length - 1] = [prev[0] + 'ən', prev[1]];
        }
      });
    };
    const isOrdinal = suffix !== null && ORDINALS.has(suffix);
    try {
      if (isDigit(word) && isOrdinal) extend(ordinal(BigInt(word)), true, true);
      else if (!result.length && word.length === 4 && !has(CURRENCIES, currency ?? '') && isDigit(word)) extend(year(BigInt(word)), true, true);
      else if (!isHead && !word.includes('.')) {
        const num = word.replaceAll(',', '');
        if (num[0] === '0' || num.length > 3) for (const n of num) extend(n, false);
        else if (num.length === 3 && !num.endsWith('00')) {
          extend(num[0]);
          if (num[1] === '0') {
            result.push(this.lookup('O', null, -2, null));
            extend(num[2], false);
          } else extend(num.slice(1), false);
        } else extend(num);
      } else if (count(word, '.') > 1 || !isHead) {
        let first = true;
        for (const num of word.replaceAll(',', '').split('.')) {
          if (num) {
            if (num[0] === '0' || (num.length !== 2 && Array.from(num.slice(1)).some((n) => n !== '0'))) for (const n of num) extend(n, false);
            else extend(num, first);
          }
          first = false;
        }
      } else if (has(CURRENCIES, currency ?? '') && Lexicon.isCurrency(word)) {
        const units = CURRENCIES[currency];
        let pairs = word.replaceAll(',', '').split('.').slice(0, units.length).map((num, i) => [num ? BigInt(num) : 0n, units[i]]);
        if (pairs.length > 1) {
          if (pairs[1][0] === 0n) pairs = pairs.slice(0, 1);
          else if (pairs[0][0] === 0n) pairs = pairs.slice(1);
        }
        pairs.forEach(([num, unit], i) => {
          if (i > 0) result.push(this.lookup('and', null, null, null));
          extend(num, i === 0);
          result.push(num !== 1n && unit !== 'pence' ? this.stemS(unit + 's', null, null, null) : this.lookup(unit, null, null, null));
        });
      } else {
        let spoken;
        if (isDigit(word)) spoken = cardinal(BigInt(word));
        else if (!word.includes('.')) {
          const n = BigInt(word.replaceAll(',', ''));
          spoken = isOrdinal ? ordinal(n) : cardinal(n);
        } else {
          const plain = word.replaceAll(',', '');
          if (plain[0] === '.') spoken = 'point ' + Array.from(plain.slice(1)).map((n) => cardinal(BigInt(n))).join(' ');
          else spoken = fromFloat(plain);
        }
        extend(spoken, true, true);
      }
    } catch {
      return [null, null];          // a number Python's num2words cannot say either (it raises there)
    }
    if (!result.length) return [null, null];
    const joined = result.map((r) => r[0]).join(' ');
    const rating = Math.min(...result.map((r) => r[1]));
    if (suffix === 's' || suffix === "'s") return [this._s(joined), rating];
    if (suffix === 'ed' || suffix === "'d") return [this._ed(joined), rating];
    if (suffix === 'ing') return [this._ing(joined), rating];
    return [joined, rating];
  }

  appendCurrency(ps, currency) {
    if (!currency) return ps;
    const units = CURRENCIES[currency];
    const name = units ? this.stemS(units[0] + 's', null, null, null)[0] : null;
    return name ? `${ps} ${name}` : ps;
  }

  static isNumber(word, isHead) {
    if (every(word, (c) => !isDigit(c))) return false;
    for (const s of ['ing', "'d", 'ed', "'s", 'st', 'nd', 'rd', 'th', 's']) {
      if (word.endsWith(s)) {
        word = word.slice(0, -s.length);
        break;
      }
    }
    return Array.from(word).every((c, i) => isDigit(c) || c === ',' || c === '.' || (isHead && i === 0 && c === '-'));
  }

  /** One token (or several merged into one) -> [phonemes, rating], or [null, null] if the lexicon cannot say it. */
  call(tk, ctx) {
    let word = (tk._.alias === null || tk._.alias === undefined ? tk.text : tk._.alias).replaceAll('‘', "'").replaceAll('’', "'");
    word = Array.from(word.normalize('NFKC')).map(numericIfNeeded).join('');
    const stress = word === word.toLowerCase() ? null : CAP_STRESSES[word === word.toUpperCase() ? 1 : 0];
    const [ps, rating] = this.getWord(word, tk.tag, stress, ctx);
    if (ps !== null && ps !== undefined) return [applyStress(this.appendCurrency(ps, tk._.currency), tk._.stress), rating];
    if (Lexicon.isNumber(word, tk._.is_head)) {
      const [nps, nrating] = this.getNumber(word, tk._.currency, tk._.is_head, tk._.num_flags);
      return [applyStress(nps, tk._.stress), nrating];
    }
    return [null, null];
  }
}

export function subtokenize(word) {
  return Array.from(word.matchAll(SUBTOKEN), (m) => m[0]);
}

function tokenContext(ctx, ps, token) {
  let vowel = ctx.future_vowel;
  if (ps) {
    for (const c of ps) {
      if (NON_QUOTE_PUNCTS.has(c)) {
        vowel = null;
        break;
      }
      if (VOWELS.has(c) || CONSONANTS.has(c)) {
        vowel = VOWELS.has(c);
        break;
      }
    }
  }
  const futureTo = token.text === 'to' || token.text === 'To' || (token.text === 'TO' && (token.tag === 'TO' || token.tag === 'IN'));
  return { future_vowel: vowel, future_to: futureTo };
}

function allJunk(text) {
  return every(text, (c) => SUBTOKEN_JUNKS.has(c));
}

function retokenize(tokens) {
  const words = [];
  let currency = null;
  tokens.forEach((token, i) => {
    let tks;
    if (token._.alias === null && token.phonemes === null) {
      tks = subtokenize(token.text).map((t) => ({
        ...token, text: t, whitespace: '', _: { is_head: true, alias: null, stress: token._.stress, currency: null, num_flags: token._.num_flags, prespace: false, rating: null },
      }));
    } else tks = [token];
    if (!tks.length) return;                     // (an empty token text; spaCy never makes one)
    tks[tks.length - 1].whitespace = token.whitespace;
    tks.forEach((tk, j) => {
      const fixed = () => tk._.alias !== null || tk.phonemes !== null;
      if (fixed()) {
        // already decided
      } else if (tk.tag === '$' && has(CURRENCIES, tk.text)) {
        currency = tk.text;
        tk.phonemes = '';
        tk._.rating = 4;
      } else if (tk.tag === ':' && (tk.text === '-' || tk.text === '–')) {
        tk.phonemes = '—';
        tk._.rating = 3;
      } else if (PUNCT_TAGS.has(tk.tag) && !every(tk.text, (c) => /^[a-z]$/.test(c.toLowerCase()))) {
        tk.phonemes = has(PUNCT_TAG_PHONEMES, tk.tag) ? PUNCT_TAG_PHONEMES[tk.tag] : Array.from(tk.text).filter((c) => PUNCTS.has(c)).join('');
        tk._.rating = 4;
      } else if (currency !== null) {
        if (tk.tag !== 'CD') currency = null;
        else if (j + 1 === tks.length && (i + 1 === tokens.length || tokens[i + 1].tag !== 'CD')) tk._.currency = currency;
      } else if (j > 0 && j < tks.length - 1 && tk.text === '2') {
        const before = Array.from(tks[j - 1].text).pop();
        const after = Array.from(tks[j + 1].text)[0];
        if (isAlpha(before + after)) tk._.alias = 'to';
      }
      const lastWord = words[words.length - 1];
      if (fixed()) words.push(tk);
      else if (Array.isArray(lastWord) && !lastWord[lastWord.length - 1].whitespace) {
        tk._.is_head = false;
        lastWord.push(tk);
      } else words.push(tk.whitespace ? tk : [tk]);
    });
  });
  return words.map((w) => (Array.isArray(w) && w.length === 1 ? w[0] : w));
}

function resolveTokens(tokens) {
  const text = tokens.slice(0, -1).map((t) => t.text + t.whitespace).join('') + tokens[tokens.length - 1].text;
  const kinds = new Set();
  for (const c of text) if (!SUBTOKEN_JUNKS.has(c)) kinds.add(isAlpha(c) ? 0 : (isDigit(c) ? 1 : 2));
  const prespace = text.includes(' ') || text.includes('/') || kinds.size > 1;
  tokens.forEach((tk, i) => {
    if (tk.phonemes === null) {
      if (i === tokens.length - 1 && NON_QUOTE_PUNCTS.has(tk.text)) {
        tk.phonemes = tk.text;
        tk._.rating = 3;
      } else if (allJunk(tk.text)) {
        tk.phonemes = '';
        tk._.rating = 3;
      }
    } else if (i > 0) tk._.prespace = prespace;
  });
  if (prespace) return;
  let indices = [];
  tokens.forEach((tk, i) => {
    if (tk.phonemes) indices.push([tk.phonemes.includes(PRIMARY) ? 1 : 0, stressWeight(tk.phonemes), i]);
  });
  if (indices.length === 2 && Array.from(tokens[indices[0][2]].text).length === 1) {
    const i = indices[1][2];
    tokens[i].phonemes = applyStress(tokens[i].phonemes, -0.5);
    return;
  }
  if (indices.length < 2 || indices.reduce((n, x) => n + x[0], 0) <= Math.floor((indices.length + 1) / 2)) return;
  indices = indices.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).slice(0, Math.floor(indices.length / 2));
  for (const [, , i] of indices) tokens[i].phonemes = applyStress(tokens[i].phonemes, -0.5);
}

export class G2P {
  /**
   * @param {object} o
   * @param {{call: (text: string) => Array<{text: string, ws: boolean, tag: string}>}} o.nlp  tokenizer and tagger
   * @param {Lexicon} o.lexicon
   * @param {(token: object) => [string|null, number|null]} [o.fallback]  for words the lexicon lacks
   * @param {string} [o.unk]  what to write for a token nothing could say
   */
  constructor({ nlp, lexicon, fallback = null, unk = '❓' }) {
    this.nlp = nlp;
    this.lexicon = lexicon;
    this.fallback = fallback;
    this.unk = unk;
  }

  /** text -> [phonemes, tokens] */
  call(text) {
    text = text.replace(/^[\t-\r\x1c-\x1f\x85\p{Z}]+/u, '');
    let tokens = this.nlp.call(text).map((t) => newToken(t.text, t.tag, t.ws ? ' ' : ''));
    tokens = retokenize(tokens);
    let ctx = { future_vowel: null, future_to: false };
    for (let i = tokens.length - 1; i >= 0; i--) {
      const w = tokens[i];
      if (!Array.isArray(w)) {
        if (w.phonemes === null) [w.phonemes, w.rating] = this.lexicon.call(w, ctx);
        if (w.phonemes === null && this.fallback) [w.phonemes, w.rating] = this.fallback(w);
        if (w.phonemes === undefined) w.phonemes = null;
        ctx = tokenContext(ctx, w.phonemes, w);
        continue;
      }
      let left = 0;
      let right = w.length;
      let shouldFallback = false;
      while (left < right) {
        const part = w.slice(left, right);
        const tk = part.some((t) => t._.alias !== null || t.phonemes !== null) ? null : mergeTokens(part);
        const [ps, rating] = tk === null ? [null, null] : this.lexicon.call(tk, ctx);
        if (ps !== null && ps !== undefined) {
          w[left].phonemes = ps;
          w[left]._.rating = rating;
          for (const x of w.slice(left + 1, right)) x.phonemes = '';
          ctx = tokenContext(ctx, ps, tk);
          right = left;
          left = 0;
        } else if (left + 1 < right) left += 1;
        else {
          right -= 1;
          const last = w[right];
          if (last.phonemes === null) {
            if (allJunk(last.text)) {
              last.phonemes = '';
              last._.rating = 3;
            } else if (this.fallback) {
              shouldFallback = true;
              break;
            }
          }
          left = 0;
        }
      }
      if (shouldFallback) {
        const [ps, rating] = this.fallback(mergeTokens(w));
        w[0].phonemes = ps ?? null;
        w[0]._.rating = rating;
        for (let j = 1; j < w.length; j++) {
          w[j].phonemes = '';
          w[j]._.rating = rating;
        }
      } else resolveTokens(w);
    }
    tokens = tokens.map((tk) => (Array.isArray(tk) ? mergeTokens(tk, this.unk) : tk));
    for (const tk of tokens) if (tk.phonemes) tk.phonemes = tk.phonemes.replaceAll('ɾ', 'T').replaceAll('ʔ', 't');
    const result = tokens.map((tk) => (tk.phonemes === null ? this.unk : tk.phonemes) + tk.whitespace).join('');
    return [result, tokens];
  }
}
