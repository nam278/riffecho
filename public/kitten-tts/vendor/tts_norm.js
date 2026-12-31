// TTS text normalisation: expand text to its SPOKEN form before G2P.
//
// Ported from kittenml's `kittentts2_tiny/frontend/tts_norm.py` (KittenML, Apache-2.0),
// Python to JavaScript, behaviour kept. The speech models were trained on text that went
// through the Python normaliser, so this port returns the same string as Python for the
// same input, including the reference's quirks ("1 in" is read "one inche", "$5, and"
// loses its comma, "Park St. Then" becomes "Park Saint Then"). Do not "fix" them here.
//
// How the Python regular expressions were carried over (Python 3.12 `re` on `str`):
//  - `\w` is written `[\p{L}\p{N}_]`, `\d` is `\p{Nd}`, and `\b` is built from lookarounds
//    over that word class, because the JavaScript `\b`, `\w` and `\d` are ASCII only.
//  - `\s`, `str.strip()` and `str.isspace()` use Python's white space set, spelled out
//    below. It is not the JavaScript `\s` (which has U+FEFF and lacks U+001C to U+001F
//    and U+0085).
//  - `re.IGNORECASE` is written out as explicit character classes instead of the `i`
//    flag. Python also lets "i" match U+0130 and U+0131, "s" match U+017F and "k" match
//    U+212A, and the JavaScript `i` flag changes what `\p{..}` matches.
//  - `int()` accepts every Unicode decimal digit (U+0663, an Arabic-Indic digit, is 3), so
//    digits are converted by hand, and integers are BigInt because Python integers have no
//    size limit.
//
// One difference is on purpose: this port never throws. The reference catches errors in
// `_card` and `_year` only, so a few malformed inputs make Python raise (see `safe`
// below). Where Python would raise, the port leaves that match as it was and carries on.
//
// Unicode data: Python 3.12 uses Unicode 15.0. NFKC and the `\p{..}` classes here use the
// Unicode version of the JavaScript engine, so a character added to Unicode after 15.0
// can be treated differently from Python. Every character of Unicode 15.0 is treated
// alike.

import { cardinal, ordinal, year as yearWords } from './num2words.js';

const r = String.raw;

// ------------------------------------------------------------------ tables

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

