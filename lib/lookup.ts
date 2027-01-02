/**
 * External English word/phrase lookup (issue #28, revised by #93). Pure fetch +
 * parse so the side panel only renders results and Vitest can mock `fetch`
 * without Chrome.
 *
 * `dictionaryapi.dev` supplies English definitions and phonetics for a single
 * word. The Vietnamese gloss comes from the browser's on-device Translator, or
 * from the learner's explicit/preferred AI source; lookup has no second public
 * dictionary host.
 */

import type { TranslationSource } from './translation';

export const MAX_LOOKUP_LENGTH = 500;

const DICTIONARY_ENDPOINT = 'https://api.dictionaryapi.dev/api/v2/entries/en';
const REQUEST_TIMEOUT_MS = 8_000;
const CACHE_TTL_MS = 60 * 60 * 1000;

export type LookupDefinition = {
  partOfSpeech: string;
  definition: string;
  example: string | null;
};

export type LookupGlossSource = 'ai' | 'on-device' | 'none';

export type LookupGlossHint =
  | 'ai-missing-key'
  | 'ai-failed'
  | 'on-device-unavailable'
  | 'on-device-failed';

/** Viewport rect of the selection, in page coordinates. */
export type LookupAnchor = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  /**
   * Optional live viewport-rect resolver (UI layer only, never persisted):
   * cards re-read it on scroll/resize so the popup follows the text/element
   * it was opened from.
   */
  getRect?: () => LookupAnchor | null;
  /**
   * Transcript row (`[data-segment-id]`) the selection started in, when it
   * did. Long transcript lists keep that row mounted while a card is open so
   * its live Range stays attached to live text (Hard rule 13).
   */
  rowId?: string;
};

/** UI state shared by the panel hook and the lookup card. */
export type LookupState =
  | { status: 'idle' }
  | { status: 'preview'; text: string; anchor: LookupAnchor }
  | { status: 'loading'; text: string; anchor: LookupAnchor }
  | {
      status: 'ready';
      text: string;
      anchor: LookupAnchor;
      result: LookupResult;
    }
  | {
      status: 'error';
      text: string;
      anchor: LookupAnchor;
      error: LookupErrorCode;
    };

/** Persisted lookup controls, in the shape the settings dialog consumes. */
export type LookupPreference = {
  enabled: boolean;
  selection: boolean;
  doubleClick: boolean;
  autoOpen: boolean;
  page: boolean;
  /** #210: pause the video while a lookup result is open (panel/mobile). */
  pauseVideoOnLookup: boolean;
  setEnabled: (enabled: boolean) => void;
  setSelection: (enabled: boolean) => void;
  setDoubleClick: (enabled: boolean) => void;
  setAutoOpen: (enabled: boolean) => void;
  setPage: (enabled: boolean) => void;
  setPauseVideoOnLookup: (enabled: boolean) => void;
};

export type LookupResult = {
  /** Normalised text that was looked up. */
  text: string;
  translation: string | null;
  phonetic: string | null;
  definitions: LookupDefinition[];
  glossSource: LookupGlossSource;
  /** Actionable reason when the preferred gloss source was skipped/failed. */
  glossHint: LookupGlossHint | null;
  /** `auto` + Ưu tiên AI attempted AI before landing on on-device. */
  aiFallback: boolean;
};

export type LookupDictionary = {
  text: string;
  phonetic: string | null;
  definitions: LookupDefinition[];
};

export type LookupErrorCode =
  | 'empty'
  | 'too-long'
  | 'not-found'
  | 'network'
  | 'rate-limit'
  | 'failed';

export type LookupGlossFailure = 'not-configured' | 'failed';

/**
 * The lookup orchestrator owns ordering and result shape; the host adapter
 * throws this when the AI/on-device port could not translate. `not-configured`
 * is reserved for a missing AI key so the card can point at Settings.
 */
export class LookupGlossError extends Error {
  readonly kind: LookupGlossFailure;

