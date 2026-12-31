// The part of spaCy that misaki's English G2P needs, in plain JavaScript: the English tokenizer and the
// part-of-speech tagger of en_core_web_sm.
//
// Ported from spaCy 3.8 (spacy/tokenizer.pyx: _tokenize_affixes, _split_affixes, _attach_tokens,
// _apply_special_cases; spacy/lang/lex_attrs.py: word_shape) and thinc 8.3 (HashEmbed, Maxout, LayerNorm,
// expand_window, residual, Softmax and MurmurHash3_x86_128_uint64 of thinc/backends/numpy_ops.pyx), both
// MIT, Copyright (C) ExplosionAI GmbH. The rules and weights come from en_core_web_sm 3.8.0 (MIT) through
// tools/export_spacy_en.py. Python to JavaScript; the behaviour is kept, including the order in which rules
// are tried.
//
// Strings are sequences of code points in Python and of UTF-16 units here. Lengths are only ever compared
// with each other, so the unit does not matter, except where the code below says "code points".

/** Python's str.isspace() for one character. */
const PY_SPACE = /^[\t-\r\x1c-\x1f\x85\p{Z}]$/u;   // \p{Z}: the Unicode space, line and paragraph separators
const IS_ALPHA = /^\p{L}$/u;
const IS_UPPER = /^\p{Lu}$/u;
const IS_DECIMAL = /^\p{Nd}$/u;

const MASK64 = (1n << 64n) - 1n;
const utf8 = new TextEncoder();

/** MurmurHash64A of the UTF-8 bytes with seed 1: spaCy's hash of a string (spacy.strings.hash_string). */
export function hashString(string) {
  const bytes = utf8.encode(string);
  const m = 0xc6a4a7935bd1e995n;
  const len = bytes.length;
  let h = (1n ^ (BigInt(len) * m)) & MASK64;
  const blocks = len >> 3;
  for (let i = 0; i < blocks; i++) {
    let k = 0n;
    for (let j = 7; j >= 0; j--) k = (k << 8n) | BigInt(bytes[i * 8 + j]);
    k = (k * m) & MASK64;
    k ^= k >> 47n;
    k = (k * m) & MASK64;
    h ^= k;
    h = (h * m) & MASK64;
  }
  const rest = len & 7;
  if (rest) {
    let t = 0n;
    for (let j = rest - 1; j >= 0; j--) t = (t << 8n) | BigInt(bytes[blocks * 8 + j]);
    h ^= t;
    h = (h * m) & MASK64;
  }
  h ^= h >> 47n;
  h = (h * m) & MASK64;
  h ^= h >> 47n;
  return h;
}

function fmix64(h) {
  h ^= h >> 33n;
  h = (h * 0xff51afd7ed558ccdn) & MASK64;
  h ^= h >> 33n;
  h = (h * 0xc4ceb9fe1a85ec53n) & MASK64;
  h ^= h >> 33n;
  return h;
}

/** thinc's four 32-bit row keys for one 64-bit attribute value (ops.hash). */
export function rowKeys(value, seed) {
  const s = BigInt(seed);
  let h1 = (value * 0x87c37b91114253d5n) & MASK64;
  h1 = ((h1 << 31n) | (h1 >> 33n)) & MASK64;
  h1 = (h1 * 0x4cf5ad432745937fn) & MASK64;
  h1 ^= s;
  h1 ^= 8n;
  let h2 = s ^ 8n;
  h1 = (h1 + h2) & MASK64;
  h2 = (h2 + h1) & MASK64;
  h1 = fmix64(h1);
  h2 = fmix64(h2);
  h1 = (h1 + h2) & MASK64;
  h2 = (h2 + h1) & MASK64;
  return [Number(h1 & 0xffffffffn), Number(h1 >> 32n), Number(h2 & 0xffffffffn), Number(h2 >> 32n)];
}