const UNITS = new Map([
  ['km', 'kilometres'], ['mi', 'miles'], ['cm', 'centimetres'], ['mm', 'millimetres'],
  ['kg', 'kilograms'], ['lb', 'pounds'], ['lbs', 'pounds'], ['oz', 'ounces'],
  ['ml', 'millilitres'], ['l', 'litres'], ['ft', 'feet'], ['in', 'inches'],
  ['hr', 'hours'], ['hrs', 'hours'], ['min', 'minutes'], ['mins', 'minutes'],
  ['sec', 'seconds'], ['secs', 'seconds'], ['ms', 'milliseconds'],
  ['gb', 'gigabytes'], ['mb', 'megabytes'], ['kb', 'kilobytes'], ['tb', 'terabytes'],
  ['hz', 'hertz'], ['khz', 'kilohertz'], ['mhz', 'megahertz'], ['ghz', 'gigahertz'],
  ['kw', 'kilowatts'], ['mph', 'miles per hour'], ['kph', 'kilometres per hour'],
]);
const MAG = new Map([['k', 'thousand'], ['m', 'million'], ['b', 'billion'], ['t', 'trillion']]);
const FRACTIONS = new Map([
  ['1/2', 'a half'], ['1/3', 'a third'], ['2/3', 'two thirds'],
  ['1/4', 'a quarter'], ['3/4', 'three quarters'], ['1/8', 'an eighth'],
]);
const ABBREV = [
  ['mr', 'Mister'], ['mrs', 'Missus'], ['ms', 'Miss'], ['dr', 'Doctor'],
  ['prof', 'Professor'], ['rev', 'Reverend'], ['hon', 'Honourable'],
  ['ext', 'extension'], ['approx', 'approximately'], ['vs', 'versus'],
  ['est', 'estimated'], ['dept', 'department'], ['univ', 'university'],
  ['fig', 'figure'], ['eq', 'equation'], ['ref', 'reference'], ['vol', 'volume'],
  ['incl', 'including'], ['excl', 'excluding'], ['min', 'minimum'],
  ['max', 'maximum'], ['avg', 'average'], ['mt', 'mount'], ['ft', 'fort'],
  ['appt', 'appointment'], ['pp', 'pages'], ['jr', 'Junior'], ['sr', 'Senior'],
  ['inc', 'Incorporated'], ['ltd', 'Limited'], ['corp', 'Corporation'],
  ['mins', 'minutes'], ['hrs', 'hours'], ['wks', 'weeks'], ['yrs', 'years'],
];
const DAYS = [
  ['Mon', 'Monday'], ['Tue', 'Tuesday'], ['Tues', 'Tuesday'],
  ['Wed', 'Wednesday'], ['Weds', 'Wednesday'], ['Thu', 'Thursday'],
  ['Thur', 'Thursday'], ['Thurs', 'Thursday'], ['Fri', 'Friday'],
  ['Sat', 'Saturday'], ['Sun', 'Sunday'],
];
const MONTHS_ABBR = [
  ['Jan', 'January'], ['Feb', 'February'], ['Mar', 'March'],
  ['Apr', 'April'], ['Jun', 'June'], ['Jul', 'July'], ['Aug', 'August'],
  ['Sep', 'September'], ['Sept', 'September'], ['Oct', 'October'],
  ['Nov', 'November'], ['Dec', 'December'],
];
// In the reference's order. U+2122 (trade mark) can never match: NFKC has already
// turned it into "TM" by the time the symbols are replaced. It is kept as the reference
// has it.
const SYMBOLS = [
  ['%', ' percent '], ['&', ' and '], ['@', ' at '], ['+', ' plus '],
  ['=', ' equals '], ['\xd7', ' times '], ['\xf7', ' divided by '],
  ['<', ' less than '], ['>', ' greater than '], ['~', ' about '],
  ['\xb0', ' degrees '], ['\u{20ac}', ' euros '], ['\xa3', ' pounds '], ['\xa5', ' yen '],
  ['\xa9', ' copyright '], ['\u{2122}', ' trademark '], ['\xa7', ' section '],
];
const ROMAN = new Map([
  ['i', 1], ['ii', 2], ['iii', 3], ['iv', 4], ['v', 5], ['vi', 6], ['vii', 7],
  ['viii', 8], ['ix', 9], ['x', 10], ['xi', 11], ['xii', 12],
]);
const ROMAN_CTX = ['chapter', 'section', 'part', 'volume', 'book', 'act', 'phase',
  'appendix', 'world war', 'type', 'class', 'figure', 'table', 'step', 'stage'];

// ------------------------------------------------------------------ Python `re` pieces

// Python `\w` on str: Unicode letters and numbers plus the underscore.
const W_SET = r`\p{L}\p{N}_`;
const W = `[${W_SET}]`;
// "The character before is a `\w`" and "... is not one, or there is none". The lookbehind
// steps back over one character with `.` and then tests it forwards. The plain form
// `(?<=[\p{L}\p{N}_])` is wrong in JavaScriptCore (Safari), which does not match `\p{..}`
// backwards over a character outside the BMP. (`.` skips line breaks, which are not `\w`.)
const AFTER_W = `(?<=(?=${W}).)`;
const NOT_AFTER_W = `(?<!(?=${W}).)`;
// Python `\b`: between a `\w` and a non-`\w` character, or the start or end of the text.
const B = `(?:${AFTER_W}(?!${W})|${NOT_AFTER_W}(?=${W}))`;
// Python `\d` on str: every Unicode decimal digit.
const D = r`\p{Nd}`;
// Python `\s` on str (the body of a character class).
const S_SET = r`\t\n\v\f\r\x1c-\x1f \x85\xa0\u{1680}\u{2000}-\u{200a}\u{2028}\u{2029}\u{202f}\u{205f}\u{3000}`;
const S = `[${S_SET}]`;
const NOT_S = `[^${S_SET}]`;

