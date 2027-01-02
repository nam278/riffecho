/**
 * Which provider, model and thinking level translate external subtitles
 * (#288). Mirrors Mẫu câu lessons (`lib/ai/lesson.ts`): an empty provider
 * follows the AI tab, an empty model or level means the provider's suggestion
 * or the model's default, never the AI tab's translation model. The key is the
 * provider's existing key; nothing here stores it.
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

export type AiExternalSubtitleSettings = {
  aiProvider: string;
  aiModel: string;
  aiManualBaseUrl: string;
  /** '' or an unknown id = the AI tab's provider. */
  aiExternalSubtitleProvider: string;
  aiExternalSubtitleModel: string;
  aiExternalSubtitleEffort: string;
};

export type AiExternalSubtitleConfig = {
  provider: AiProvider;
  /** For the popover status line and disclosure copy. */
  providerLabel: string;
  model: AiModel;
  effort: string;
  apiKey: string;
  sessionId?: string;
};

const followsAiTab = (externalSubtitleProvider: string) =>
  getAiProvider(externalSubtitleProvider) === null;

export function resolveAiExternalSubtitleProvider(
  settings: Pick<
    AiExternalSubtitleSettings,
    'aiProvider' | 'aiManualBaseUrl' | 'aiExternalSubtitleProvider'
  >,
): AiProvider {
  return resolveAiProvider({
    aiProvider: followsAiTab(settings.aiExternalSubtitleProvider)
      ? settings.aiProvider
      : settings.aiExternalSubtitleProvider,
    aiManualBaseUrl: settings.aiManualBaseUrl,
  });
}

/**
 * The endpoint's own Model ID, else the AI tab's one while that tab is on the
 * endpoint too: on any other provider `aiModel` names that provider's model.
 */
function manualExternalSubtitleModelId(
  settings: AiExternalSubtitleSettings,
): string {
  return (
    settings.aiExternalSubtitleModel.trim() ||
    (settings.aiProvider === MANUAL_AI_PROVIDER.id ? settings.aiModel.trim() : '')
  );
}

/** `high` when the model has it, else its highest level that still thinks. */
function defaultExternalSubtitleEffort(model: AiModel): string {
  if (model.efforts.includes('high')) return 'high';
  // Catalogs list levels from lowest to highest.
  return model.efforts.filter((effort) => effort !== 'none').at(-1) ?? '';
}

/**
 * The model and level external-subtitle translation would use, given the
 * provider catalog. Needs no key, so settings can show it.
 */
export function resolveAiExternalSubtitleSelection(
  settings: AiExternalSubtitleSettings,
  models: readonly AiModel[],
): { model: AiModel; effort: string } | null {
  const provider = resolveAiExternalSubtitleProvider(settings);
  if (provider.id === MANUAL_AI_PROVIDER.id) {
    const manual = manualAiRequestConfig(
      provider,
      manualExternalSubtitleModelId(settings),
      null,
    );
    return manual && { model: manual.model, effort: '' };
  }
  const wanted = settings.aiExternalSubtitleModel.trim();
  // A curated catalog is complete: an id it lacks falls back to the suggestion.
  const usable =
    provider.staticModels === undefined ||
    provider.staticModels.some((model) => model.id === wanted);
  const model = resolveAiModel(
    provider,
    models,
    wanted && usable ? wanted : (provider.defaultModelId ?? ''),
  );
  if (model === null) return null;
  const stored = settings.aiExternalSubtitleEffort.trim();
  return {
    model,
    effort: model.efforts.includes(stored)
      ? stored
      : defaultExternalSubtitleEffort(model),
  };
}

/**
 * Effort choices the popover shows for a resolved model: hidden for manual,
 * empty or `none`-only models.
 */
export function externalSubtitleEffortChoices(
  model: AiModel | null,
): string[] {
  if (model === null || model.efforts.length === 0) {
    return [];
  }
  if (model.efforts.length === 1 && model.efforts[0] === 'none') {
    return [];
  }
  return [...model.efforts];
}

/** Judged for the external provider. Reads no storage and fetches nothing. */
export function isAiExternalSubtitleConfigured(
  settings: AiExternalSubtitleSettings,
  apiKey: string | null,
): boolean {
  return isAiProviderConfigured(
    resolveAiExternalSubtitleProvider(settings),
    manualExternalSubtitleModelId(settings),
    apiKey,
  );
}

