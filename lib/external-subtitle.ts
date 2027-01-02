/**
 * External subtitles on any page with an HTML5 `<video>` (issue #281/#282).
 *
 * Pure, Chrome-free helpers: decoding (UTF-8/UTF-16 BOM, Windows-1258/1252
 * fallback), SRT/VTT parsing into timed cues that keep the original line
 * breaks, ZIP inspection with junk filtering and size limits, active-cue
 * selection and page keys. The content script and UI only wire these
 * functions to the page and the video clock.
 */

import { unzipSync } from 'fflate';

export const EXTERNAL_SUBTITLE_MAX_FILE_BYTES = 5 * 1024 * 1024;
export const EXTERNAL_SUBTITLE_MAX_ZIP_ENTRY_BYTES = 5 * 1024 * 1024;
export const EXTERNAL_SUBTITLE_MAX_ZIP_TOTAL_BYTES = 20 * 1024 * 1024;
export const EXTERNAL_SUBTITLE_MAX_ZIP_ENTRIES = 200;
export const EXTERNAL_SUBTITLE_MAX_CUES = 10_000;
export const EXTERNAL_SUBTITLE_OFFSET_MIN_SECONDS = -3600;
export const EXTERNAL_SUBTITLE_OFFSET_MAX_SECONDS = 3600;

export type ExternalSubtitleCue = {
  startMs: number;
  endMs: number;
  /** Cue text with original line breaks preserved; basic tags/entities removed. */
  text: string;
};

export type ExternalSubtitleTrack = {
  name: string;
  cues: ExternalSubtitleCue[];
};

/** The two song-sub slots: primary line on top, secondary line below. */
export type ExternalSubtitleSlot = 'primary' | 'secondary';

export type ExternalSubtitleZipEntry = {
  name: string;
  bytes: Uint8Array;
};

export type ExternalSubtitleFileResult =
  | { kind: 'track'; track: ExternalSubtitleTrack }
  | { kind: 'choose'; entries: ExternalSubtitleZipEntry[] };

export type ExternalSubtitleErrorCode =
  | 'empty-file'
  | 'invalid-format'
  | 'no-cues'
  | 'too-large'
  | 'invalid-zip'
  | 'zip-empty'
  | 'unsupported-type';

export const EXTERNAL_SUBTITLE_ERROR_MESSAGES: Record<
  ExternalSubtitleErrorCode,
  string
> = {
  'empty-file': 'File phụ đề rỗng.',
  'invalid-format':
    'File sai định dạng phụ đề. Hãy chọn file .srt hoặc .vtt.',
  'no-cues': 'File không có dòng phụ đề nào dùng được.',
  'too-large': 'File phụ đề quá lớn để nạp.',
  'invalid-zip':
    'File ZIP bị hỏng hoặc không đọc được. Hãy chọn file .srt hoặc .vtt.',
  'zip-empty': 'File ZIP không có phụ đề .srt hoặc .vtt.',
  'unsupported-type': 'Chỉ nạp được file .srt, .vtt hoặc .zip.',
};

export class ExternalSubtitleError extends Error {
  readonly code: ExternalSubtitleErrorCode;

  constructor(code: ExternalSubtitleErrorCode) {
    super(EXTERNAL_SUBTITLE_ERROR_MESSAGES[code]);
    this.name = 'ExternalSubtitleError';
    this.code = code;
  }
}

export function externalSubtitleErrorCopy(error: unknown): string {
  if (error instanceof ExternalSubtitleError) {
    return EXTERNAL_SUBTITLE_ERROR_MESSAGES[error.code];
  }
  return 'Không đọc được file phụ đề. Hãy thử file khác.';
}

// ---------------------------------------------------------------------------
// Decoding
// ---------------------------------------------------------------------------

function decodeBytes(
  label: string,
  bytes: Uint8Array,
  fatal: boolean,
): string {
  return new TextDecoder(label, { fatal }).decode(bytes);
}

/** Decode one encoding and compose the result to NFC on every success path. */
function decodeBytesNfc(
  label: string,
  bytes: Uint8Array,
  fatal: boolean,
): string {
  return decodeBytes(label, bytes, fatal).normalize('NFC');
}

/**
 * Decode subtitle bytes. UTF-8/UTF-16 BOMs are honoured first; otherwise
 * strict UTF-8 runs first, then Windows-1258 (Vietnamese) and Windows-1252.
 * Legacy Vietnamese bytes often carry combining marks, so every successful
 * path is composed to NFC for display and lookup.
 */
