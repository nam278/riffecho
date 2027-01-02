/**
 * Which provider, model and thinking level translate external subtitles
 * (#288). Mirrors Mẫu câu lessons (`lib/ai/lesson.ts`): an empty provider
 * follows the AI tab, an empty model or level means the provider's suggestion
 * or the model's default, never the AI tab's translation model. The key is the
 * provider's existing key; nothing here stores it.
 */
import {
  createAiFeatureConfig,
  resetAiFeatureForAiProvider,
  resolveAiFeatureManualModelId,
  resolveAiFeatureProvider,
  type AiFeatureConfig,
} from './feature-config';
import { MANUAL_AI_PROVIDER, pickDefaultEffort } from './providers';
import type { AiModel, AiProvider } from './types';

export type AiExternalSubtitleSettings = {
  aiProvider: string;
  aiModel: string;
  aiManualBaseUrl: string;
  /** '' or an unknown id = the AI tab's provider. */
  aiExternalSubtitleProvider: string;
  aiExternalSubtitleModel: string;
  aiExternalSubtitleEffort: string;
};

export type AiExternalSubtitleConfig = AiFeatureConfig;

export function resolveAiExternalSubtitleProvider(
  settings: Pick<
    AiExternalSubtitleSettings,
    'aiProvider' | 'aiManualBaseUrl' | 'aiExternalSubtitleProvider'
  >,
): AiProvider {
  return resolveAiFeatureProvider({
    aiProvider: settings.aiProvider,
    aiManualBaseUrl: settings.aiManualBaseUrl,
    providerChoice: settings.aiExternalSubtitleProvider,
  });
}

/**
 * The endpoint's own Model ID, else the AI tab's one while that tab is on the
 * endpoint too: on any other provider `aiModel` names that provider's model.
 */
function manualExternalSubtitleModelId(
  settings: AiExternalSubtitleSettings,
): string {
  return resolveAiFeatureManualModelId({
    aiProvider: settings.aiProvider,
    savedModelId: settings.aiExternalSubtitleModel,
    tabModelId: settings.aiModel,
    trimTabModel: true,
  });
}

const externalSubtitleTranslation = createAiFeatureConfig<AiExternalSubtitleSettings>({
  providerChoice: (settings) => settings.aiExternalSubtitleProvider,
  manualModelId: manualExternalSubtitleModelId,
  modelChoice: (settings) => settings.aiExternalSubtitleModel,
  effortChoice: (settings) => settings.aiExternalSubtitleEffort.trim(),
  suggestedModelId: (provider) => provider.defaultModelId ?? '',
  // Translation prefers `low`; an empty effort must match the translation default.
  defaultEffort: pickDefaultEffort,
});

/**
 * The model and level external-subtitle translation would use, given the
 * provider catalog. Needs no key, so settings can show it.
 */
export function resolveAiExternalSubtitleSelection(
  settings: AiExternalSubtitleSettings,
  models: readonly AiModel[],
): { model: AiModel; effort: string } | null {
  return externalSubtitleTranslation.resolveSelection(settings, models);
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
  return externalSubtitleTranslation.isConfigured(settings, apiKey);
}

export function resolveAiExternalSubtitleConfig(
  settings: AiExternalSubtitleSettings,
  models: readonly AiModel[],
  apiKey: string | null,
): AiExternalSubtitleConfig | null {
  return externalSubtitleTranslation.resolveConfig(settings, models, apiKey);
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
  return resetAiFeatureForAiProvider(
    settings.aiExternalSubtitleProvider,
    MODEL_RESET,
  );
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