function isSpaceString(s) {
  if (!s) return false;
  for (const ch of s) if (!PY_SPACE.test(ch)) return false;
  return true;
}

/** Half-precision floats (IEEE 754 binary16, little endian) as a Float32Array. */
function float16ToFloat32(bytes) {
  const n = bytes.byteLength >> 1;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const h = view.getUint16(i * 2, true);
    const sign = h & 0x8000 ? -1 : 1;
    const exp = (h >> 10) & 0x1f;
    const frac = h & 0x3ff;
    if (exp === 0) out[i] = sign * frac * 2 ** -24;
    else if (exp === 31) out[i] = frac ? NaN : sign * Infinity;
    else out[i] = sign * (1 + frac / 1024) * 2 ** (exp - 15);
  }
  return out;
}

/** Read data/spacy_en/tagger.bin: "KT2T", a JSON header, then the tensors. */
function readTagger(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== 'KT2T') throw new Error('not a tagger file');
  const headLen = view.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + headLen)));
  const base = 8 + headLen;
  const width = header.dtype === 'float16' ? 2 : 4;
  const tensors = {};
  for (const [name, t] of Object.entries(header.tensors)) {
    const count = t.shape.reduce((a, b) => a * b, 1);
    const raw = bytes.subarray(base + t.offset, base + t.offset + count * width);
    let data;
    if (width === 2) data = float16ToFloat32(raw);
    else {
      data = new Float32Array(count);
      const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
      for (let i = 0; i < count; i++) data[i] = dv.getFloat32(i * 4, true);
    }
    tensors[name] = { shape: t.shape, data };
  }
  return { seeds: header.seeds, tensors };
}

export class SpacyEnglish {
  /**
   * @param {object} rules   data/spacy_en/tokenizer.json, parsed
   * @param {ArrayBuffer|Uint8Array} [tagger]  data/spacy_en/tagger.bin; without it only tokenize() works
   */
  constructor(rules, tagger) {
    this.prefix = new RegExp(rules.prefix, 'u');
    this.suffix = new RegExp(rules.suffix, 'u');
    this.infix = new RegExp(rules.infix, 'gu');
    this.url = new RegExp(rules.url, 'u');
    this.rules = new Map(Object.entries(rules.rules));
    this.lexemeNorm = rules.lexeme_norm;
    this.baseNorms = rules.base_norms;
    this.digitExtra = new Set(rules.digit_extra);
    this.symbols = new Map(Object.entries(rules.symbols));
    this.labels = rules.labels;
    // Special cases that the affix rules would split: matched again on the finished tokens, as spaCy's
    // PhraseMatcher does. Keyed by the first token of the split form.
    this.special = new Map();
    for (const string of this.rules.keys()) {
      if (this._findPrefix(string) || this._findInfix(string).length || this._findSuffix(string)
          || string.includes(' ')) {
        const pattern = this._tokenizeAffixes(string, false).map((t) => t.text);
        if (!pattern.length) continue;
        if (!this.special.has(pattern[0])) this.special.set(pattern[0], []);
        this.special.get(pattern[0]).push(pattern);
      }
    }
    this.net = tagger ? readTagger(tagger) : null;
    this._rows = new Map();          // attribute string -> row indices, per embedding table
  }

  // ---- tokenizer ---------------------------------------------------------------------------------
  _findPrefix(s) {
    const m = this.prefix.exec(s);
    return m ? m[0].length : 0;
  }

  _findSuffix(s) {
    const m = this.suffix.exec(s);
    return m ? m[0].length : 0;
  }

  _findInfix(s) {
    const out = [];
    for (const m of s.matchAll(this.infix)) out.push([m.index, m.index + m[0].length]);
    return out;
  }

  _pushSpecial(tokens, string) {
    for (const [orth, norm] of this.rules.get(string)) tokens.push({ text: orth, ws: false, norm: norm ?? null });
  }