// Python `re.IGNORECASE` for a plain ASCII word, as explicit classes. Besides the two
// cases of a letter, Python matches "i" with U+0130 and U+0131, "s" with U+017F and "k"
// with U+212A.
const CI_EXTRA = { i: r`\u{130}\u{131}`, s: r`\u{17f}`, k: r`\u{212a}` };
function ci(word) {
  let out = '';
  for (const ch of word) {
    const lower = ch.toLowerCase();
    const upper = ch.toUpperCase();
    out += lower === upper ? ch : `[${lower}${upper}${CI_EXTRA[lower] || ''}]`;
  }
  return out;
}

const g = (source) => new RegExp(source, 'gu');

// a number with optional thousands separators and an optional fraction: \d[\d,]*(?:\.\d+)?
const NUM = r`${D}[${D},]*(?:\.${D}+)?`;

const RE_ISO_DATE = g(r`${B}(${D}{4})-(${D}{1,2})-(${D}{1,2})${B}`);
const RE_SLASH_DATE = g(r`${B}(${D}{1,2})/(${D}{1,2})/(${D}{2,4})${B}`);
const RE_MONTH_DATE = g(r`${B}(${MONTHS.map(ci).join('|')})${S}+(${D}{1,2}),?${S}+(${D}{4})${B}`);
const RE_TIME = g(r`${B}(${D}{1,2}):(${D}{2})(?:${S}*([aApP]\.?[mM]\.?))?`);
// (?![a-z]) under re.IGNORECASE also refuses U+0130, U+0131, U+017F and U+212A
const RE_BARE_HOUR = g(r`${B}(${D}{1,2})${S}*([aApP])\.?[mM]\.?(?![a-zA-Z\u{130}\u{131}\u{17f}\u{212a}])`);
const RE_PHONE = g(r`${B}(?:\+?1[\-.${S_SET}]?)?(?:\(${D}{3}\)|${D}{3})[\-.${S_SET}]${D}{3}[\-.${S_SET}]?${D}{0,4}${B}`);
const RE_MONEY = g(r`\$${S}?(${NUM})(?:${S}?([KkMmBbTt])${B})?`);
const RE_VERSION = g(r`${B}(${D}+)\.(${D}+)\.(${D}+)${B}`);
const RE_FRACTION = g(r`${B}(${D}{1,3})/(${D}{1,3})${B}`);
const RE_MAGNITUDE = g(r`${B}(${NUM})${S}*([KMBT])${B}`);
// longest unit first, as sorted(UNITS, key=len, reverse=True) (a stable sort in both)
const UNIT_NAMES = [...UNITS.keys()].sort((a, b) => b.length - a.length);
const RE_UNIT = g(r`${B}(${NUM})${S}?(${UNIT_NAMES.map(ci).join('|')})${B}`);
// U+2212 is the minus sign, U+00B0 the degree sign
const RE_DEGREE = g(r`([\-\u{2212}]?[${D}.]+)${S}?\xb0${S}?([CF])${B}`);

const RE_ST_SAINT = g(r`${B}St\.${S}+(?=[A-Z])`);
// Python's `$` also matches before a final newline; `\s*` in front of it already
// swallows that newline, so the plain end of text is the same thing here.
const RE_ST_END = g(r`${B}St\.(?=${S}*$)`);
const RE_ST_QUOTE = g(r`${B}St\.(?=${S}*["'\)])`);
const RE_ST_STREET = g(r`${B}St\.(?!${S}+[A-Z])`);
const RE_AVE = g(r`${B}Ave\.`);
const RE_RD = g(r`${B}Rd\.`);
const RE_BLVD = g(r`${B}Blvd\.`);
const RE_NO = g(r`${B}No\.${S}*(?=${D})`);
const RE_NOS = g(r`${B}Nos\.${S}*(?=${D})`);
// days and months are case-sensitive, the general abbreviations are not
const CASED_ABBREV = [...DAYS, ...MONTHS_ABBR].map(([k, v]) => [g(r`${B}${k}\.`), v]);
const UNCASED_ABBREV = ABBREV.map(([k, v]) => [g(r`${B}${ci(k)}\.`), v]);

