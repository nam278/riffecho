/**
 * Resolve the stored AI settings into a ready-to-call translation
 * config (#182): provider preset, catalog model + effort, and the
 * locally stored key. Mirrors the extension's `useAiConfig` rules —
 * static catalogs (Gemini) never hit the network, the OpenCode Go
 * catalog is fetched once per app session, and a manual endpoint is
 * usable exactly when its Base URL + Model ID are present (key
 * optional). Nothing here logs or returns the key to UI code beyond
 * the transient request config the translation hook consumes.
 * Mẫu câu lessons resolve their own provider and model (#261).
 */
import {
  isAiProviderConfigured,
  loadAiLessonConfig,
  MANUAL_AI_PROVIDER,
  listModels,
  manualAiRequestConfig,
  probeAiLesson,
  resolveAiEffort,
  resolveAiModel,
  resolveAiProvider,
  type AiFetch,
  type AiFailureKind,
  type AiLessonConfig,
  type AiLessonSettings,
  type AiModel,
  type AiProvider,
} from '@riff/lib/ai';
import type { Settings } from '@riff/lib/storage';

import { nativeFetch } from '@/platform/native-http';
import type { AiTranslateConfig } from '@/state/ai-translate-run';

export type AiSettingsSnapshot = Pick<
  Settings,
  'aiProvider' | 'aiModel' | 'aiEffort' | 'aiManualBaseUrl'
> & {
  /** Self-declared CEFR level for explanations; omitted means none. */
  aiExplainLevel?: string;
};

export type AiConfigResolution = {
  provider: AiProvider;
  providerLabel: string;
  configured: boolean;
  /** Why not configured; drives the honest hint when AI was asked for. */
  failureKind: AiFailureKind | null;
  config: AiTranslateConfig | null;
};

const catalogCache = new Map<string, Promise<AiModel[]>>();

/** Test seam: drop memoized catalogs between cases. */
export function resetAiCatalogCache(): void {
  catalogCache.clear();
}

function loadCatalog(
  provider: AiProvider,
  fetchImpl: AiFetch,
): Promise<AiModel[]> {
  const cached = catalogCache.get(provider.id);
  if (cached !== undefined) return cached;
  // A failed load resolves to [] for this caller but is evicted, so a
  // transient outage does not pin "no-model" for the whole app session
  // (the in-app retry must be able to succeed).
  const holder: { promise?: Promise<AiModel[]> } = {};
  const load = listModels(provider, fetchImpl).catch(() => {
    if (catalogCache.get(provider.id) === holder.promise) {
      catalogCache.delete(provider.id);
    }
    return [] as AiModel[];
  });
  holder.promise = load;
  catalogCache.set(provider.id, load);
  return load;
}

export type AiProbeResolution = {
  provider: AiProvider;
  providerLabel: string;
  configured: boolean;
  failureKind: AiFailureKind | null;
};

/**
 * Lightweight "is AI configured" probe for route resolution (#182
 * review): key presence (or manual Base URL + Model ID) only — it never
 * fetches a model catalog, so `auto` without Ưu tiên AI performs no AI
 * network traffic at all. The catalog is resolved lazily by
 * `resolveAiTranslateConfig` only when an AI route actually runs.
 */
export async function probeAiConfigured(input: {
  storage: {
    getAiKey(providerId: string): Promise<string | null>;
  };
  settings: AiSettingsSnapshot;
}): Promise<AiProbeResolution> {
  const provider = resolveAiProvider(input.settings);
  let apiKey: string | null = null;
  try {
    apiKey = await input.storage.getAiKey(provider.id);
  } catch {
    apiKey = null;
  }
  const unconfigured = (failureKind: AiFailureKind): AiProbeResolution => ({
    provider,
    providerLabel: provider.label,
    configured: false,
    failureKind,
  });
  if (
    !isAiProviderConfigured(provider, input.settings.aiModel, apiKey)
  ) {
    return unconfigured('not-configured');
  }
  return {
    provider,
    providerLabel: provider.label,
    configured: true,
    failureKind: null,
  };
}

export async function resolveAiTranslateConfig(input: {
  storage: {
    getAiKey(providerId: string): Promise<string | null>;
  };
  settings: AiSettingsSnapshot;
  sessionId: string;
  fetchImpl?: AiFetch;
}): Promise<AiConfigResolution> {
  const provider = resolveAiProvider(input.settings);
  const providerLabel = provider.label;
  const unconfigured = (
    failureKind: AiFailureKind,
  ): AiConfigResolution => ({
    provider,
    providerLabel,
    configured: false,
    failureKind,
    config: null,
  });

  let apiKey: string | null = null;
  try {
    apiKey = await input.storage.getAiKey(provider.id);
  } catch {
    apiKey = null;
  }

  if (provider.id === MANUAL_AI_PROVIDER.id) {
    const manual = manualAiRequestConfig(provider, input.settings.aiModel, apiKey);
    if (manual === null) return unconfigured('not-configured');
    return {
      provider: manual.provider,
      providerLabel,
      configured: true,
      failureKind: null,
      config: {
        provider: manual.provider,
        model: manual.model,
        effort: manual.effort,
        apiKey: manual.apiKey,
        sessionId: input.sessionId,
      },
    };
  }

  if (provider.requiresKey && (apiKey === null || apiKey.trim().length === 0)) {
    return unconfigured('not-configured');
  }

  const models = await loadCatalog(provider, input.fetchImpl ?? nativeFetch);
  const model = resolveAiModel(provider, models, input.settings.aiModel);
  if (model === null || model.id.trim().length === 0) {
    return unconfigured('no-model');
  }
  const effort = resolveAiEffort(model, input.settings.aiEffort);
  return {
    provider,
    providerLabel,
    configured: true,
    failureKind: null,
    config: {
      provider,
      model,
      effort,
      apiKey: apiKey ?? '',
      sessionId: input.sessionId,
    },
  };
}


type KeyReader = { getAiKey(providerId: string): Promise<string | null> };

/** The config of one lesson request; null when lessons are not set up. */
export function resolveLessonRequestConfig(input: {
  storage: KeyReader;
  settings: AiLessonSettings;
  sessionId: string;
  signal?: AbortSignal;
  fetchImpl?: AiFetch;
}): Promise<AiLessonConfig | null> {
  return loadAiLessonConfig({
    settings: input.settings,
    getAiKey: (providerId) => input.storage.getAiKey(providerId),
    fetchImpl: input.fetchImpl ?? nativeFetch,
    sessionId: input.sessionId,
    signal: input.signal,
  });
}

/** Whether a lesson can be asked for, and of whom; never fetches. */
export function probeAiLessonConfigured(input: {
  storage: KeyReader;
  settings: AiLessonSettings;
}): Promise<{ configured: boolean; providerLabel: string }> {
  return probeAiLesson({
    settings: input.settings,
    getAiKey: (providerId) => input.storage.getAiKey(providerId),
  });
}