export function decodeExternalSubtitleBytes(bytes: Uint8Array): string {
  if (
    bytes.byteLength >= 3 &&
    bytes[0] === 0xef &&
    bytes[1] === 0xbb &&
    bytes[2] === 0xbf
  ) {
    return decodeBytesNfc('utf-8', bytes.subarray(3), false);
  }
  if (bytes.byteLength >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return decodeBytesNfc('utf-16le', bytes.subarray(2), false);
  }
  if (bytes.byteLength >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return decodeBytesNfc('utf-16be', bytes.subarray(2), false);
  }
  try {
    return decodeBytesNfc('utf-8', bytes, true);
  } catch {
    for (const encoding of ['windows-1258', 'windows-1252'] as const) {
      try {
        return decodeBytesNfc(encoding, bytes, false);
      } catch {
        // Fall through to the next legacy encoding.
      }
    }
    return decodeBytesNfc('utf-8', bytes, false);
  }
}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

function normalizeLineBreaks(text: string): string {
  return text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}

const TIMESTAMP_TOKEN =
  /^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/;

function parseTimestamp(raw: string): number | null {
  const match = TIMESTAMP_TOKEN.exec(raw.trim());
  if (match === null) {
    return null;
  }
  const hours = match[1] === undefined ? 0 : Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const fraction = match[4] === undefined ? 0 : Number(match[4].padEnd(3, '0'));
  if (
    !Number.isFinite(hours) ||
    minutes >= 60 ||
    seconds >= 60 ||
    !Number.isFinite(fraction)
  ) {
    return null;
  }
  return hours * 3_600_000 + minutes * 60_000 + seconds * 1_000 + fraction;
}

type Timing = { startMs: number; endMs: number };

function parseTimingLine(line: string): Timing | null {
  if (!line.includes('-->')) {
    return null;
  }
  const parts = line.split('-->');
  if (parts.length !== 2) {
    return null;
  }
  const startRaw = parts[0]!.trim();
  // VTT cue settings follow the end timestamp after whitespace.
  const endRaw = parts[1]!.trim().split(/\s+/)[0] ?? '';
  const startMs = parseTimestamp(startRaw);
  const endMs = parseTimestamp(endRaw);
  if (startMs === null || endMs === null || endMs <= startMs) {
    return null;
  }
  return { startMs, endMs };
}

function decodeEntities(text: string): string {
  return text.replace(
    /&(?:#x([0-9a-fA-F]+)|#(\d+)|([a-zA-Z]+));/g,
    (whole, hex: string | undefined, dec: string | undefined, named: string | undefined) => {
      if (hex !== undefined || dec !== undefined) {
        const code = Number.parseInt(hex ?? dec ?? '', hex !== undefined ? 16 : 10);
        if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
          try {
            return String.fromCodePoint(code);
          } catch {
            return whole;
          }
        }
        return whole;
      }
      switch ((named ?? '').toLowerCase()) {
        case 'amp':
          return '&';
        case 'lt':
          return '<';
        case 'gt':
          return '>';
        case 'quot':
          return '"';
        case 'apos':
          return "'";
        case 'nbsp':
          return '\u00a0';
        default:
          return whole;
      }
    },
  );
}

function cleanCueText(rawLines: readonly string[]): string {
  const joined = rawLines
    .join('\n')
    .replace(/<br\s*\/?>/gi, '\n')
    // ASS/SSA override blocks, then basic HTML/VTT formatting tags.
    .replace(/\{[^}\n]*\}/g, '')
    .replace(/<\/?[a-zA-Z][^>\n]*>/g, '');
  const decoded = decodeEntities(joined);
  const lines = decoded
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''));
  while (lines.length > 0 && lines[0]!.trim() === '') {
    lines.shift();
  }
  while (lines.length > 0 && lines[lines.length - 1]!.trim() === '') {
    lines.pop();
  }
  return lines.join('\n').trim();
}

function isVttHeader(line: string): boolean {
  const upper = line.trim().toUpperCase();
  return (
    upper === 'WEBVTT' ||
    upper.startsWith('WEBVTT ') ||
    upper.startsWith('WEBVTT\t')
  );
}

function isVttMetaBlock(line: string): boolean {
  const upper = line.trim().toUpperCase();
  return (
    upper === 'NOTE' ||
    upper.startsWith('NOTE ') ||
    upper.startsWith('NOTE\t') ||
    upper === 'STYLE' ||
    upper.startsWith('STYLE ') ||
    upper === 'REGION' ||
    upper.startsWith('REGION ')
  );
}