const RE_ROMAN = g(r`${B}(${ROMAN_CTX.map(ci).join('|')})${S}+([IVXivx\u{130}\u{131}]{1,4})${B}`);
const RE_ORDINAL = g(r`${B}(${D}+)(?:${ci('st')}|${ci('nd')}|${ci('rd')}|${ci('th')})${B}`);
// U+2013 is the en dash, U+2014 the em dash
const RE_RANGE = g(r`${B}(${D}+)${S}?[\-\u{2013}\u{2014}]${S}?(${D}+)${B}`);
// Python: (?<![\w.]) then a hyphen or U+2212, then (\d). Lookbehind as for AFTER_W above.
const RE_NEGATIVE = g(r`(?<!(?=[${W_SET}.]).)[\-\u{2212}](${D})`);
const RE_NUMBER = g(r`${B}${NUM}${B}`);

const RE_URL = g(r`https?://${NOT_S}+|www\.${NOT_S}+`);
const RE_EMAIL = g(r`${B}[${W_SET}.+\-]+@[${W_SET}\-]+\.[${W_SET}.]+${B}`);
const RE_EG = g(r`${B}${ci('e')}\.${S}?${ci('g')}\.`);
const RE_IE = g(r`${B}${ci('i')}\.${S}?${ci('e')}\.`);
const RE_ETC = g(r`${B}${ci('etc')}\.`);
const RE_VS = g(r`${B}${ci('vs')}\.?${B}`);
// [_*`^|\\/\[\]{}<>]  (\x60 is the backtick)
const RE_JUNK = g(r`[_*\x60\^|\\/\[\]\{\}<>]`);
const RE_SPACE_BEFORE_MARK = g(r`${S}+([.,!?;])`);
const RE_NO_SPACE_AFTER_MARK = g(r`([.,!?;])(?=[^${S_SET}"',.!?;])`);
const RE_SPACES = g(r`${S}{2,}`);

const RE_ASCII_DIGITS = /^[0-9]+$/;
const RE_DECIMAL_DIGIT = /^\p{Nd}$/u;
const RE_ANY_DIGIT = /\p{Nd}/u;
const RE_NON_DIGITS = /\P{Nd}/gu;
const RE_FOUR_DIGITS = /^\p{Nd}{4}$/u;
const RE_UPPERCASE = /^\p{Uppercase}$/u;

// ------------------------------------------------------------------ Python built-ins

// Thrown where the Python reference would raise. Caught by `safe`.
const PY_RAISE = new Error('the Python reference raises on this input');

// Wraps a replace callback. The reference catches errors in `_card` and `_year` only;
// elsewhere a malformed input makes Python raise and the whole call fails. Known cases:
//   - an integer written with more than 4300 digits (Python's int() limit);
//   - "<number>th" (st, nd, rd) with a number of 10^306 or more;
//   - "$<number>M" (K, B, T) with a number too large for a float;
//   - a degrees number with another dot after its first one, as in "1.2." or "1..5"
//     right before the degree sign and C or F;
//   - a unit spelled with U+0130 or U+0131 for its "i" ("5 min" with a dotless i), or
//     with U+017F for its "s" when the rule is called on text that is not NFKC.
// This port must not throw, so the match is left as it was.
const safe = (fn) => (...args) => {
  try {
    return fn(...args);
  } catch {
    return args[0];
  }
};