  constructor(kind: LookupGlossFailure = 'failed', message: string = kind) {
    super(message);
    this.name = 'LookupGlossError';
    this.kind = kind;
  }
}

/**
 * Which gloss source may run. AI is only ever chosen by an explicit AI source
 * or by `auto` + Ưu tiên AI; every other case uses on-device and never starts
 * a model download. The caller checks `Translator.availability()` first and
 * passes only an exact `available` as true.
 */
export type LookupGlossPlan = {
  primary: LookupGlossSource;
  /** Only `auto` + Ưu tiên AI falls back after an AI failure. */
  fallback: 'on-device' | null;
  hint: LookupGlossHint | null;
};

export function resolveLookupGlossPlan(input: {
  translationEnabled: boolean;
  source: TranslationSource;
  preferAiOverOnDevice: boolean;
  onDeviceAvailable: boolean;
}): LookupGlossPlan {
  // Lookup defaults to the local translator even when transcript translation
  // is off: it never leaves the device. AI still requires the Dịch toggle so
  // turning translation off can never trigger a silent outbound request.
  if (input.translationEnabled && input.source === 'ai') {
    return { primary: 'ai', fallback: null, hint: null };
  }

  if (
    input.translationEnabled &&
    input.source === 'auto' &&
    input.preferAiOverOnDevice
  ) {
    return {
      primary: 'ai',
      fallback: input.onDeviceAvailable ? 'on-device' : null,
      hint: null,
    };
  }

  if (input.onDeviceAvailable) {
    return { primary: 'on-device', fallback: null, hint: null };
  }

  return {
    primary: 'none',
    fallback: null,
    hint: 'on-device-unavailable',
  };
}

/**
 * Page lookups are relayed through the background because a content script's
 * `fetch` inherits the host page's CSP (`connect-src`). Keeping the request
 * shape here lets both ends share one guard.
 */
export type LookupDictionaryRequest = { type: 'LOOKUP_DICTIONARY'; text: string };

export type LookupDictionaryResponse =
  | { ok: true; dictionary: LookupDictionary }
  | { ok: false; error: LookupErrorCode };

/** AI gloss for page/content-script lookups; the key stays in the background. */
export type LookupAiGlossRequest = { type: 'LOOKUP_AI_GLOSS'; text: string };

export type LookupAiGlossResponse =
  | { ok: true; translation: string }
  | { ok: false; error: LookupGlossFailure };

/**
 * Gemini TTS for the lookup speaker (v1.30, ticket #109). The card
 * sends only the looked-up text after the speaker is pressed; the background
 * owns the key and returns normalised audio or a fallback reason. The
 * engine is fixed Gemini, independent of the AI-tab provider (#232).
 */
export type LookupTtsFailureReason =
  | 'disabled'
  /** Toggle is on, but the Gemini key is not configured. */
  | 'not-configured'
  /** Missing audio, quota, network, decode or any provider failure. */
  | 'failed'
  /** The downloaded local Kitten voice was selected but could not speak. */
  | 'local-failed';

export type LookupTtsEngine = 'gemini' | 'kitten';

export type LookupTtsRequest = { type: 'LOOKUP_TTS'; text: string };

export type LookupTtsResponse =
  | {
      ok: true;
      audioBase64: string;
      mimeType: string;
      /** Omitted by older Gemini-only responses (treated as `gemini`). */
      engine?: LookupTtsEngine;
      /** Visible note when a higher-priority engine fell back to Kitten. */
      hint?: string | null;
    }
  | { ok: false; reason: LookupTtsFailureReason };

const LOOKUP_ERROR_CODES = new Set<LookupErrorCode>([
  'empty',
  'too-long',
  'not-found',
  'network',
  'rate-limit',
  'failed',
]);

const LOOKUP_GLOSS_HINTS = new Set<LookupGlossHint>([
  'ai-missing-key',
  'ai-failed',
  'on-device-unavailable',
  'on-device-failed',
]);

