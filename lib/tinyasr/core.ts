/**
 * TinyASR — optional on-device **Máy nghe** engine (2027-01-01).
 *
 * Pure contracts shared by the extension and the mobile app: pinned model
 * files, worker messages, the transcript event reducer and user-facing copy.
 * No DOM, Chrome, React or storage dependency; Vitest covers this without a
 * browser.
 *
 * Source: https://github.com/dkaraush/tinyasr (Apache-2.0, pinned commit) and
 * Silero VAD (MIT). The browser runtime is WebAssembly and never sends audio
 * or text anywhere; the two model files are downloaded once, only when the
 * learner asks to enable TinyASR, and cached locally.
 */

export const TINYASR_SOURCE_COMMIT =
  'c2e03f26442ab2e4b9e14c3919a85eede2f86d84';
export const TINYASR_MODEL_ID = 'en-ru-uk';
export const TINYASR_LANGUAGE = 'en';
export const TINYASR_SAMPLE_RATE = 16_000;
export const TINYASR_BEAM = 4;
export const TINYASR_DOWNLOAD_ORIGIN = 'https://raw.githubusercontent.com';
export const TINYASR_PERMISSION_ORIGIN = `${TINYASR_DOWNLOAD_ORIGIN}/*`;
export const TINYASR_MODEL_LABEL = 'TinyASR';
export const TINYASR_MODEL_SIZE_LABEL = '~35 MB';

export type TinyasrFileId = 'asr' | 'vad';

export type TinyasrFileSpec = {
  id: TinyasrFileId;
  /** File name inside the pinned TinyASR repository's `models/` folder. */
  name: string;
  url: string;
  /** Exact byte length of the gzip file; checked against Content-Length when present. */
  bytes: number;
  /** SHA-256 of the gzip file, lowercase hex. */
  sha256: string;
};

const rawModel = (name: string) =>
  `https://raw.githubusercontent.com/dkaraush/tinyasr/${TINYASR_SOURCE_COMMIT}/models/${name}`;

/**
 * English pack `en-ru-uk` (31.9 MiB) + Silero VAD. A new model or URL must
 * bump the pinned commit/hashes and the stored-model version in `model.ts`.
 */
export const TINYASR_FILES: readonly TinyasrFileSpec[] = [
  {
    id: 'asr',
    name: 'en-ru-uk.tzf.gz',
    url: rawModel('en-ru-uk.tzf.gz'),
    bytes: 33_400_935,
    sha256: '5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53',
  },
  {
    id: 'vad',
    name: 'silero_vad.onnx.gz',
    url: rawModel('silero_vad.onnx.gz'),
    bytes: 1_936_861,
    sha256: '4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13',
  },
] as const;

export const TINYASR_DOWNLOAD_BYTES = TINYASR_FILES.reduce(
  (sum, file) => sum + file.bytes,
  0,
);

export type TinyasrModelBuffers = {
  /** Gzip-compressed `en-ru-uk.tzf` (decompressed inside the worker). */
  asr: ArrayBuffer;
  /** Gzip-compressed `silero_vad.onnx`. */
  vad: ArrayBuffer;
};

export type TinyasrModelStatus =
  | 'checking'
  | 'missing'
  | 'downloading'
  | 'ready'
  | 'error';

export type TinyasrModelSnapshot = {
  status: TinyasrModelStatus;
  /** 0..1 while downloading (or 1 when ready); 0 otherwise. */
  progress: number;
  error: string | null;
};

export const INITIAL_TINYASR_MODEL_SNAPSHOT: TinyasrModelSnapshot = {
  status: 'checking',
  progress: 0,
  error: null,
};

export type TinyasrModelErrorKind =
  | 'permission'
  | 'network'
  | 'checksum'
  | 'storage'
  | 'unsupported'
  | 'cancelled';

export class TinyasrModelError extends Error {
  readonly kind: TinyasrModelErrorKind;

  constructor(kind: TinyasrModelErrorKind, message: string = kind) {
    super(message);
    this.name = 'TinyasrModelError';
    this.kind = kind;
  }
}

export function tinyasrModelErrorCopy(kind: TinyasrModelErrorKind): string {
  switch (kind) {
    case 'permission':
      return 'Cần quyền tải model TinyASR từ raw.githubusercontent.com.';
    case 'checksum':
      return 'Model TinyASR tải về không khớp kiểm tra — thử tải lại.';
    case 'storage':
      return 'Không lưu được model TinyASR trên thiết bị (có thể thiếu dung lượng).';
    case 'unsupported':
      return 'Thiết bị này chưa hỗ trợ lưu model TinyASR.';
    case 'cancelled':
      return 'Đã huỷ tải model TinyASR.';
    default:
      return 'Không tải được model TinyASR. Kiểm tra mạng rồi thử lại.';
  }
}

export const TINYASR_ERROR_MODEL_MISSING =
  'Máy nghe TinyASR chưa có model — mở Cài đặt → Luyện tập để tải.';
export const TINYASR_ERROR_FAILED =
  'Máy nghe TinyASR gặp lỗi — bản ghi vẫn nằm trên máy.';
export const TINYASR_ERROR_CAPTURE =
  'Máy nghe TinyASR chưa khởi động được trên thiết bị này; bản ghi vẫn nằm trên máy.';

/* -------------------------------------------------------------------------- */
/* Transcript events                                                          */
/* -------------------------------------------------------------------------- */

