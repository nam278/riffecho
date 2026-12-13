/**
 * Mobile lookup orchestration (#183): the shared `lib/lookup`
 * orchestrator (ordering, session result cache, gloss resolution)
 * with mobile transports injected —
 *   dictionary: `dictionaryapi.dev` over the native HTTP bridge
 *     (parser ported from `lib/lookup` so caps stay identical);
 *   gloss:      AI only, through the shared BYOK adapter (#182).
 *                 No on-device translator exists on mobile, so the
 *                 gloss plan never falls back: an unconfigured or
 *                 failing AI leaves definitions + an honest hint.
 * Results live in the shared lib's in-memory session cache only —
 * nothing about a lookup is written to storage.
 */
import {
  LookupError,
  LookupGlossError,
  isLookupTextValid,
  isSingleWord,
  lookupText,
  normalizeLookupText,
  type LookupDictionary,
  type LookupGlossPlan,
  type LookupResult,
} from '@riff/lib/lookup';
import type { TranslationSource } from '@riff/lib/translation';
import type { RiffStorage } from '@riff/lib/storage';

import { nativeFetch } from '@/platform/native-http';
import { requestAiTranslation } from '@/state/ai-translation';
import {
  resolveAiTranslateConfig,
  type AiSettingsSnapshot,
} from '@/state/ai-config';

export type LookupSettingsSnapshot = AiSettingsSnapshot & {
  translationEnabled: boolean;
  translationSource: TranslationSource;
  preferAiOverOnDevice: boolean;
};

/**
 * Mobile gloss plan: AI runs only on an explicit AI source or
 * `auto` + Ưu tiên AI (the #182 effective routes) while translation is
 * enabled; the config resolve inside `translate` turns a missing key
 * into the `ai-missing-key` hint without any outbound request.
 * A legacy stored `on-device` source resolves as `auto`.
 */
export function resolveMobileLookupGlossPlan(
  settings: Pick<
    LookupSettingsSnapshot,
    'translationEnabled' | 'translationSource' | 'preferAiOverOnDevice'
  >,
): LookupGlossPlan {
  if (!settings.translationEnabled) {
    return { primary: 'none', fallback: null, hint: null };
  }
  if (settings.translationSource === 'ai') {
    return { primary: 'ai', fallback: null, hint: null };
  }
  if (
    settings.translationSource !== 'youtube' &&
    settings.preferAiOverOnDevice
  ) {
    return { primary: 'ai', fallback: null, hint: null };
  }
  return { primary: 'none', fallback: null, hint: null };
}

const DICTIONARY_ENDPOINT = 'https://api.dictionaryapi.dev/api/v2/entries/en';
const REQUEST_TIMEOUT_MS = 8_000;
const CACHE_TTL_MS = 60 * 60 * 1000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Parser ported from `lib/lookup` (3 meanings × 2 definitions, 6 max). */
export function parseMobileDictionary(payload: unknown): {
  phonetic: string | null;
  definitions: LookupDictionary['definitions'];
} {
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
    if (!isRecord(item)) continue;
    if (!phonetic && typeof item.text === 'string' && item.text.trim()) {
      phonetic = item.text.trim();
    }
  }

  const definitions: LookupDictionary['definitions'] = [];
  let meaningCount = 0;
  const rawMeanings = Array.isArray(entry.meanings) ? entry.meanings : [];
  for (const rawMeaning of rawMeanings) {
    if (!isRecord(rawMeaning)) continue;
    const partOfSpeech =
      typeof rawMeaning.partOfSpeech === 'string'
        ? rawMeaning.partOfSpeech.trim()
        : '';
    const rawDefinitions = Array.isArray(rawMeaning.definitions)
      ? rawMeaning.definitions
      : [];
    let added = 0;
    for (const rawDefinition of rawDefinitions) {
      if (!isRecord(rawDefinition)) continue;
      const definition =
        typeof rawDefinition.definition === 'string'
          ? rawDefinition.definition.trim()
          : '';
      if (!definition) continue;
      definitions.push({
        partOfSpeech: partOfSpeech || 'khác',
        definition,
        example:
          typeof rawDefinition.example === 'string' &&
          rawDefinition.example.trim().length > 0
            ? rawDefinition.example.trim()
            : null,
      });
      added += 1;
      if (added >= 2) break;
    }
    if (added > 0) meaningCount += 1;
    if (meaningCount >= 3) break;
  }

  return { phonetic, definitions: definitions.slice(0, 6) };
}