const LOOKUP_GLOSS_SOURCES = new Set<LookupGlossSource>([
  'ai',
  'on-device',
  'none',
]);

const LOOKUP_TTS_FAILURE_REASONS = new Set<LookupTtsFailureReason>([
  'disabled',
  'not-configured',
  'failed',
  'local-failed',
]);

const LOOKUP_TTS_ENGINES = new Set<LookupTtsEngine>(['gemini', 'kitten']);

export class LookupError extends Error {
  readonly code: LookupErrorCode;

  constructor(code: LookupErrorCode, message: string = code) {
    super(message);
    this.name = 'LookupError';
    this.code = code;
  }
}

const TRIM_PUNCTUATION =
  /^[\s"'“”‘’()[\]{}.,!?;:—–-]+|[\s"'“”‘’()[\]{}.,!?;:—–-]+$/g;
const SINGLE_WORD = /^[A-Za-z]+(?:['’-][A-Za-z]+)*$/;

/** Collapse whitespace and trim surrounding punctuation without eating hyphens. */
export function normalizeLookupText(raw: string): string {
  return raw.replace(/\s+/g, ' ').replace(TRIM_PUNCTUATION, '').trim();
}

export function isLookupTextValid(text: string): boolean {
  return text.length > 0 && text.length <= MAX_LOOKUP_LENGTH;
}

/** "don't" and "well-known" count as one word; "give it a try" does not. */
export function isSingleWord(text: string): boolean {
  return SINGLE_WORD.test(text);
}

const WORD_CHAR = /[\p{L}\p{N}]/u;
const WORD_GLUE = new Set(["'", '’', '-']);

/**
 * Expand a caret offset to the word it sits in (#210 mobile tap lookup):
 * letters/digits plus internal apostrophes/hyphens ("don't", "well-known").
 * Returns '' when the offset is on whitespace/punctuation with no word
 * character immediately before it.
 */
export function expandWordAt(text: string, offset: number): string {
  const at = Math.max(0, Math.min(offset, text.length));
  const isWordAt = (i: number): boolean =>
    i >= 0 && i < text.length && WORD_CHAR.test(text[i] as string);
  let i: number;
  if (isWordAt(at)) {
    i = at;
  } else if (isWordAt(at - 1)) {
    i = at - 1;
  } else {
    return '';
  }
  const isWordishAt = (j: number): boolean => {
    if (j < 0 || j >= text.length) return false;
    const ch = text[j] as string;
    if (WORD_CHAR.test(ch)) return true;
    // Glue only counts between two word characters.
    return (
      WORD_GLUE.has(ch) && isWordAt(j - 1) && j + 1 < text.length && isWordAt(j + 1) && WORD_CHAR.test(text[j + 1] as string)
    );
  };
  let start = i;
  while (start > 0 && isWordishAt(start - 1)) start -= 1;
  let end = i + 1;
  while (end < text.length && isWordishAt(end)) end += 1;
  return text.slice(start, end);
}

export type LookupCharRect = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

/** Furthest a tap may land from the nearest character and still count. */
const WORD_AT_POINT_TOLERANCE_PX = 48;

/**
 * Expand a tap point to its word from per-character rects (mobile tap
 * lookup geometry fallback): `caretRangeFromPoint` is unreliable in
 * WKWebView (null or edge-of-word carets on real taps), so the caller
 * measures each character's rect and this pure helper picks the
 * character containing the point — or the nearest one within
 * tolerance — and expands to its word. Returns '' when the point is
 * not near any character.
 */
export function wordAtPointInText(
  text: string,
  rects: readonly (LookupCharRect | null)[],
  x: number,
  y: number,
): string {
  if (text.length === 0 || rects.length === 0) {
    return '';
  }
  let best = -1;
  let bestDistanceSq = Number.POSITIVE_INFINITY;
  const count = Math.min(text.length, rects.length);
  for (let i = 0; i < count; i += 1) {
    const rect = rects[i];
    if (rect === null || rect === undefined) {
      continue;
    }
    if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
      best = i;
      break;
    }
    const dx = x < rect.left ? rect.left - x : x > rect.right ? x - rect.right : 0;
    const dy = y < rect.top ? rect.top - y : y > rect.bottom ? y - rect.bottom : 0;
    const distanceSq = dx * dx + dy * dy;
    if (distanceSq < bestDistanceSq) {
      bestDistanceSq = distanceSq;
      best = i;
    }
  }
  if (best < 0 || bestDistanceSq > WORD_AT_POINT_TOLERANCE_PX ** 2) {
    return '';
  }
  return expandWordAt(text, best);
}

type DictionaryCacheEntry = { at: number; dictionary: LookupDictionary };
const dictionaryCache = new Map<string, DictionaryCacheEntry>();

type ResultCacheEntry = { at: number; result: LookupResult };
const resultCache = new Map<string, ResultCacheEntry>();

/** Tests call this between cases; the panel keeps results for the session. */
export function clearLookupCache(): void {
  dictionaryCache.clear();
  resultCache.clear();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

export function isLookupDictionaryRequest(
  value: unknown,
): value is LookupDictionaryRequest {
  return (
    isRecord(value) &&
    value.type === 'LOOKUP_DICTIONARY' &&
    typeof value.text === 'string'
  );
}

export function isLookupDictionaryResponse(
  value: unknown,
): value is LookupDictionaryResponse {
  if (!isRecord(value)) {
    return false;
  }
  if (value.ok === true) {
    return isLookupDictionary(value.dictionary);
  }
  return (
    value.ok === false &&
    typeof value.error === 'string' &&
    LOOKUP_ERROR_CODES.has(value.error as LookupErrorCode)
  );
}

export function isLookupAiGlossRequest(
  value: unknown,
): value is LookupAiGlossRequest {
  return (
    isRecord(value) &&
    value.type === 'LOOKUP_AI_GLOSS' &&
    typeof value.text === 'string'
  );
}

export function isLookupAiGlossResponse(
  value: unknown,
): value is LookupAiGlossResponse {
  if (!isRecord(value)) {
    return false;
  }
  if (value.ok === true) {
    return typeof value.translation === 'string' && value.translation.length > 0;
  }
  return (
    value.ok === false &&
    (value.error === 'not-configured' || value.error === 'failed')
  );
}

export function isLookupTtsRequest(
  value: unknown,
): value is LookupTtsRequest {
  return (
    isRecord(value) &&
    value.type === 'LOOKUP_TTS' &&
    typeof value.text === 'string'
  );
}

export function isLookupTtsResponse(
  value: unknown,
): value is LookupTtsResponse {
  if (!isRecord(value)) {
    return false;
  }
  if (value.ok === true) {
    const engineOk =
      value.engine === undefined ||
      (typeof value.engine === 'string' &&
        LOOKUP_TTS_ENGINES.has(value.engine as LookupTtsEngine));
    const hintOk =
      value.hint === undefined ||
      value.hint === null ||
      typeof value.hint === 'string';
    return (
      typeof value.audioBase64 === 'string' &&
      value.audioBase64.length > 0 &&
      typeof value.mimeType === 'string' &&
      value.mimeType.length > 0 &&
      engineOk &&
      hintOk
    );
  }
  return (
    value.ok === false &&
    typeof value.reason === 'string' &&
    LOOKUP_TTS_FAILURE_REASONS.has(value.reason as LookupTtsFailureReason)
  );
}

export function isLookupResult(value: unknown): value is LookupResult {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.text === 'string' &&
    (value.translation === null || typeof value.translation === 'string') &&
    (value.phonetic === null || typeof value.phonetic === 'string') &&
    typeof value.aiFallback === 'boolean' &&
    typeof value.glossSource === 'string' &&
    LOOKUP_GLOSS_SOURCES.has(value.glossSource as LookupGlossSource) &&
    (value.glossHint === null ||
      (typeof value.glossHint === 'string' &&
        LOOKUP_GLOSS_HINTS.has(value.glossHint as LookupGlossHint))) &&
    Array.isArray(value.definitions) &&
    value.definitions.every(
      (definition) =>
        isRecord(definition) &&
        typeof definition.partOfSpeech === 'string' &&
        typeof definition.definition === 'string' &&
        (definition.example === null ||
          typeof definition.example === 'string'),
    )
  );
}

function isLookupDictionary(value: unknown): value is LookupDictionary {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.text === 'string' &&
    (value.phonetic === null || typeof value.phonetic === 'string') &&
    Array.isArray(value.definitions) &&
    value.definitions.every(
      (definition) =>
        isRecord(definition) &&
        typeof definition.partOfSpeech === 'string' &&
        typeof definition.definition === 'string' &&
        (definition.example === null ||
          typeof definition.example === 'string'),
    )
  );
}

async function fetchJson(
  url: string,
  fetchImpl: typeof fetch = fetch,
): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetchImpl(url, { signal: controller.signal });
  } catch (error) {
    throw new LookupError(
      'network',
      error instanceof Error ? error.message : 'network',
    );
  } finally {
    clearTimeout(timeout);
  }

  if (response.status === 404) {
    throw new LookupError('not-found');
  }
  if (response.status === 429) {
    throw new LookupError('rate-limit');
  }
  if (!response.ok) {
    throw new LookupError('failed', `HTTP ${response.status}`);
  }

  try {
    return await response.json();
  } catch {
    throw new LookupError('failed', 'invalid-json');
  }
}