export type TinyasrWord = {
  text: string;
  start?: number;
  end?: number;
  /** True when this word attaches to the previous one without a space. */
  join?: boolean;
};

export type TinyasrEvent =
  | { type: 'commit'; words: TinyasrWord[] }
  | { type: 'replace'; words: TinyasrWord[] }
  | { type: 'partial'; open: TinyasrWord[]; tail: TinyasrWord[] }
  | { type: 'eou' };

export type TinyasrTranscriptState = {
  /** Final words committed for the current take (in order). */
  finals: TinyasrWord[];
  /** Open partial words from the latest `partial` event. */
  open: TinyasrWord[];
  /** Tail partial words from the latest `partial` event. */
  tail: TinyasrWord[];
};

export type TinyasrTranscriptParts = {
  /** Final text chunks, ready for `LiveTranscriptPanel`/`liveTranscriptText`. */
  finals: string[];
  /** In-flight partial text, or empty. */
  interim: string;
  /** Finals plus interim, single-spaced; what the take settled on. */
  text: string;
};

export function createTinyasrTranscriptState(): TinyasrTranscriptState {
  return { finals: [], open: [], tail: [] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parseWords(raw: unknown): TinyasrWord[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const words: TinyasrWord[] = [];
  for (const item of raw) {
    if (!isRecord(item) || typeof item.text !== 'string' || item.text === '') {
      continue;
    }
    const word: TinyasrWord = { text: item.text };
    if (typeof item.start === 'number' && Number.isFinite(item.start)) {
      word.start = item.start;
    }
    if (typeof item.end === 'number' && Number.isFinite(item.end)) {
      word.end = item.end;
    }
    if (item.join === true) {
      word.join = true;
    }
    words.push(word);
  }
  return words;
}

/** Validate the JSON array emitted by TinyASR; malformed pieces are dropped. */
export function parseTinyasrEvents(raw: unknown): TinyasrEvent[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const events: TinyasrEvent[] = [];
  for (const item of raw) {
    if (!isRecord(item) || typeof item.type !== 'string') {
      continue;
    }
    switch (item.type) {
      case 'commit':
        events.push({ type: 'commit', words: parseWords(item.words) });
        break;
      case 'replace':
        events.push({ type: 'replace', words: parseWords(item.words) });
        break;
      case 'partial':
        events.push({
          type: 'partial',
          open: parseWords(item.open),
          tail: parseWords(item.tail),
        });
        break;
      case 'eou':
        events.push({ type: 'eou' });
        break;
      default:
        break;
    }
  }
  return events;
}

/**
 * Fold one TinyASR event batch into the take transcript. `commit` appends
 * final words and clears the partial it supersedes; `replace` replaces all
 * final words; `partial` replaces the in-flight partial; `eou` is timing only.
 */
export function applyTinyasrEvents(
  state: TinyasrTranscriptState,
  events: readonly TinyasrEvent[],
): TinyasrTranscriptState {
  let next = state;
  for (const event of events) {
    switch (event.type) {
      case 'commit':
        if (event.words.length === 0) {
          next = { ...next, open: [], tail: [] };
        } else {
          next = {
            finals: [...next.finals, ...event.words],
            open: [],
            tail: [],
          };
        }
        break;
      case 'replace':
        next = { finals: event.words, open: [], tail: [] };
        break;
      case 'partial':
        next = { ...next, open: event.open, tail: event.tail };
        break;
      case 'eou':
        break;
    }
  }
  return next;
}

/** Render words with TinyASR's `join` spacing rule. */
export function tinyasrWordsText(words: readonly TinyasrWord[]): string {
  let out = '';
  for (const word of words) {
    if (word.text.length === 0) {
      continue;
    }
    if (out.length > 0 && word.join !== true) {
      out += ' ';
    }
    out += word.text;
  }
  return out;
}

export function tinyasrTranscriptParts(
  state: TinyasrTranscriptState,
): TinyasrTranscriptParts {
  const finalText = tinyasrWordsText(state.finals);
  const partialWords = [...state.open, ...state.tail];
  const partialText = tinyasrWordsText(partialWords);
  const joined =
    finalText.length > 0 &&
    partialWords.length > 0 &&
    partialWords[0]?.join === true
      ? `${finalText}${partialText}`
      : [finalText, partialText]
          .filter((part) => part.length > 0)
          .join(' ');
  return {
    finals: finalText.length > 0 ? [finalText] : [],
    interim: partialText,
    text: joined,
  };
}

export function tinyasrTranscriptText(
  state: TinyasrTranscriptState,
): string {
  return tinyasrTranscriptParts(state).text;
}

/* -------------------------------------------------------------------------- */
/* Worker protocol                                                            */
/* -------------------------------------------------------------------------- */

export type TinyasrWorkerRequest =
  | { type: 'init'; wasmUrl: string }
  | { type: 'load'; asr: ArrayBuffer; vad: ArrayBuffer }
  | { type: 'start'; lang: string; beam: number }
  /** Mono signed 16-bit little-endian PCM at 16 kHz. */
  | { type: 'audio'; pcm: ArrayBuffer }
  | { type: 'stop' }
  | { type: 'cancel' };

export type TinyasrWorkerResponse =
  | { type: 'ready' }
  | { type: 'loaded' }
  | { type: 'started' }
  | { type: 'events'; raw: unknown }
  | { type: 'stopped'; raw: unknown }
  | { type: 'cancelled' }
  | { type: 'error'; message: string };
