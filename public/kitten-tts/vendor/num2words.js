// English numbers to words: cardinals, ordinals, years and floats.
//
// Independent implementation. The Kitten TTS text front end calls the Python package
// `num2words` (English), so the speech models were trained on that package's wording.
// This file reproduces the wording. It was written against observed outputs only: the
// Python package (version 0.5.14) was run as a black box and its results compared with
// this code. No source code of that package was read or copied.
//
// Supported ranges (the same as the Python package, found by probing it):
//   cardinal(n)   -10^306 < n < 10^306
//   ordinal(n)    0 <= n < 10^306
//   year(n)       -10^306 < n < 10^306   (negative years are read as "... BC")
//   fromFloat(x)  finite x with |x| < 10^306; a non-integer x may need at most 308
//                 digits after the decimal point in its shortest decimal form
// Outside these ranges the functions throw a RangeError (Python raises there too).
// An argument that is not a number at all throws a TypeError.
//
// Integers may be given as a BigInt, as a string of ASCII digits with an optional
// leading "-", or as a JS number. A JS number with an integer value stands for that
// exact integer, so cardinal(1e23) words 99999999999999991611392, the exact value of
// that double. Use fromFloat() for what Python says when it is handed a float.

const ONES = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen',
  'seventeen', 'eighteen', 'nineteen',
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

// SCALES[i] names 10^(3i): thousand, million, ... up to centillion (10^303).
const SCALES = (() => {
  const firstNine = ['m', 'b', 'tr', 'quadr', 'quint', 'sext', 'sept', 'oct', 'non'];
  const unitPrefix = ['', 'un', 'duo', 'tre', 'quattuor', 'quin', 'sex', 'sept', 'octo', 'novem'];
  const tenStem = [
    'dec', 'vigint', 'trigint', 'quadragint', 'quinquagint', 'sexagint', 'septuagint',
    'octogint', 'nonagint',
  ];
  const names = ['', 'thousand'];
  for (let k = 1; k <= 100; k++) {
    let stem;
    if (k < 10) stem = firstNine[k - 1];
    else if (k === 100) stem = 'cent';
    else stem = unitPrefix[k % 10] + tenStem[Math.floor(k / 10) - 1];
    names.push(`${stem}illion`);
  }
  return names;
})();

// The largest number with a name is 10^306 - 1, which has 306 decimal digits.
const MAX_DIGITS = 306;

const IRREGULAR_ORDINALS = new Map([
  ['one', 'first'], ['two', 'second'], ['three', 'third'], ['five', 'fifth'],
  ['eight', 'eighth'], ['nine', 'ninth'], ['twelve', 'twelfth'],
]);

