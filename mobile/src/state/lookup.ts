/**
 * Mobile lookup orchestration (#183): the shared `lib/lookup`
 * orchestrator (ordering, dictionary caps, session result/dictionary
 * caches) with mobile transports injected —
 *   dictionary: `dictionaryapi.dev` through the injected native HTTP
 *     `fetchImpl` (mobile spec §8.1; no forked parser/cache);
 *   gloss:      AI only, through the shared BYOK adapter (#182).
 *                 No on-device translator exists on mobile, so the
 *                 gloss plan never falls back: an unconfigured or
 *                 failing AI leaves definitions + an honest hint.
 * Results live in the shared lib's in-memory session caches only —
 * nothing about a lookup is written to storage.
 */
import {
  LookupGlossError,
  lookupText,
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
}): (
  text: string,
  onDictionaryReady?: (partial: LookupResult) => void,
) => Promise<LookupResult> {
  const { storage, settings, sessionId } = input;
  const plan = resolveMobileLookupGlossPlan(settings);
  const cacheKey =
    plan.primary === 'ai'
      ? `ai:${settings.aiProvider}|${settings.aiModel}|${settings.aiEffort}|${settings.aiManualBaseUrl}`
      : undefined;

  return async (text: string, onDictionaryReady?: (partial: LookupResult) => void) =>
    lookupText(text, {
      plan,
      cacheKey,
      onDictionaryReady,
      fetchImpl: nativeFetch,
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