// str.isspace() for one UTF-16 code unit (every Python white space character is in the BMP)
function isPySpace(code) {
  return (code >= 9 && code <= 13) || (code >= 28 && code <= 32) || code === 0x85
    || code === 0xa0 || code === 0x1680 || (code >= 0x2000 && code <= 0x200a)
    || code === 0x2028 || code === 0x2029 || code === 0x202f || code === 0x205f
    || code === 0x3000;
}

// str.strip()
function pyStrip(s) {
  let start = 0;
  let end = s.length;
  while (start < end && isPySpace(s.charCodeAt(start))) start++;
  while (end > start && isPySpace(s.charCodeAt(end - 1))) end--;
  return s.slice(start, end);
}

// int() of one character. Unicode keeps each set of decimal digits in one run of ten,
// zero first, so the value is the distance from the start of the run, modulo ten.
const digitValues = new Map();
function digitValue(ch) {
  const cp = ch.codePointAt(0);
  if (cp >= 48 && cp <= 57 && ch.length === 1) return cp - 48;
  if (!RE_DECIMAL_DIGIT.test(ch)) throw PY_RAISE;
  let value = digitValues.get(cp);
  if (value === undefined) {
    let start = cp;
    while (start > 0 && RE_DECIMAL_DIGIT.test(String.fromCodePoint(start - 1))) start--;
    value = (cp - start) % 10;
    digitValues.set(cp, value);
  }
  return value;
}

// Rewrites every decimal digit as an ASCII digit and keeps other characters.
function asciiDigits(s) {
  if (RE_ASCII_DIGITS.test(s)) return s;
  let out = '';
  for (const ch of s) out += RE_DECIMAL_DIGIT.test(ch) ? digitValue(ch) : ch;
  return out;
}

// int(s) for a string of decimal digits, as a BigInt. Python refuses more than 4300 digits.
function pyInt(s) {
  const ascii = asciiDigits(s);
  if (!RE_ASCII_DIGITS.test(ascii) || ascii.length > 4300) throw PY_RAISE;
  return BigInt(ascii);
}

// int(s) where the pattern allows a few digits only, as a Number.
function smallInt(s) {
  const ascii = asciiDigits(s);
  if (!RE_ASCII_DIGITS.test(ascii) || ascii.length > 15) throw PY_RAISE;
  return Number(ascii);
}

// _card(): the cardinal in words, or the plain digits when num2words cannot name it.
function card(n) {
  try {
    return cardinal(n);
  } catch {
    return String(n);
  }
}

// _year()
function spokenYear(y) {
  if (y >= 1100 && y <= 2099) {
    try {
      return yearWords(y);
    } catch {
      // fall through, as the reference does
    }
  }
  return card(y);
}

// _keep_final_dot(): the am/pm group ends in an optional "." and swallows a
// sentence-final period. Put it back when the match really did end the sentence:
// nothing but white space follows, or white space and then an uppercase letter.
function keepFinalDot(match, offset, whole, out) {
  if (!match.endsWith('.')) return out;
  const restStart = offset + match.length;
  let i = restStart;
  while (i < whole.length && isPySpace(whole.charCodeAt(i))) i++;
  if (i === whole.length) return `${out}.`;
  if (i > restStart && RE_UPPERCASE.test(String.fromCodePoint(whole.codePointAt(i)))) {
    return `${out}.`;
  }
  return out;
}

// _decimal(), throwing where Python raises.
function decimalOrRaise(tok) {
  tok = tok.replaceAll(',', '');
  if (!RE_ANY_DIGIT.test(tok)) return tok; // backstop: never raise out of the text front end
  const dot = tok.indexOf('.');
  if (dot !== -1) {
    const a = tok.slice(0, dot);
    const b = tok.slice(dot + 1);
    const whole = card(a ? pyInt(a) : 0n);
    return `${whole} point ${Array.from(b, (d) => card(digitValue(d))).join(' ')}`;
  }
  return card(pyInt(tok));
}