const INT_STRING = /^-?[0-9]+$/;
const FLOAT_STRING = /^[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/;
// Python's float() reads these too, and num2words then raises
const NON_FINITE_STRING = /^[+-]?(?:inf|infinity|nan)$/i;

function below100(n) {
  if (n < 20) return ONES[n];
  const unit = n % 10;
  const ten = TENS[(n - unit) / 10];
  return unit ? `${ten}-${ONES[unit]}` : ten;
}

function below1000(n) {
  const rest = n % 100;
  const hundreds = (n - rest) / 100;
  if (!hundreds) return below100(rest);
  return rest ? `${ONES[hundreds]} hundred and ${below100(rest)}` : `${ONES[hundreds]} hundred`;
}

// `digits`: ASCII decimal digits without a sign and without leading zeros (or "0").
function wordsFromDigits(digits) {
  if (digits.length <= 3) return below1000(Number(digits));
  const groups = [];
  const head = digits.length % 3 || 3;
  groups.push(Number(digits.slice(0, head)));
  for (let i = head; i < digits.length; i += 3) groups.push(Number(digits.slice(i, i + 3)));
  const last = groups.length - 1;
  const parts = [];
  for (let i = 0; i < last; i++) {
    if (groups[i]) parts.push(`${below1000(groups[i])} ${SCALES[last - i]}`);
  }
  let out = parts.join(', ');
  const low = groups[last];
  // the last group joins with "and" when it is below one hundred, else with a comma
  if (low) out += (low < 100 ? ' and ' : ', ') + below1000(low);
  return out;
}

// Returns { negative, digits } for an integer argument, or null for a finite number
// that is not an integer. Throws on anything else.
function parseInteger(n, name) {
  let text;
  if (typeof n === 'bigint') {
    text = n.toString();
  } else if (typeof n === 'number') {
    if (!Number.isFinite(n)) throw new RangeError(`${name}: cannot convert ${n} to words`);
    if (!Number.isInteger(n)) return null;
    text = BigInt(n).toString(); // exact value of the double, as Python's int(float)
  } else if (typeof n === 'string') {
    if (!INT_STRING.test(n)) {
      throw new TypeError(`${name}: expected ASCII digits with an optional leading "-"`);
    }
    text = n;
  } else {
    throw new TypeError(`${name}: expected a number, a BigInt or a string of digits`);
  }
  let negative = text.charCodeAt(0) === 45;
  let start = negative ? 1 : 0;
  while (start < text.length - 1 && text.charCodeAt(start) === 48) start++;
  const digits = text.slice(start);
  if (digits === '0') negative = false;
  if (digits.length > MAX_DIGITS) {
    throw new RangeError(`${name}: the absolute value must be less than 10^${MAX_DIGITS}`);
  }
  return { negative, digits };
}

/**
 * Cardinal number in words, as Python `num2words(n)` for an integer `n`:
 * 1234 is "one thousand, two hundred and thirty-four", -5 is "minus five".
 * A JS number with a fraction is read as a float, as Python does (see `fromFloat`).
 * @param {number|bigint|string} n integer; a string holds ASCII digits, optional leading "-"
 * @returns {string}
 */
export function cardinal(n) {
  const parsed = parseInteger(n, 'cardinal');
  if (parsed === null) return fromFloat(n);
  const words = wordsFromDigits(parsed.digits);
  return parsed.negative ? `minus ${words}` : words;
}

/**
 * Ordinal number in words, as Python `num2words(n, to='ordinal')`.
 * @param {number|bigint|string} n integer, zero or greater
 * @returns {string}
 */
export function ordinal(n) {
  const parsed = parseInteger(n, 'ordinal');
  if (parsed === null) throw new RangeError('ordinal: cannot treat a non-integer as ordinal');
  if (parsed.negative) throw new RangeError('ordinal: cannot treat a negative number as ordinal');
  const words = wordsFromDigits(parsed.digits);
  const cut = Math.max(words.lastIndexOf(' '), words.lastIndexOf('-')) + 1;
  const last = words.slice(cut);
  let ending = IRREGULAR_ORDINALS.get(last);
  if (ending === undefined) {
    ending = last.endsWith('y') ? `${last.slice(0, -1)}ieth` : `${last}th`;
  }
  return words.slice(0, cut) + ending;
}

/**
 * A year in words, as Python `num2words(n, to='year')`:
 * 1999 is "nineteen ninety-nine", 1905 "nineteen oh-five", 2005 "two thousand and five".
 * @param {number|bigint|string} n integer
 * @returns {string}
 */
export function year(n) {
  const parsed = parseInteger(n, 'year');
  if (parsed === null) throw new RangeError('year: expected an integer');
  const { digits } = parsed;
  let words;
  if (digits.length > 4) {
    words = wordsFromDigits(digits);
  } else {
    const value = Number(digits);
    const low = value % 100;
    const high = (value - low) / 100;
    if (high === 0) words = below100(low);
    else if (high % 10 === 0 && low < 10) words = wordsFromDigits(digits);
    else if (low === 0) words = `${below100(high)} hundred`;
    else if (low < 10) words = `${below100(high)} oh-${ONES[low]}`;
    else words = `${below100(high)} ${below100(low)}`;
  }
  return parsed.negative ? `${words} BC` : words;
}

// Digits after the decimal point in the shortest decimal form that round-trips,
// which is what Python's repr() of a float shows.
function fractionDigits(value) {
  const [mantissa, exponent] = value.toExponential().split('e');
  const significant = mantissa.replace(/[-.]/g, '').length;
  return Math.max(0, significant - 1 - Number(exponent));
}

// Words for a double that holds a non-negative integer, the way the Python package
// words a float: it divides the float itself, largest scale first, by each scale value
// converted to a double. Up to 10^24 every scale is an exact double and the result is the
// plain cardinal. Above that the scales are rounded, so the remainders drift: Python
// reads 1e100 as "ten duotrigintillion, four hundred and eighty-five sexvigintillion, ...".
function wordsFromFloatInteger(value) {
  if (value < 1000) return below1000(value);
  if (value < 1e24) return wordsFromDigits(BigInt(value).toString());
  // the largest scale that is not above the value, compared exactly
  const scale = Math.floor((BigInt(value).toString().length - 1) / 3);
  const divisor = Number(`1e${3 * scale}`);
  // Python's float divmod()
  const remainder = value % divisor;
  const ratio = (value - remainder) / divisor;
  let quotient = Math.floor(ratio);
  if (ratio - quotient > 0.5) quotient += 1;
  let out = `${wordsFromFloatInteger(quotient)} ${SCALES[scale]}`;
  if (remainder) out += (remainder < 100 ? ' and ' : ', ') + wordsFromFloatInteger(remainder);
  return out;
}

/**
 * A float in words, as Python `num2words(float)`: "three point one four".
 * A string argument is converted the way Python's `float("...")` converts it, so
 * `fromFloat("3.14")` equals `num2words(float("3.14"))`.
 *
 * Kept from the Python package, on purpose:
 *  - a float with an integer value is read as an integer (1.0 is "one"), but through
 *    double arithmetic: from 10^24 up the words drift away from the exact value of the
 *    double (see `wordsFromFloatInteger`). `cardinal(BigInt(x))` gives the exact words;
 *  - the fraction digits come from double arithmetic, so a few values differ from
 *    their decimal spelling (12345678912345.678 ends in "six seven seven");
 *  - the minus sign is lost when the integer part is zero (-0.5 is "zero point five").
 * @param {number|string|bigint} x
 * @returns {string}
 */
export function fromFloat(x) {
  let value;
  if (typeof x === 'number') {
    value = x;
  } else if (typeof x === 'string') {
    if (NON_FINITE_STRING.test(x)) throw new RangeError(`fromFloat: cannot convert ${x} to words`);
    if (!FLOAT_STRING.test(x)) throw new TypeError('fromFloat: expected a decimal number string');
    value = Number(x);
  } else if (typeof x === 'bigint') {
    value = Number(x);
  } else {
    throw new TypeError('fromFloat: expected a number or a decimal number string');
  }
  if (!Number.isFinite(value)) {
    throw new RangeError(`fromFloat: cannot convert ${value} to words`);
  }
  if (Number.isInteger(value)) {
    const size = Math.abs(value);
    if (size >= 1e24 && BigInt(size).toString().length > MAX_DIGITS) {
      throw new RangeError(`fromFloat: the absolute value must be less than 10^${MAX_DIGITS}`);
    }
    const words = wordsFromFloatInteger(size);
    return value < 0 ? `minus ${words}` : words;
  }

  const whole = Math.trunc(value);
  const places = fractionDigits(value);
  // Python scales by the integer 10**places converted to a float, which overflows here
  if (places > 308) throw new RangeError('fromFloat: the fraction is too small to convert');
  const scaled = Math.abs(value - whole) * Number(`1e${places}`);
  const nearest = Math.round(scaled);
  // within a hundredth of a whole number the value is rounded, otherwise cut off
  const kept = Math.abs(nearest - scaled) < 0.01 ? nearest : Math.floor(scaled);
  const fraction = BigInt(kept).toString().padStart(places, '0');
  let out = `${cardinal(BigInt(whole))} point`;
  for (let i = 0; i < fraction.length; i++) out += ` ${ONES[fraction.charCodeAt(i) - 48]}`;
  return out;
}
