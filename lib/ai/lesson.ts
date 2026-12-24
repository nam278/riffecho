/**
 * Which provider, model and thinking level write Mẫu câu lessons (#261). A
 * lesson chooses its own: an empty provider follows the AI tab, and an empty
 * model or level means the lesson provider's suggestion, never the translation
 * model. The key is the provider's one key; nothing here stores it.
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

export type AiLessonSettings = {
  aiProvider: string;
  aiModel: string;
  aiManualBaseUrl: string;
  /** '' or an unknown id = the AI tab's provider. */
  aiLessonProvider: string;
  aiLessonModel: string;
  aiLessonEffort: string;
};

export type AiLessonConfig = {
  provider: AiProvider;
  /** For the disclosure line and the saved lesson's label. */
  providerLabel: string;
  model: AiModel;
  effort: string;
  apiKey: string;
  sessionId?: string;
};

const followsAiTab = (lessonProvider: string) =>
  getAiProvider(lessonProvider) === null;

export function resolveAiLessonProvider(
  settings: Pick<
    AiLessonSettings,
    'aiProvider' | 'aiManualBaseUrl' | 'aiLessonProvider'
  >,
): AiProvider {
  return resolveAiProvider({
    aiProvider: followsAiTab(settings.aiLessonProvider)
      ? settings.aiProvider
      : settings.aiLessonProvider,
    aiManualBaseUrl: settings.aiManualBaseUrl,
  });
}

/**
 * The endpoint's own Model ID, else the AI tab's one while that tab is on the
 * endpoint too: on any other provider `aiModel` names that provider's model.
 */
function manualLessonModelId(settings: AiLessonSettings): string {
  return (
    settings.aiLessonModel.trim() ||
    (settings.aiProvider === MANUAL_AI_PROVIDER.id ? settings.aiModel : '')
  );
}

/** `high` when the model has it, else its highest level that still thinks. */
function defaultLessonEffort(model: AiModel): string {
  if (model.efforts.includes('high')) return 'high';
  // Catalogs list levels from lowest to highest.
  return model.efforts.filter((effort) => effort !== 'none').at(-1) ?? '';
}

/**
 * The model and level a lesson would use, given the lesson provider's catalog.
 * Needs no key, so settings can show it.
 */
export function resolveAiLessonSelection(
  settings: AiLessonSettings,
  models: readonly AiModel[],
): { model: AiModel; effort: string } | null {
  const provider = resolveAiLessonProvider(settings);
  if (provider.id === MANUAL_AI_PROVIDER.id) {
    const manual = manualAiRequestConfig(
      provider,
      manualLessonModelId(settings),
      null,
    );
    return manual && { model: manual.model, effort: '' };
  }
  const wanted = settings.aiLessonModel.trim();
  // A curated catalog is complete: an id it lacks falls back to the suggestion.
  const usable =
    provider.staticModels === undefined ||
    provider.staticModels.some((model) => model.id === wanted);
  const model = resolveAiModel(
    provider,
    models,
    wanted && usable ? wanted : (provider.lessonModelId ?? ''),
  );
  if (model === null) return null;
  const stored = settings.aiLessonEffort;
  return {
    model,
    effort: model.efforts.includes(stored)
      ? stored
      : defaultLessonEffort(model),
  };
}

/** Judged for the lesson provider. Reads no storage and fetches nothing. */
export function isAiLessonConfigured(
  settings: AiLessonSettings,
  apiKey: string | null,
): boolean {
  return isAiProviderConfigured(
    resolveAiLessonProvider(settings),
    manualLessonModelId(settings),
    apiKey,
  );
}

export function resolveAiLessonConfig(
  settings: AiLessonSettings,
  models: readonly AiModel[],
  apiKey: string | null,
): AiLessonConfig | null {
  if (!isAiLessonConfigured(settings, apiKey)) return null;
  const selection = resolveAiLessonSelection(settings, models);
  if (selection === null) return null;
  const provider = resolveAiLessonProvider(settings);
  return {
    provider,
    providerLabel: provider.label,
    ...selection,
    apiKey: apiKey ?? '',
  };
}

/** Whether lessons can be asked for, and of whom, without a catalog. */
export async function probeAiLesson(input: {
  settings: AiLessonSettings;
  getAiKey: (providerId: string) => Promise<string | null>;
}): Promise<{ configured: boolean; providerLabel: string }> {
  const provider = resolveAiLessonProvider(input.settings);
  const apiKey = await input.getAiKey(provider.id).catch(() => null);
  return {
    configured: isAiLessonConfigured(input.settings, apiKey),
    providerLabel: provider.label,
  };
}

/**
 * Both apps' way to the config of one lesson request: reads the lesson
 * provider's key, then loads its catalog. Null when it is not set up.
 */
export async function loadAiLessonConfig(input: {
  settings: AiLessonSettings;
  getAiKey: (providerId: string) => Promise<string | null>;
  fetchImpl: AiFetch;
  sessionId?: string;
  signal?: AbortSignal;
}): Promise<AiLessonConfig | null> {
  const { settings } = input;
  const provider = resolveAiLessonProvider(settings);
  const apiKey = await input.getAiKey(provider.id).catch(() => null);
  if (!isAiLessonConfigured(settings, apiKey)) return null;
  const models =
    provider.id === MANUAL_AI_PROVIDER.id
      ? []
      : await listModels(provider, input.fetchImpl, input.signal).catch(
          () => [],
        );
  const config = resolveAiLessonConfig(settings, models, apiKey);
  return config && { ...config, sessionId: input.sessionId };
}

const MODEL_RESET = { aiLessonModel: '', aiLessonEffort: '' };

/**
 * What a new provider on the AI tab changes for lessons: one that follows it
 * cannot keep the old provider's model; a pinned one is left alone.
 */
export function lessonResetForAiProvider(
  settings: Pick<AiLessonSettings, 'aiLessonProvider'>,
): Partial<Pick<AiLessonSettings, 'aiLessonModel' | 'aiLessonEffort'>> {
  return followsAiTab(settings.aiLessonProvider) ? { ...MODEL_RESET } : {};
}

/** Settings patch for a new lesson provider. */
export function aiLessonProviderPatch(aiLessonProvider: string) {
  return { aiLessonProvider, ...MODEL_RESET };
}
