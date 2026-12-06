/**
 * Pure base64 helpers shared by the AI audio paths (v1.30).
 *
 * Both directions are byte-level so they run in Vitest without `btoa`/`atob`
 * and never rely on spreading a large byte array into `String.fromCharCode`.
 */

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Encode bytes; an empty input encodes to an empty string. */
export function bytesToBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index] ?? 0;
    const second = bytes[index + 1];
    const third = bytes[index + 2];
    const chunk = (first << 16) | ((second ?? 0) << 8) | (third ?? 0);

    parts.push(
      BASE64_ALPHABET.charAt((chunk >> 18) & 63) +
        BASE64_ALPHABET.charAt((chunk >> 12) & 63) +
        (second === undefined
          ? '='
          : BASE64_ALPHABET.charAt((chunk >> 6) & 63)) +
        (third === undefined ? '=' : BASE64_ALPHABET.charAt(chunk & 63)),
    );
  }
  return parts.join('');
}

const BASE64_DECODE = (() => {
  const table = new Int16Array(128).fill(-1);
  for (let index = 0; index < BASE64_ALPHABET.length; index += 1) {
    table[BASE64_ALPHABET.charCodeAt(index)] = index;
  }
  return table;
})();

/**
 * Decode base64 to bytes. Whitespace, padding and unknown characters are
 * ignored; an input with no complete 2- or 3-byte group yields no bytes.
 */
export function base64ToBytes(value: string): Uint8Array {
  let input = '';
  for (const char of value) {
    if (char === '=') {
      break;
    }
    if (char.charCodeAt(0) < 128 && BASE64_DECODE[char.charCodeAt(0)]! >= 0) {
      input += char;
    }
  }

  const remainder = input.length % 4;
  if (remainder === 1) {
    input = input.slice(0, -1);
  }

  const output = new Uint8Array(Math.floor((input.length * 3) / 4));
  let outputIndex = 0;
  for (let index = 0; index < input.length; index += 4) {
    const first = BASE64_DECODE[input.charCodeAt(index)]!;
    const second =
      index + 1 < input.length ? BASE64_DECODE[input.charCodeAt(index + 1)]! : -1;
    const third =
      index + 2 < input.length ? BASE64_DECODE[input.charCodeAt(index + 2)]! : -1;
    const fourth =
      index + 3 < input.length ? BASE64_DECODE[input.charCodeAt(index + 3)]! : -1;

    if (second < 0) {
      break;
    }
    output[outputIndex++] = ((first << 2) | (second >> 4)) & 0xff;
    if (third < 0) {
      break;
    }
    output[outputIndex++] = ((second << 4) | (third >> 2)) & 0xff;
    if (fourth < 0) {
      break;
    }
    output[outputIndex++] = ((third << 6) | fourth) & 0xff;
  }
  return output.slice(0, outputIndex);
}