type DictionaryMeaning = {
  partOfSpeech: string;
  definitions: LookupDefinition[];
};

type DictionaryEntry = {
  phonetic: string | null;
  meanings: DictionaryMeaning[];
};

function parseDictionary(payload: unknown): DictionaryEntry {
  const entries = Array.isArray(payload) ? payload : [];
  const entry = entries.find(isRecord);
  if (!entry) {
    throw new LookupError('not-found');
  }

  let phonetic =
    typeof entry.phonetic === 'string' && entry.phonetic.trim().length > 0
      ? entry.phonetic.trim()
      : null;
  const phonetics = Array.isArray(entry.phonetics) ? entry.phonetics : [];
  for (const item of phonetics) {
    if (!isRecord(item)) {
      continue;
    }
    if (!phonetic && typeof item.text === 'string' && item.text.trim()) {
      phonetic = item.text.trim();
    }
  }

  const meanings: DictionaryMeaning[] = [];
  const rawMeanings = Array.isArray(entry.meanings) ? entry.meanings : [];
  for (const rawMeaning of rawMeanings) {
    if (!isRecord(rawMeaning)) {
      continue;
    }
    const partOfSpeech =
      typeof rawMeaning.partOfSpeech === 'string'
        ? rawMeaning.partOfSpeech.trim()
        : '';
    const rawDefinitions = Array.isArray(rawMeaning.definitions)
      ? rawMeaning.definitions
      : [];
    const definitions: LookupDefinition[] = [];
    for (const rawDefinition of rawDefinitions) {
      if (!isRecord(rawDefinition)) {
        continue;
      }
      const definition =
        typeof rawDefinition.definition === 'string'
          ? rawDefinition.definition.trim()
          : '';
      if (!definition) {
        continue;
      }
      definitions.push({
        partOfSpeech: partOfSpeech || 'khác',
        definition,
        example:
          typeof rawDefinition.example === 'string' &&
          rawDefinition.example.trim().length > 0
            ? rawDefinition.example.trim()
            : null,
      });
      if (definitions.length >= 2) {
        break;
      }
    }
    if (definitions.length > 0) {
      meanings.push({ partOfSpeech: partOfSpeech || 'khác', definitions });
    }
    if (meanings.length >= 3) {
      break;
    }
  }

  return {
    phonetic,
    meanings,
  };
}