/**
 * Parse SRT or VTT text into cleaned cues with original line breaks. Cue IDs,
 * VTT NOTE/STYLE/REGION blocks and settings are ignored; malformed, backwards
 * or empty cues are skipped. Throws `empty-file`, `invalid-format`, `no-cues`
 * or `too-large`.
 */
export function parseExternalSubtitleText(text: string): ExternalSubtitleCue[] {
  const normalized = normalizeLineBreaks(text);
  if (normalized.trim().length === 0) {
    throw new ExternalSubtitleError('empty-file');
  }

  const lines = normalized.split('\n');
  const cues: ExternalSubtitleCue[] = [];
  let seenTimingSyntax = false;
  let index = 0;

  while (index < lines.length) {
    const rawLine = lines[index]!;
    const trimmed = rawLine.trim();
    if (trimmed === '') {
      index += 1;
      continue;
    }
    if (isVttHeader(trimmed)) {
      index += 1;
      while (
        index < lines.length &&
        lines[index]!.trim() !== '' &&
        !lines[index]!.includes('-->')
      ) {
        index += 1;
      }
      continue;
    }
    if (isVttMetaBlock(trimmed)) {
      index += 1;
      while (index < lines.length && lines[index]!.trim() !== '') {
        index += 1;
      }
      continue;
    }
    if (trimmed.includes('-->')) {
      seenTimingSyntax = true;
    }
    const timing = parseTimingLine(trimmed);
    if (timing === null) {
      index += 1;
      continue;
    }
    index += 1;
    const textLines: string[] = [];
    while (index < lines.length) {
      const candidate = lines[index]!;
      if (candidate.trim() === '') {
        break;
      }
      if (candidate.includes('-->')) {
        break;
      }
      textLines.push(candidate);
      index += 1;
    }
    const cueText = cleanCueText(textLines);
    if (cueText.length === 0) {
      continue;
    }
    if (cues.length >= EXTERNAL_SUBTITLE_MAX_CUES) {
      throw new ExternalSubtitleError('too-large');
    }
    cues.push({ startMs: timing.startMs, endMs: timing.endMs, text: cueText });
  }

  if (cues.length === 0) {
    throw new ExternalSubtitleError(
      seenTimingSyntax ? 'no-cues' : 'invalid-format',
    );
  }
  cues.sort(
    (left, right) =>
      left.startMs - right.startMs || left.endMs - right.endMs,
  );
  return cues;
}

function subtitleExtension(name: string): 'srt' | 'vtt' | null {
  const lower = name.toLowerCase();
  if (lower.endsWith('.srt')) {
    return 'srt';
  }
  if (lower.endsWith('.vtt')) {
    return 'vtt';
  }
  return null;
}

export function parseExternalSubtitle(
  name: string,
  bytes: Uint8Array,
): ExternalSubtitleTrack {
  if (bytes.byteLength > EXTERNAL_SUBTITLE_MAX_FILE_BYTES) {
    throw new ExternalSubtitleError('too-large');
  }
  if (subtitleExtension(name) === null) {
    throw new ExternalSubtitleError('unsupported-type');
  }
  if (bytes.byteLength === 0) {
    throw new ExternalSubtitleError('empty-file');
  }
  const text = decodeExternalSubtitleBytes(bytes);
  const cues = parseExternalSubtitleText(text);
  return { name, cues };
}

// ---------------------------------------------------------------------------
// ZIP archives
// ---------------------------------------------------------------------------

function isJunkZipName(name: string): boolean {
  const normalized = name.replace(/\\/g, '/');
  const base = normalized.split('/').pop() ?? '';
  return (
    normalized.startsWith('__MACOSX/') ||
    normalized.includes('/__MACOSX/') ||
    base.startsWith('._')
  );
}

/**
 * Extract only usable `.srt`/`.vtt` entries from a ZIP. Junk entries
 * (`__MACOSX/`, `._*`, other extensions) are skipped, and entry/total sizes,
 * entry count and the number of cues are capped before decompression can
 * blow up. Throws `invalid-zip`, `zip-empty` or `too-large`.
 */
