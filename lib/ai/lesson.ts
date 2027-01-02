/**
 * Which provider, model and thinking level write Mẫu câu lessons (#261). A
 * lesson chooses its own: an empty provider follows the AI tab, and an empty
 * model or level means the lesson provider's suggestion, never the translation
 * model. The key is the provider's one key; nothing here stores it.
 */
import {
  createAiFeatureConfig,
  resetAiFeatureForAiProvider,
  resolveAiFeatureManualModelId,
  resolveAiFeatureProvider,
  type AiFeatureConfig,
} from './feature-config';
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

export type AiLessonConfig = AiFeatureConfig;

export function resolveAiLessonProvider(
  settings: Pick<
    AiLessonSettings,
    'aiProvider' | 'aiManualBaseUrl' | 'aiLessonProvider'
  >,
): AiProvider {
  return resolveAiFeatureProvider({
    aiProvider: settings.aiProvider,
    aiManualBaseUrl: settings.aiManualBaseUrl,
    providerChoice: settings.aiLessonProvider,
  });
}

const manualLessonModelId = (settings: AiLessonSettings): string =>
  resolveAiFeatureManualModelId({
    aiProvider: settings.aiProvider,
    savedModelId: settings.aiLessonModel,
    tabModelId: settings.aiModel,
    trimTabModel: false,
  });

/** `high` when the model has it, else its highest level that still thinks. */
function defaultLessonEffort(model: AiModel): string {
  if (model.efforts.includes('high')) return 'high';
  // Catalogs list levels from lowest to highest.
  return model.efforts.filter((effort) => effort !== 'none').at(-1) ?? '';
}

const lesson = createAiFeatureConfig<AiLessonSettings>({
  providerChoice: (settings) => settings.aiLessonProvider,
  manualModelId: manualLessonModelId,
  modelChoice: (settings) => settings.aiLessonModel,
  effortChoice: (settings) => settings.aiLessonEffort,
  suggestedModelId: (provider) => provider.lessonModelId ?? '',
  defaultEffort: defaultLessonEffort,
});

/**
 * The model and level a lesson would use, given the lesson provider's catalog.
 * Needs no key, so settings can show it.
 */
export function resolveAiLessonSelection(
  settings: AiLessonSettings,
  models: readonly AiModel[],
): { model: AiModel; effort: string } | null {
  return lesson.resolveSelection(settings, models);
}

/** Judged for the lesson provider. Reads no storage and fetches nothing. */
export function isAiLessonConfigured(
  settings: AiLessonSettings,
  apiKey: string | null,
): boolean {
  return lesson.isConfigured(settings, apiKey);
}

export function resolveAiLessonConfig(
  settings: AiLessonSettings,
  models: readonly AiModel[],
  apiKey: string | null,
): AiLessonConfig | null {
  return lesson.resolveConfig(settings, models, apiKey);
}

/** Whether lessons can be asked for, and of whom, without a catalog. */
export async function probeAiLesson(input: {
  settings: AiLessonSettings;
  getAiKey: (providerId: string) => Promise<string | null>;
}): Promise<{ configured: boolean; providerLabel: string }> {
  return lesson.probe(input);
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
  return lesson.load(input);
}

const MODEL_RESET = { aiLessonModel: '', aiLessonEffort: '' };

/**
 * What a new provider on the AI tab changes for lessons: one that follows it
 * cannot keep the old provider's model; a pinned one is left alone.
 */
export function lessonResetForAiProvider(
  settings: Pick<AiLessonSettings, 'aiLessonProvider'>,
): Partial<Pick<AiLessonSettings, 'aiLessonModel' | 'aiLessonEffort'>> {
  return resetAiFeatureForAiProvider(settings.aiLessonProvider, MODEL_RESET);
}

/** Settings patch for a new lesson provider. */
export function aiLessonProviderPatch(aiLessonProvider: string) {
  return { aiLessonProvider, ...MODEL_RESET };
}