// Session dictionary cache (memory only), mirroring `lib/lookup`.
const dictionaryCache = new Map<string, { at: number; dictionary: LookupDictionary }>();

/** Test seam: drop the session dictionary cache between cases. */
export function clearMobileDictionaryCache(): void {
  dictionaryCache.clear();
}

export type MobileDictionaryFetch = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

/**
 * English definitions from dictionaryapi.dev over native HTTP. Phrases
 * and dictionary misses return an empty dictionary (soft) so the gloss
 * or its hint can still render; transport/quota errors throw.
 */
export async function fetchMobileDictionary(
  raw: string,
  fetchImpl: MobileDictionaryFetch = nativeFetch,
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
    const dictionary: LookupDictionary = {
      text,
      phonetic: null,
      definitions: [],
    };
    dictionaryCache.set(text, { at: Date.now(), dictionary });
    return dictionary;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetchImpl(
      `${DICTIONARY_ENDPOINT}/${encodeURIComponent(text)}`,
      { signal: controller.signal },
    );
  } catch (error) {
    throw new LookupError(
      'network',
      error instanceof Error ? error.message : 'network',
    );
  } finally {
    clearTimeout(timeout);
  }

  if (response.status === 404) {
    const dictionary: LookupDictionary = {
      text,
      phonetic: null,
      definitions: [],
    };
    dictionaryCache.set(text, { at: Date.now(), dictionary });
    return dictionary;
  }
  if (response.status === 429) {
    throw new LookupError('rate-limit');
  }
  if (!response.ok) {
    throw new LookupError('failed', `HTTP ${response.status}`);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new LookupError('failed', 'invalid-json');
  }
  const parsed = parseMobileDictionary(payload);
  const dictionary: LookupDictionary = {
    text,
    phonetic: parsed.phonetic,
    definitions: parsed.definitions,
  };
  dictionaryCache.set(text, { at: Date.now(), dictionary });
  return dictionary;
}

/**
 * Build the mobile lookup function bound to a settings snapshot. The
 * AI config resolves lazily per lookup (catalog memoized by
 * `ai-config`); the session cache key carries the config identity so
 * changing provider/model in Settings never serves a stale gloss.
 */
export function createMobileLookup(input: {
  storage: Pick<RiffStorage, 'getAiKey'>;
  settings: LookupSettingsSnapshot;
  sessionId: string;
}): (text: string) => Promise<LookupResult> {
  const { storage, settings, sessionId } = input;
  const plan = resolveMobileLookupGlossPlan(settings);
  const cacheKey =
    plan.primary === 'ai'
      ? `ai:${settings.aiProvider}|${settings.aiModel}|${settings.aiEffort}|${settings.aiManualBaseUrl}`
      : undefined;

  return async (text: string) =>
    lookupText(text, {
      plan,
      cacheKey,
      dictionary: (value) => fetchMobileDictionary(value),
      translate: async (source, value) => {
        if (source !== 'ai') {
          // Mobile plans never schedule on-device gloss.
          throw new LookupGlossError('failed');
        }
        const resolution = await resolveAiTranslateConfig({
          storage,
          settings,
          sessionId,
        });
        if (!resolution.configured || resolution.config === null) {
          throw new LookupGlossError('not-configured');
        }
        const { translation } = await requestAiTranslation({
          provider: resolution.config.provider,
          model: resolution.config.model,
          effort: resolution.config.effort,
          apiKey: resolution.config.apiKey,
          sessionId: resolution.config.sessionId,
          text: value,
          context: '',
        });
        if (translation === null) {
          throw new LookupGlossError('failed');
        }
        return translation;
      },
    });
}