// ------------------------------------------------------------------ the rules

/** `_decimal`: "1,234.50" to "one thousand, two hundred and thirty-four point five zero". */
export function decimal(tok) {
  try {
    return decimalOrRaise(tok);
  } catch {
    return tok;
  }
}

/** `_dates`: 2026-10-13, 10/13/2026 and "October 13, 2026". */
export function dates(s) {
  s = s.replace(RE_ISO_DATE, safe((m, g1, g2, g3) => {
    const y = smallInt(g1);
    const mo = smallInt(g2);
    const d = smallInt(g3);
    if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return m;
    return `${MONTHS[mo - 1]} ${ordinal(d)}, ${spokenYear(y)}`;
  }));
  s = s.replace(RE_SLASH_DATE, safe((m, g1, g2, g3) => {
    const a = smallInt(g1);
    const b = smallInt(g2);
    let y = smallInt(g3);
    if (!(a >= 1 && a <= 12 && b >= 1 && b <= 31)) return m;
    if (y < 100) y += y < 50 ? 2000 : 1900;
    return `${MONTHS[a - 1]} ${ordinal(b)}, ${spokenYear(y)}`;
  }));
  // bare 4-digit year after a month name
  s = s.replace(RE_MONTH_DATE, safe((m, g1, g2, g3) => (
    `${g1} ${ordinal(smallInt(g2))}, ${spokenYear(smallInt(g3))}`
  )));
  return s;
}

/** `_times`: 3:45pm, 07:05, 14:30. */
export function times(s) {
  return s.replace(RE_TIME, safe((m, g1, g2, g3, offset, whole) => {
    let h = smallInt(g1);
    const mi = smallInt(g2);
    const ampm = (g3 || '').toLowerCase();
    if (h > 23 || mi > 59) return m;
    let suffix = '';
    if (ampm) {
      suffix = ampm.startsWith('a') ? ' AM' : ' PM';
    } else if (h === 0) {
      h = 12;
      suffix = ' AM';
    }
    let spoken;
    if (mi === 0) {
      spoken = !suffix ? `${card(h)} o'clock` : `${card(h <= 12 ? h : h - 12)}`;
    } else if (mi < 10) {
      spoken = `${card(h <= 12 || !suffix ? h : h - 12)} oh ${card(mi)}`;
    } else {
      spoken = `${card(h <= 12 || !suffix ? h : h - 12)} ${card(mi)}`;
    }
    return keepFinalDot(m, offset, whole, spoken + suffix);
  }));
}

/** `_bare_hour`: 9am, 9 PM, 11a.m. */
export function bareHour(s) {
  return s.replace(RE_BARE_HOUR, safe((m, g1, g2, offset, whole) => {
    const h = smallInt(g1);
    if (!(h >= 1 && h <= 12)) return m;
    const half = g2.toLowerCase().startsWith('a') ? 'AM' : 'PM';
    return keepFinalDot(m, offset, whole, `${card(h)} ${half}`);
  }));
}

/** `_phones`: 555-867-5309 read digit by digit, in groups. */
export function phones(s) {
  return s.replace(RE_PHONE, safe((m) => {
    const digits = Array.from(m.replace(RE_NON_DIGITS, ''));
    const count = digits.length;
    if (!(count >= 7 && count <= 11)) return m;
    const groups = [];
    let i = 0;
    if (count === 11 && digits[0] === '1') {
      groups.push('one');
      i = 1;
    }
    for (const [a, b] of [[i, i + 3], [i + 3, i + 6], [i + 6, count]]) {
      if (a < count) groups.push(digits.slice(a, b).map((c) => card(digitValue(c))).join(' '));
    }
    return groups.filter((group) => group).join(', ');
  }));
}