function flattenDefinitions(entry: DictionaryEntry): LookupDefinition[] {
  return entry.meanings.flatMap((meaning) => meaning.definitions).slice(0, 6);
}

function emptyDictionary(text: string): LookupDictionary {
  return { text, phonetic: null, definitions: [] };
}

/**
 * Fetch English definitions only. Phrases and dictionary misses return an empty
 * dictionary instead of throwing so the gloss (or its actionable hint) can
 * still be shown; transport/quota errors still throw for the card's retry.
 * The content-script path calls this through the background; the panel calls it
 * directly. Hosts without page `fetch` (mobile spec §8.1) inject their
 * transport — e.g. Capacitor native HTTP — via `fetchImpl`.
 */
export async function lookupDictionary(
  raw: string,
  fetchImpl: typeof fetch = fetch,
): Promise<LookupDictionary> {
  const text = normalizeLookupText(raw);
  if (!text) {
    throw new LookupError('empty');
  }
  if (!isLookupTextValid(text)) {
    throw new LookupError('too-long');
  }

  const cached = dictionaryCache.get(text);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.dictionary;
  }

  if (!isSingleWord(text)) {
    const dictionary = emptyDictionary(text);
    dictionaryCache.set(text, { at: Date.now(), dictionary });
    return dictionary;
  }

  let dictionary: LookupDictionary;
  try {
    const entry = parseDictionary(
      await fetchJson(
        `${DICTIONARY_ENDPOINT}/${encodeURIComponent(text)}`,
        fetchImpl,
      ),
    );
    dictionary = {
      text,
      phonetic: entry.phonetic,
      definitions: flattenDefinitions(entry),
    };
  } catch (error) {
    if (error instanceof LookupError && error.code === 'not-found') {
      dictionary = { text, phonetic: null, definitions: [] };
    } else {
      throw error;
    }
  }

  dictionaryCache.set(text, { at: Date.now(), dictionary });
  return dictionary;
}