export function unzipExternalSubtitleEntries(
  bytes: Uint8Array,
): ExternalSubtitleZipEntry[] {
  if (bytes.byteLength > EXTERNAL_SUBTITLE_MAX_FILE_BYTES) {
    throw new ExternalSubtitleError('too-large');
  }
  let oversized = false;
  let tooMany = false;
  let candidateCount = 0;
  let declaredTotal = 0;

  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(bytes, {
      filter: (file) => {
        if (file.name.endsWith('/') || file.name.endsWith('\\')) {
          return false;
        }
        if (isJunkZipName(file.name)) {
          return false;
        }
        if (subtitleExtension(file.name) === null) {
          return false;
        }
        candidateCount += 1;
        if (candidateCount > EXTERNAL_SUBTITLE_MAX_ZIP_ENTRIES) {
          tooMany = true;
          return false;
        }
        if (file.originalSize > EXTERNAL_SUBTITLE_MAX_ZIP_ENTRY_BYTES) {
          oversized = true;
          return false;
        }
        declaredTotal += file.originalSize;
        if (declaredTotal > EXTERNAL_SUBTITLE_MAX_ZIP_TOTAL_BYTES) {
          oversized = true;
          return false;
        }
        return true;
      },
    });
  } catch {
    throw new ExternalSubtitleError('invalid-zip');
  }

  if (tooMany || oversized) {
    throw new ExternalSubtitleError('too-large');
  }

  const entries: ExternalSubtitleZipEntry[] = [];
  let actualTotal = 0;
  for (const [name, data] of Object.entries(unzipped)) {
    if (data.byteLength > EXTERNAL_SUBTITLE_MAX_ZIP_ENTRY_BYTES) {
      throw new ExternalSubtitleError('too-large');
    }
    actualTotal += data.byteLength;
    if (actualTotal > EXTERNAL_SUBTITLE_MAX_ZIP_TOTAL_BYTES) {
      throw new ExternalSubtitleError('too-large');
    }
    entries.push({ name, bytes: data });
  }
  if (entries.length === 0) {
    throw new ExternalSubtitleError('zip-empty');
  }
  entries.sort((left, right) => left.name.localeCompare(right.name));
  return entries;
}

export function inspectExternalSubtitleFile(
  name: string,
  bytes: Uint8Array,
): ExternalSubtitleFileResult {
  if (name.toLowerCase().endsWith('.zip')) {
    const entries = unzipExternalSubtitleEntries(bytes);
    if (entries.length === 1) {
      return {
        kind: 'track',
        track: parseExternalSubtitle(entries[0]!.name, entries[0]!.bytes),
      };
    }
    return { kind: 'choose', entries };
  }
  return { kind: 'track', track: parseExternalSubtitle(name, bytes) };
}

// ---------------------------------------------------------------------------
// Timing
// ---------------------------------------------------------------------------

/**
 * The active cue at `timeMs`: the latest cue that started at or before the
 * time and has not ended yet. Falls back through older overlapping cues.
 */