/** `_money`: $5.99, $1,250, $24.5B. */
export function money(s) {
  return s.replace(RE_MONEY, safe((m, g1, g2) => {
    const amt = g1.replaceAll(',', '');
    const suf = (g2 || '').toLowerCase();
    const dot = amt.indexOf('.');
    if (suf) {
      let whole;
      if (dot !== -1) {
        // float(amt), then int(): doubles on both sides, so the same rounding
        const num = Number(asciiDigits(amt));
        if (!Number.isFinite(num)) throw PY_RAISE; // int(inf)
        const truncated = BigInt(Math.trunc(num));
        if (Number.isInteger(num)) {
          whole = card(truncated);
        } else {
          const fraction = Array.from(amt.slice(dot + 1), (d) => card(digitValue(d))).join(' ');
          whole = `${card(truncated)} point ${fraction}`;
        }
      } else {
        const num = pyInt(amt);
        if (!Number.isFinite(Number(num))) throw PY_RAISE; // float(num) overflows
        whole = card(num);
      }
      return `${whole} ${MAG.get(suf)} dollars`;
    }
    if (dot !== -1) {
      const d = pyInt(amt.slice(0, dot));
      const c = smallInt(Array.from(`${amt.slice(dot + 1)}00`).slice(0, 2).join(''));
      const dollars = `${card(d)} dollar${d === 1n ? '' : 's'}`;
      if (c) return `${dollars} and ${card(c)} cent${c === 1 ? '' : 's'}`;
      return dollars;
    }
    const n = pyInt(amt);
    return `${card(n)} dollar${n === 1n ? '' : 's'}`;
  }));
}

/** `_versions`: 2.0.1 to "two point zero point one". */
export function versions(s) {
  return s.replace(RE_VERSION, safe((m, g1, g2, g3) => (
    [g1, g2, g3].map((part) => card(pyInt(part))).join(' point ')
  )));
}

/** `_fractions`: 3/4 to "three quarters", 5/8 to "five eighths". */
export function fractions(s) {
  return s.replace(RE_FRACTION, safe((m, g1, g2) => {
    const a = smallInt(g1);
    const b = smallInt(g2);
    const known = FRACTIONS.get(`${a}/${b}`);
    if (known !== undefined) return known;
    if (b === 0) return m;
    return `${card(a)} ${ordinal(b)}${a !== 1 ? 's' : ''}`;
  }));
}

/** `_magnitudes`: 8.4M to "eight point four million" (capital K, M, B, T only). */
export function magnitudes(s) {
  return s.replace(RE_MAGNITUDE, safe((m, g1, g2) => (
    `${decimalOrRaise(g1)} ${MAG.get(g2.toLowerCase())}`
  )));
}

/** `_units`: 5km, 250 ml, and degrees Celsius or Fahrenheit. */
export function units(s) {
  s = s.replace(RE_UNIT, safe((m, n, g2) => {
    const val = decimalOrRaise(n);
    let word = UNITS.get(g2.toLowerCase());
    if (word === undefined) throw PY_RAISE; // KeyError in Python
    const bare = n.replaceAll(',', '');
    if (bare === '1' || bare === '1.0') {
      // word.rstrip("s"): every trailing "s" goes, so "inches" becomes "inche"
      word = word.endsWith('s') ? word.replace(/s+$/, '') : word;
    }
    return `${val} ${word}`;
  }));
  s = s.replace(RE_DEGREE, safe((m, raw, g2) => {
    const neg = raw[0] === '-' || raw[0] === '\u{2212}';
    const val = decimalOrRaise(neg ? raw.slice(1) : raw);
    const scale = g2.toUpperCase() === 'C' ? 'Celsius' : 'Fahrenheit';
    return `${neg ? 'minus ' : ''}${val} degrees ${scale}`;
  }));
  return s;
}