async function resolveGloss(
  text: string,
  plan: LookupGlossPlan,
  translate: (
    source: 'ai' | 'on-device',
    text: string,
  ) => Promise<string>,
): Promise<{
  translation: string | null;
  source: LookupGlossSource;
  hint: LookupGlossHint | null;
  aiFallback: boolean;
}> {
  if (plan.primary === 'none') {
    return {
      translation: null,
      source: 'none',
      hint: plan.hint,
      aiFallback: false,
    };
  }

  if (plan.primary === 'on-device') {
    try {
      return {
        translation: await translate('on-device', text),
        source: 'on-device',
        hint: plan.hint,
        aiFallback: false,
      };
    } catch {
      return {
        translation: null,
        source: 'none',
        hint: 'on-device-failed',
        aiFallback: false,
      };
    }
  }

  try {
    return {
      translation: await translate('ai', text),
      source: 'ai',
      hint: null,
      aiFallback: false,
    };
  } catch (error) {
    const kind = error instanceof LookupGlossError ? error.kind : 'failed';
    const hint: LookupGlossHint =
      kind === 'not-configured' ? 'ai-missing-key' : 'ai-failed';

    if (plan.fallback === 'on-device') {
      try {
        return {
          translation: await translate('on-device', text),
          source: 'on-device',
          hint,
          aiFallback: true,
        };
      } catch {
        return {
          translation: null,
          source: 'none',
          hint,
          aiFallback: true,
        };
      }
    }

    return {
      translation: null,
      source: 'none',
      hint,
      aiFallback: false,
    };
  }
}