  _splitAffixes(string, prefixes, suffixes, withSpecial) {
    let lastSize = 0;
    while (string && string.length !== lastSize) {
      if (withSpecial && this.rules.has(string)) break;
      lastSize = string.length;
      const preLen = this._findPrefix(string);
      let prefix, minusPre, suffix, minusSuf;
      if (preLen !== 0) {
        prefix = string.slice(0, preLen);
        minusPre = string.slice(preLen);
        if (minusPre && withSpecial && this.rules.has(minusPre)) {
          string = minusPre;
          prefixes.push(prefix);
          break;
        }
      }
      const sufLen = this._findSuffix(string.slice(preLen));
      if (sufLen !== 0) {
        suffix = string.slice(string.length - sufLen);
        minusSuf = string.slice(0, string.length - sufLen);
        if (minusSuf && withSpecial && this.rules.has(minusSuf)) {
          string = minusSuf;
          suffixes.push(suffix);
          break;
        }
      }
      if (preLen && sufLen && preLen + sufLen <= string.length) {
        string = string.slice(preLen, string.length - sufLen);
        prefixes.push(prefix);
        suffixes.push(suffix);
      } else if (preLen) {
        string = minusPre;
        prefixes.push(prefix);
      } else if (sufLen) {
        string = minusSuf;
        suffixes.push(suffix);
      }
    }
    return string;
  }

  _attach(tokens, string, prefixes, suffixes, withSpecial) {
    const plain = (text) => tokens.push({ text, ws: false, norm: null });
    for (const p of prefixes) plain(p);
    if (string) {
      if (withSpecial && this.rules.has(string)) this._pushSpecial(tokens, string);
      else if (this.url.test(string)) plain(string);
      else {
        const matches = this._findInfix(string);
        if (!matches.length) plain(string);
        else {
          let start = 0;
          for (const [a, b] of matches) {
            if (a === 0) continue;                    // an infix at the very start is not one
            if (a !== start) plain(string.slice(start, a));
            if (a !== b) plain(string.slice(a, b));
            start = b;
          }
          if (start < string.length) plain(string.slice(start));
        }
      }
    }
    for (let i = suffixes.length - 1; i >= 0; i--) plain(suffixes[i]);
  }

  _tokenizeSpan(tokens, span, withSpecial) {
    if (withSpecial && this.rules.has(span)) return this._pushSpecial(tokens, span);
    const prefixes = [];
    const suffixes = [];
    const rest = this._splitAffixes(span, prefixes, suffixes, withSpecial);
    this._attach(tokens, rest, prefixes, suffixes, withSpecial);
  }

  _tokenizeAffixes(string, withSpecial) {
    const tokens = [];
    if (!string) return tokens;
    let i = 0;
    let start = 0;
    let inWs = null;
    for (const uc of string) {
      const space = PY_SPACE.test(uc);
      if (inWs === null) inWs = space;
      if (space !== inWs) {
        if (start < i) this._tokenizeSpan(tokens, string.slice(start, i), withSpecial);
        if (uc === ' ') {
          tokens[tokens.length - 1].ws = true;
          start = i + 1;
        } else start = i;
        inWs = !inWs;
      }
      i += uc.length;
    }
    if (start < i) this._tokenizeSpan(tokens, string.slice(start), withSpecial);
    return tokens;
  }