export function resolveAiExternalSubtitleConfig(
  settings: AiExternalSubtitleSettings,
  models: readonly AiModel[],
  apiKey: string | null,
): AiExternalSubtitleConfig | null {
  if (!isAiExternalSubtitleConfigured(settings, apiKey)) return null;
  const selection = resolveAiExternalSubtitleSelection(settings, models);
  if (selection === null) return null;
  const provider = resolveAiExternalSubtitleProvider(settings);
  return {
    provider,
    providerLabel: provider.label,
    ...selection,
    apiKey: apiKey ?? '',
  };
}

/** Whether external-subtitle translation can be used, and of whom. */
export async function probeAiExternalSubtitle(input: {
  settings: AiExternalSubtitleSettings;
  getAiKey: (providerId: string) => Promise<string | null>;
}): Promise<{ configured: boolean; providerId: string; providerLabel: string }> {
  const provider = resolveAiExternalSubtitleProvider(input.settings);
  const apiKey = await input.getAiKey(provider.id).catch(() => null);
  return {
    configured: isAiExternalSubtitleConfigured(input.settings, apiKey),
    providerId: provider.id,
    providerLabel: provider.label,
  };
}

/**
 * The background/popover way to one translation config: reads the external
 * provider's key, then loads its catalog. Null when it is not set up.
 */
export async function loadAiExternalSubtitleConfig(input: {
  settings: AiExternalSubtitleSettings;
  getAiKey: (providerId: string) => Promise<string | null>;
  fetchImpl: AiFetch;
  sessionId?: string;
  signal?: AbortSignal;
}): Promise<AiExternalSubtitleConfig | null> {
  const { settings } = input;
  const provider = resolveAiExternalSubtitleProvider(settings);
  const apiKey = await input.getAiKey(provider.id).catch(() => null);
  if (!isAiExternalSubtitleConfigured(settings, apiKey)) return null;
  const models =
    provider.id === MANUAL_AI_PROVIDER.id
      ? []
      : await listModels(provider, input.fetchImpl, input.signal).catch(
          () => [],
        );
  const config = resolveAiExternalSubtitleConfig(settings, models, apiKey);
  return config && { ...config, sessionId: input.sessionId };
}

const MODEL_RESET = {
  aiExternalSubtitleModel: '',
  aiExternalSubtitleEffort: '',
};

/**
 * What a new provider on the AI tab changes for a following external config:
 * one that follows it cannot keep the old provider's model; a pinned one is
 * left alone.
 */
export function externalSubtitleResetForAiProvider(
  settings: Pick<AiExternalSubtitleSettings, 'aiExternalSubtitleProvider'>,
): Partial<
  Pick<
    AiExternalSubtitleSettings,
    'aiExternalSubtitleModel' | 'aiExternalSubtitleEffort'
  >
> {
  return followsAiTab(settings.aiExternalSubtitleProvider)
    ? { ...MODEL_RESET }
    : {};
}

/** Settings patch for a new external-subtitle translation provider. */
export function aiExternalSubtitleProviderPatch(
  aiExternalSubtitleProvider: string,
) {
  return { aiExternalSubtitleProvider, ...MODEL_RESET };
}

/**
 * Fingerprint of the effective external-subtitle translation setup:
 * provider, model choice, effort choice, base URL and key presence. The
 * background broadcasts it so content scripts drop stale in-flight work and
 * prefetch when the configuration changes; cache keys still add the exact
 * resolved model/effort at request time.
 */
export function externalSubtitleAiSignature(
  settings: AiExternalSubtitleSettings,
  keyConfigured: boolean,
): string {
  const provider = resolveAiExternalSubtitleProvider(settings);
  const modelChoice =
    provider.id === MANUAL_AI_PROVIDER.id
      ? manualExternalSubtitleModelId(settings)
      : settings.aiExternalSubtitleModel.trim();
  return [
    provider.id,
    modelChoice,
    settings.aiExternalSubtitleEffort.trim(),
    provider.chatBaseUrl,
    keyConfigured ? 'key' : 'no-key',
  ].join('|');
}