export type LookupTextOptions = {
  plan: LookupGlossPlan;
  translate: (
    source: 'ai' | 'on-device',
    text: string,
  ) => Promise<string>;
  /** Content-script lookups relay the dictionary fetch through the background. */
  dictionary?: (text: string) => Promise<LookupDictionary>;
  /** Dictionary transport when `dictionary` is not relayed (mobile native HTTP). */
  fetchImpl?: typeof fetch;
  /** Optional provider/model identity so a config change does not reuse AI. */
  cacheKey?: string;
  /**
   * Fired as soon as the English dictionary resolves while the gloss is
   * still pending, with the definitions and no translation yet (mobile
   * shows definitions immediately instead of waiting on a slow AI
   * gloss). The final result still resolves through the promise.
   */
  onDictionaryReady?: (partial: LookupResult) => void;
};

/**
 * Look up a word or phrase. English definitions come from the dictionary; the
 * Vietnamese gloss follows `plan` (AI / on-device / none). A dictionary miss
 * is soft so the gloss hint still renders; a transport error is thrown only
 * when there is no gloss to show.
 */
export async function lookupText(
  raw: string,
  options: LookupTextOptions,
): Promise<LookupResult> {
  const text = normalizeLookupText(raw);
  if (!text) {
    throw new LookupError('empty');
  }
  if (!isLookupTextValid(text)) {
    throw new LookupError('too-long');
  }

  const cacheKey = [
    text,
    options.plan.primary,
    options.plan.fallback ?? '',
    options.plan.hint ?? '',
    options.cacheKey ?? '',
  ].join('\u0000');
  const cached = resultCache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.result;
  }

  // The English dictionary is single-word only; phrases resolve the gloss
  // alone, so no dictionary request (network or background relay) is made.
  const dictionaryPromise = isSingleWord(text)
    ? (
        options.dictionary ??
        ((value: string) => lookupDictionary(value, options.fetchImpl))
      )(text).then(
        (dictionary) => ({ ok: true as const, dictionary }),
        (error: unknown) => ({ ok: false as const, error }),
      )
    : Promise.resolve({
        ok: true as const,
        dictionary: emptyDictionary(text),
      });

  // Track gloss settlement so the dictionary callback only fires while
  // the gloss is genuinely still pending (a fast `none` plan resolves
  // in a microtask and must not flash a translation-less partial).
  let glossSettled = false;
  const glossPromise = resolveGloss(text, options.plan, options.translate).then(
    (gloss) => {
      glossSettled = true;
      return gloss;
    },
  );
  const trackedDictionaryPromise = dictionaryPromise.then((outcome) => {
    if (
      outcome.ok &&
      !glossSettled &&
      options.onDictionaryReady !== undefined &&
      isSingleWord(text)
    ) {
      const dictionary = outcome.dictionary;
      if (dictionary.definitions.length > 0 || dictionary.phonetic !== null) {
        try {
          options.onDictionaryReady({
            text,
            translation: null,
            phonetic: dictionary.phonetic,
            definitions: dictionary.definitions,
            glossSource: 'none',
            glossHint: null,
            aiFallback: false,
          });
        } catch {
          // A throwing UI callback must never fail the lookup itself.
        }
      }
    }
    return outcome;
  });
  const [dictionaryOutcome, gloss] = await Promise.all([
    trackedDictionaryPromise,
    glossPromise,
  ]);

  if (!dictionaryOutcome.ok && gloss.translation === null) {
    throw dictionaryOutcome.error instanceof LookupError
      ? dictionaryOutcome.error
      : new LookupError('failed');
  }

  const dictionary = dictionaryOutcome.ok
    ? dictionaryOutcome.dictionary
    : emptyDictionary(text);

  const result: LookupResult = {
    text,
    translation: gloss.translation,
    phonetic: dictionary.phonetic,
    definitions: dictionary.definitions,
    glossSource: gloss.source,
    glossHint: gloss.hint,
    aiFallback: gloss.aiFallback,
  };

  // A no-gloss result must not survive the learner adding a key or enabling
  // on-device later in the same session; the next lookup should try again.
  if (result.translation !== null) {
    resultCache.set(cacheKey, { at: Date.now(), result });
  }
  return result;
}