/** `_abbrev`: St., Ave., No., day and month names, titles and the rest. */
export function abbrev(s) {
  // St. is ambiguous: "St. Paul" is Saint, "Paul St." is Street
  s = s.replace(RE_ST_SAINT, 'Saint ');
  // keep the terminator when "St." ends the sentence, else it swallows the full stop
  s = s.replace(RE_ST_END, 'Street.');
  s = s.replace(RE_ST_QUOTE, 'Street.');
  s = s.replace(RE_ST_STREET, 'Street');
  s = s.replace(RE_AVE, 'Avenue');
  s = s.replace(RE_RD, 'Road');
  s = s.replace(RE_BLVD, 'Boulevard');
  s = s.replace(RE_NO, 'number ');
  s = s.replace(RE_NOS, 'numbers ');
  for (const [re, word] of CASED_ABBREV) s = s.replace(re, word);
  for (const [re, word] of UNCASED_ABBREV) s = s.replace(re, word);
  return s;
}

/** `_romans`: "Chapter IV" to "Chapter four", after a context word only. */
export function romans(s) {
  return s.replace(RE_ROMAN, safe((m, ctx, numeral) => {
    const value = ROMAN.get(numeral.toLowerCase());
    return value !== undefined ? `${ctx} ${card(value)}` : m;
  }));
}

/** `_ordinals`: 3rd to "third". */
export function ordinals(s) {
  return s.replace(RE_ORDINAL, safe((m, g1) => ordinal(pyInt(g1))));
}

/** `_ranges`: 10-15 to "ten to fifteen". */
export function ranges(s) {
  return s.replace(RE_RANGE, safe((m, g1, g2) => `${card(pyInt(g1))} to ${card(pyInt(g2))}`));
}

/** `_numbers`: what is left: negative signs, years and plain numbers. */
export function numbers(s) {
  s = s.replace(RE_NEGATIVE, 'minus $1');
  return s.replace(RE_NUMBER, safe((tok) => {
    // a 4-digit integer is usually a year in prose -- but ONLY if written bare.
    // "1,234" has thousands separators and is a cardinal, not a year.
    if (!tok.includes(',') && RE_FOUR_DIGITS.test(tok)) {
      const value = smallInt(tok);
      if (value >= 1100 && value <= 2099) return spokenYear(value);
    }
    return decimalOrRaise(tok);
  }));
}

/**
 * Expand `text` to spoken form. Keeps . , ! ? ; and dashes for prosody.
 * Port of `tts_norm.normalize`. Never throws.
 * @param {string} text
 * @returns {string}
 */
export function normalize(text) {
  let s = String(text).normalize('NFKC');
  s = s.replaceAll('\u{2019}', "'").replaceAll('\u{2018}', "'")
    .replaceAll('\u{201c}', '"').replaceAll('\u{201d}', '"')
    .replaceAll('\u{2014}', ' - ').replaceAll('\u{2013}', '-').replaceAll('\u{2026}', '...');
  s = s.replace(RE_URL, ' link ');
  s = s.replace(RE_EMAIL, ' email address ');
  s = s.replace(RE_EG, 'for example,');
  s = s.replace(RE_IE, 'that is,');
  s = s.replace(RE_ETC, 'etcetera');
  s = s.replace(RE_VS, 'versus');
  s = dates(s);
  s = times(s);
  s = bareHour(s);
  s = phones(s);
  s = money(s);
  s = versions(s);
  s = fractions(s);
  s = magnitudes(s);
  s = units(s);
  s = abbrev(s);
  s = romans(s);
  s = ordinals(s);
  s = ranges(s);
  for (const [symbol, words] of SYMBOLS) s = s.replaceAll(symbol, words);
  s = numbers(s);
  // any colon that survived the time rule becomes a comma: same pause, no stray token
  s = s.replaceAll(':', ',');
  s = s.replace(RE_JUNK, ' ');
  s = s.replace(RE_SPACE_BEFORE_MARK, '$1');
  // do not insert a space BEFORE another punctuation mark: "Mon.," would become "Mon. ,"
  s = s.replace(RE_NO_SPACE_AFTER_MARK, '$1 ');
  s = s.replace(RE_SPACES, ' ');
  return pyStrip(s);
}