export function selectExternalSubtitleCue(
  cues: readonly ExternalSubtitleCue[],
  timeMs: number,
): ExternalSubtitleCue | null {
  if (!Number.isFinite(timeMs) || cues.length === 0) {
    return null;
  }
  let low = 0;
  let high = cues.length - 1;
  let lastStarted = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (cues[mid]!.startMs <= timeMs) {
      lastStarted = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  for (let index = lastStarted; index >= 0; index -= 1) {
    const cue = cues[index]!;
    if (cue.endMs > timeMs) {
      return cue;
    }
  }
  return null;
}

/**
 * Clamp an offset to the allowed ±3600 s range and round it to the 0.1 s step.
 * A positive offset shows subtitles later; NaN/Infinity becomes 0.
 */
export function clampExternalSubtitleOffset(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const clamped = Math.min(
    EXTERNAL_SUBTITLE_OFFSET_MAX_SECONDS,
    Math.max(EXTERNAL_SUBTITLE_OFFSET_MIN_SECONDS, value),
  );
  return Math.round(clamped * 10) / 10;
}

/** Signed offset text with the second unit, e.g. `+1.2 s`, `-0.3 s`, `0.0 s`. */
export function formatExternalSubtitleOffset(offsetSeconds: number): string {
  const value = clampExternalSubtitleOffset(offsetSeconds);
  const magnitude = Math.abs(value).toFixed(1);
  if (value > 0) {
    return `+${magnitude} s`;
  }
  if (value < 0) {
    return `-${magnitude} s`;
  }
  return '0.0 s';
}

/** Positive = later (trễ hơn), negative = earlier (sớm hơn). */
export function externalSubtitleOffsetDirection(
  offsetSeconds: number,
): 'later' | 'earlier' | 'exact' {
  const value = clampExternalSubtitleOffset(offsetSeconds);
  if (value > 0) {
    return 'later';
  }
  if (value < 0) {
    return 'earlier';
  }
  return 'exact';
}

/**
 * Active cue at the video time with an offset applied. Positive offsets delay
 * subtitles, so the cue clock reads `timeMs - offsetSeconds * 1000`.
 */
export function selectExternalSubtitleCueAt(
  cues: readonly ExternalSubtitleCue[],
  timeMs: number,
  offsetSeconds: number,
): ExternalSubtitleCue | null {
  const offsetMs = Number.isFinite(offsetSeconds) ? offsetSeconds * 1000 : 0;
  return selectExternalSubtitleCue(cues, timeMs - offsetMs);
}

export type ExternalSubtitleCueLines = {
  primary: ExternalSubtitleCue | null;
  secondary: ExternalSubtitleCue | null;
};

/**
 * Active cue for both overlay lines at the video time: the primary track uses
 * the primary offset, the secondary track uses its own secondary offset.
 */
export function selectExternalSubtitleCuesAt(input: {
  primaryCues: readonly ExternalSubtitleCue[] | null;
  secondaryCues: readonly ExternalSubtitleCue[] | null;
  timeMs: number;
  primaryOffsetSeconds: number;
  secondaryOffsetSeconds: number;
}): ExternalSubtitleCueLines {
  return {
    primary:
      input.primaryCues === null
        ? null
        : selectExternalSubtitleCueAt(
            input.primaryCues,
            input.timeMs,
            input.primaryOffsetSeconds,
          ),
    secondary:
      input.secondaryCues === null
        ? null
        : selectExternalSubtitleCueAt(
            input.secondaryCues,
            input.timeMs,
            input.secondaryOffsetSeconds,
          ),
  };
}

/**
 * Which offset rows the popover shows. The primary row follows the primary
 * track; the secondary row exists only for a real secondary track, never while
 * Dịch AI replaces that line (AI always follows the primary cue/offset).
 */
export function externalSubtitleOffsetRowVisibility(input: {
  hasPrimaryTrack: boolean;
  hasSecondaryTrack: boolean;
  aiActive: boolean;
}): { primary: boolean; secondary: boolean } {
  return {
    primary: input.hasPrimaryTrack,
    secondary: input.hasSecondaryTrack && !input.aiActive,
  };
}

// ---------------------------------------------------------------------------
// Page key
// ---------------------------------------------------------------------------

/**
 * Query parameters that are tracking, volatile auth/session or expiry tokens
 * (never part of the page identity). Exact names are matched lowercase;
 * `utm_*` is matched by prefix.
 */
const VOLATILE_PAGE_QUERY_PARAMS = new Set([
  'fbclid',
  'gclid',
  'yclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'igshid',
  '_ga',
  '_gl',
  'ref',
  'ref_src',
  'token',
  'access_token',
  'auth_token',
  'id_token',
  'oauth_token',
  'expires',
  'expire',
  'expires_in',
  'expires_at',
  'sig',
  'signature',
  'auth',
  'authkey',
  'auth_key',
  'session',
  'sessionid',
  'session_id',
  'phpsessid',
  'nonce',
  'x-amz-algorithm',
  'x-amz-credential',
  'x-amz-expires',
  'x-amz-signature',
  'x-amz-security-token',
]);

function isVolatileExternalSubtitlePageParam(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.startsWith('utm_') || VOLATILE_PAGE_QUERY_PARAMS.has(lower);
}

/**
 * Stable local key for a page/frame: HTTP(S) URL without hash, with query
 * parameters sorted by name and tracking/auth/expiry params removed. Meaningful
 * id params (`v`, `id`, `ep`, `episode`, `p`, `watch`, `server`, …) stay, so
 * pages that share an origin+pathname but differ by a meaningful query id never
 * collide.
 */
export function externalSubtitlePageKey(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }
  parsed.hash = '';
  const entries: Array<[string, string]> = [];
  for (const [name, value] of parsed.searchParams.entries()) {
    if (!isVolatileExternalSubtitlePageParam(name)) {
      entries.push([name, value]);
    }
  }
  // Stable sort by name keeps duplicate keys in their original order.
  entries.sort((left, right) =>
    left[0] === right[0] ? 0 : left[0] < right[0] ? -1 : 1,
  );
  const params = new URLSearchParams();
  for (const [name, value] of entries) {
    params.append(name, value);
  }
  const query = params.toString();
  parsed.search = query.length > 0 ? `?${query}` : '';
  return parsed.href;
}
