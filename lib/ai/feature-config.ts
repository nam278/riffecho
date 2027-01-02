/**
 * Shared provider-target plumbing for AI features that pick their own
 * provider/model/effort (Mẫu câu lessons, external-subtitle Dịch AI).
 *
 * A feature supplies how to read its stored choices, which provider model id
 * is its suggestion, and how it defaults a model's effort. Everything else —
 * following the AI tab, the manual endpoint's Model ID rule, curated-catalog
 * authority, key checks, config resolution and catalog loading — is shared so
 * features cannot drift apart.
 */
import { listModels } from './client';
import {
  getAiProvider,
  isAiProviderConfigured,
  MANUAL_AI_PROVIDER,
  manualAiRequestConfig,
  resolveAiModel,
  resolveAiProvider,
} from './providers';
import type { AiFetch, AiModel, AiProvider } from './types';

export type AiFeatureBaseSettings = {
  aiProvider: string;
  aiModel: string;
  aiManualBaseUrl: string;
};

export type AiFeatureSelection = {
  model: AiModel;
  effort: string;
};

export type AiFeatureConfig = {
  provider: AiProvider;
  providerLabel: string;
  model: AiModel;
  effort: string;
  apiKey: string;
  sessionId?: string;
};

export function aiFeatureFollowsAiTab(providerChoice: string): boolean {
  return getAiProvider(providerChoice) === null;
}

/** Resolve one feature's provider, following the AI tab for an empty/unknown choice. */
export function resolveAiFeatureProvider(input: {
  aiProvider: string;
  aiManualBaseUrl: string;
  providerChoice: string;
}): AiProvider {
  return resolveAiProvider({
    aiProvider: aiFeatureFollowsAiTab(input.providerChoice)
      ? input.aiProvider
      : input.providerChoice,
    aiManualBaseUrl: input.aiManualBaseUrl,
  });
}

/**
 * The endpoint's own Model ID, else the AI tab's one while that tab is on the
 * endpoint too: on any other provider `aiModel` names that provider's model.
 */
export function resolveAiFeatureManualModelId(input: {
  aiProvider: string;
  savedModelId: string;
  tabModelId: string;
  /** External subtitles trim the shared tab model id; lessons keep it as-is. */
  trimTabModel?: boolean;
}): string {
  const tabModelId = input.trimTabModel
    ? input.tabModelId.trim()
    : input.tabModelId;
  return (
    input.savedModelId.trim() ||
    (input.aiProvider === MANUAL_AI_PROVIDER.id ? tabModelId : '')
  );
}

/** Reset a following feature's model/effort; a pinned feature is untouched. */
export function resetAiFeatureForAiProvider<P extends object>(
  providerChoice: string,
  emptyPatch: P,
): Partial<P> {
  return aiFeatureFollowsAiTab(providerChoice) ? { ...emptyPatch } : {};
}

export type AiFeatureSpec<T extends AiFeatureBaseSettings> = {
  providerChoice: (settings: T) => string;
  /** Effective manual endpoint Model ID (own model field, else shared tab rule). */
  manualModelId: (settings: T) => string;
  /** Saved model choice; trimmed before catalog resolution. */
  modelChoice: (settings: T) => string;
  /** Saved effort choice, exactly as compared against model.efforts. */
  effortChoice: (settings: T) => string;
  /** Provider model suggested when the model choice is empty. */
  suggestedModelId: (provider: AiProvider) => string;
  /** Effort used when the saved one is empty or the model does not list it. */
  defaultEffort: (model: AiModel) => string;
};

export function createAiFeatureConfig<T extends AiFeatureBaseSettings>(
  spec: AiFeatureSpec<T>,
) {
  const providerOf = (settings: T): AiProvider =>
    resolveAiFeatureProvider({
      aiProvider: settings.aiProvider,
      aiManualBaseUrl: settings.aiManualBaseUrl,
      providerChoice: spec.providerChoice(settings),
    });

  const resolveSelection = (
    settings: T,
    models: readonly AiModel[],
  ): AiFeatureSelection | null => {
    const provider = providerOf(settings);
    if (provider.id === MANUAL_AI_PROVIDER.id) {
      const manual = manualAiRequestConfig(
        provider,
        spec.manualModelId(settings),
        null,
      );
      return manual && { model: manual.model, effort: '' };
    }
    const wanted = spec.modelChoice(settings).trim();
    // A curated catalog is complete: an id it lacks falls back to the suggestion.
    const usable =
      provider.staticModels === undefined ||
      provider.staticModels.some((model) => model.id === wanted);
    const model = resolveAiModel(
      provider,
      models,
      wanted && usable ? wanted : spec.suggestedModelId(provider),
    );
    if (model === null) return null;
    const stored = spec.effortChoice(settings);
    return {
      model,
      effort: model.efforts.includes(stored)
        ? stored
        : spec.defaultEffort(model),
    };
  };

  const isConfigured = (settings: T, apiKey: string | null): boolean =>
    isAiProviderConfigured(
      providerOf(settings),
      spec.manualModelId(settings),
      apiKey,
    );

  const resolveConfig = (
    settings: T,
    models: readonly AiModel[],
    apiKey: string | null,
  ): AiFeatureConfig | null => {
    if (!isConfigured(settings, apiKey)) return null;
    const selection = resolveSelection(settings, models);
    if (selection === null) return null;
    const provider = providerOf(settings);
    return {
      provider,
      providerLabel: provider.label,
      ...selection,
      apiKey: apiKey ?? '',
    };
  };

  const probe = async (input: {
    settings: T;
    getAiKey: (providerId: string) => Promise<string | null>;
  }): Promise<{ configured: boolean; providerLabel: string }> => {
    const provider = providerOf(input.settings);
    const apiKey = await input.getAiKey(provider.id).catch(() => null);
    return {
      configured: isConfigured(input.settings, apiKey),
      providerLabel: provider.label,
    };
  };

  const load = async (input: {
    settings: T;
    getAiKey: (providerId: string) => Promise<string | null>;
    fetchImpl: AiFetch;
    sessionId?: string;
    signal?: AbortSignal;
  }): Promise<AiFeatureConfig | null> => {
    const { settings } = input;
    const provider = providerOf(settings);
    const apiKey = await input.getAiKey(provider.id).catch(() => null);
    if (!isConfigured(settings, apiKey)) return null;
    const models =
      provider.id === MANUAL_AI_PROVIDER.id
        ? []
        : await listModels(provider, input.fetchImpl, input.signal).catch(
            () => [],
          );
    const config = resolveConfig(settings, models, apiKey);
    return config && { ...config, sessionId: input.sessionId };
  };

  return { resolveSelection, isConfigured, resolveConfig, probe, load };
}