  _applySpecialCases(tokens) {
    if (!this.special.size) return tokens;
    const matches = [];
    for (let i = 0; i < tokens.length; i++) {
      const candidates = this.special.get(tokens[i].text);
      if (!candidates) continue;
      for (const pattern of candidates) {
        if (i + pattern.length > tokens.length) continue;
        let ok = true;
        for (let k = 1; k < pattern.length && ok; k++) ok = tokens[i + k].text === pattern[k];
        if (ok) matches.push([i, i + pattern.length]);
      }
    }
    if (!matches.length) return tokens;
    // Longest first, then leftmost; a span is kept if neither of its ends is already taken.
    matches.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]) || a[0] - b[0]);
    const seen = new Set();
    const kept = new Map();
    for (const [a, b] of matches) {
      if (!seen.has(a) && !seen.has(b - 1)) kept.set(a, b);
      for (let k = a; k < b; k++) seen.add(k);
    }
    const out = [];
    for (let i = 0; i < tokens.length;) {
      const end = kept.get(i);
      if (end === undefined) {
        out.push(tokens[i++]);
        continue;
      }
      let text = '';
      for (let k = i; k < end; k++) text += tokens[k].text + (k < end - 1 && tokens[k].ws ? ' ' : '');
      if (this.rules.has(text)) {
        this._pushSpecial(out, text);
        out[out.length - 1].ws = tokens[end - 1].ws;
      } else for (let k = i; k < end; k++) out.push(tokens[k]);
      i = end;
    }
    return out;
  }

  /** text -> [{text, ws, norm}]: `ws` says a space follows, `norm` is set by special cases only. */
  tokenize(text) {
    return this._applySpecialCases(this._tokenizeAffixes(text, true));
  }

  // ---- lexical attributes ------------------------------------------------------------------------
  /** spaCy's id of a string: a fixed number for its built-in symbols ("X", "det", ...), else the hash. */
  stringId(string) {
    const symbol = this.symbols.get(string);
    return symbol === undefined ? hashString(string) : BigInt(symbol);
  }

  norm(token) {
    if (token.norm !== null && token.norm !== undefined) return token.norm;
    const text = token.text;
    const fromTable = this.lexemeNorm[this.stringId(text).toString()];
    if (fromTable !== undefined) return fromTable;
    if (Object.prototype.hasOwnProperty.call(this.baseNorms, text)) return this.baseNorms[text];
    return text.toLowerCase();
  }

  shape(text) {
    const chars = Array.from(text);
    if (chars.length >= 100) return 'LONG';
    let out = '';
    let last = '';
    let seq = 0;
    for (const ch of chars) {
      let c;
      if (IS_ALPHA.test(ch)) c = IS_UPPER.test(ch) ? 'X' : 'x';
      else if (IS_DECIMAL.test(ch) || this.digitExtra.has(ch)) c = 'd';
      else c = ch;
      if (c === last) seq += 1;
      else {
        seq = 0;
        last = c;
      }
      if (seq < 4) out += c;
    }
    return out;
  }

  /** The six attributes the tagger reads, as strings (the last two as 0 / 1). */
  features(token) {
    const chars = Array.from(token.text);
    return [this.norm(token), chars[0], chars.slice(-3).join(''), this.shape(token.text),
      token.ws ? 1 : 0, isSpaceString(token.text) ? 1 : 0];
  }

  // ---- tagger ------------------------------------------------------------------------------------
  _embedRows(column, value) {
    const key = column + ':' + value;
    let rows = this._rows.get(key);
    if (!rows) {
      const id = typeof value === 'number' ? BigInt(value) : this.stringId(value);
      const nV = this.net.tensors[`embed${column}.E`].shape[0];
      rows = rowKeys(id, this.net.seeds[column]).map((k) => k % nV);
      if (this._rows.size > 50000) this._rows.clear();
      this._rows.set(key, rows);
    }
    return rows;
  }

  /** One Maxout layer followed by LayerNorm, on a row-major matrix of `n` rows. */
  _maxoutNorm(name, X, n, nI) {
    const { tensors } = this.net;
    const W = tensors[`${name}.W`].data;
    const b = tensors[`${name}.b`].data;
    const G = tensors[`${name}.G`].data;
    const nb = tensors[`${name}.nb`].data;
    const [nO, nP] = tensors[`${name}.W`].shape;
    const Y = new Float32Array(n * nO);
    for (let r = 0; r < n; r++) {
      const x0 = r * nI;
      let mean = 0;
      for (let o = 0; o < nO; o++) {
        let best = -Infinity;
        for (let p = 0; p < nP; p++) {
          const w0 = (o * nP + p) * nI;
          let acc = b[o * nP + p];
          for (let i = 0; i < nI; i++) acc += W[w0 + i] * X[x0 + i];
          if (acc > best) best = acc;
        }
        Y[r * nO + o] = best;
        mean += best;
      }
      mean /= nO;
      let variance = 0;
      for (let o = 0; o < nO; o++) {
        const d = Y[r * nO + o] - mean;
        variance += d * d;
      }
      const scale = 1 / Math.sqrt(variance / nO + 1e-8);
      for (let o = 0; o < nO; o++) Y[r * nO + o] = (Y[r * nO + o] - mean) * scale * G[o] + nb[o];
    }
    return Y;
  }

  /** The tok2vec output for the tokens: [n][width]. */
  encode(tokens) {
    if (!this.net) throw new Error('the tagger weights were not loaded');
    const { tensors } = this.net;
    const n = tokens.length;
    const width = tensors['embed0.E'].shape[1];
    const nEmbed = this.net.seeds.length;
    // MultiHashEmbed: each attribute picks four rows of its table, summed; the six sums side by side.
    const E = new Float32Array(n * width * nEmbed);
    for (let t = 0; t < n; t++) {
      const feats = this.features(tokens[t]);
      for (let c = 0; c < nEmbed; c++) {
        const table = tensors[`embed${c}.E`].data;
        const base = (t * nEmbed + c) * width;
        for (const row of this._embedRows(c, feats[c])) {
          const r0 = row * width;
          for (let i = 0; i < width; i++) E[base + i] += table[r0 + i];
        }
      }
    }
    const mixed = this._maxoutNorm('mix', E, n, width * nEmbed);
    // MaxoutWindowEncoder: four residual blocks over [left, self, right], with `depth` rows of zero
    // padding on each side that pass through the blocks like any other row.
    const depth = 4;
    const N = n + 2 * depth;
    let X = new Float32Array(N * width);
    X.set(mixed, depth * width);
    for (let layer = 0; layer < depth; layer++) {
      const cols = new Float32Array(N * width * 3);
      for (let r = 0; r < N; r++) {
        if (r > 0) cols.set(X.subarray((r - 1) * width, r * width), r * width * 3);
        cols.set(X.subarray(r * width, (r + 1) * width), r * width * 3 + width);
        if (r < N - 1) cols.set(X.subarray((r + 1) * width, (r + 2) * width), r * width * 3 + 2 * width);
      }
      const Y = this._maxoutNorm(`enc${layer}`, cols, N, width * 3);
      for (let i = 0; i < Y.length; i++) Y[i] += X[i];
      X = Y;
    }
    const out = [];
    for (let t = 0; t < n; t++) out.push(X.subarray((t + depth) * width, (t + depth + 1) * width));
    return out;
  }

  /** Set `tag` on every token (Penn Treebank tags, as spaCy's tagger gives them). */
  tag(tokens) {
    if (!tokens.length) return tokens;
    const { tensors } = this.net;
    const W = tensors['out.W'].data;
    const b = tensors['out.b'].data;
    const [nO, nI] = tensors['out.W'].shape;
    const vectors = this.encode(tokens);
    for (let t = 0; t < tokens.length; t++) {
      const x = vectors[t];
      let best = -Infinity;
      let arg = 0;
      for (let o = 0; o < nO; o++) {
        let acc = b[o];
        for (let i = 0; i < nI; i++) acc += W[o * nI + i] * x[i];
        if (acc > best) {
          best = acc;
          arg = o;
        }
      }
      tokens[t].tag = this.labels[arg];
    }
    return tokens;
  }

  /** text -> tagged tokens, like `nlp(text)` with the tok2vec and tagger components. */
  call(text) {
    return this.tag(this.tokenize(text));
  }
}
