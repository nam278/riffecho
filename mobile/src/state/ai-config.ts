/**
 * Resolve the stored AI settings into a ready-to-call translation
 * config (#182): provider preset, catalog model + effort, and the
 * locally stored key. Mirrors the extension's `useAiConfig` rules —
 * static catalogs (Gemini) never hit the network, the OpenCode Go
 * catalog is fetched once per app session, and a manual endpoint is
 * usable exactly when its Base URL + Model ID are present (key
 * optional). Nothing here logs or returns the key to UI code beyond
 * the transient request config the translation hook consumes.
 */
import {
  listModels,
  manualAiRequestConfig,
  resolveAiEffort,
  resolveAiModel,
  resolveAiProvider,
  type AiFetch,
  type AiFailureKind,
  type AiModel,
  type AiProvider,
} from '@riff/lib/ai';
import type { Settings } from '@riff/lib/storage';

import { nativeFetch } from '@/platform/native-http';
import type { AiTranslateConfig } from '@/state/ai-translate-run';

export type AiSettingsSnapshot = Pick<
  Settings,
  'aiProvider' | 'aiModel' | 'aiEffort' | 'aiManualBaseUrl'
>;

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
  const load = listModels(provider, fetchImpl).catch(() => [] as AiModel[]);
  catalogCache.set(provider.id, load);
  return load;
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

  if (provider.id === 'manual') {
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

