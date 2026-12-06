/**
 * Pure selection rules for AI settings: keep a saved model/effort when the
 * catalog still supports it, otherwise fall back to the provider default.
 * Manual model IDs stay selected but clear effort because their capabilities
 * are unknown.
 */

import {
  GEMINI_TTS_MODELS,
  pickDefaultEffort,
  pickDefaultModel,
  type AiModel,
} from '@/lib/ai';

export type AiSelection = {
  modelId: string;
  effort: string;
};

/** Keep a supported effort; otherwise use the model's preferred level. */
export function pickEffortFor(
  model: AiModel | null,
  currentEffort: string,
): string {
  if (model === null || model.efforts.length === 0) {
    return '';
  }
  if (model.efforts.includes(currentEffort)) {
    return currentEffort;
  }
  return pickDefaultEffort(model);
}

export function resolveAiSelection(input: {
  models: readonly AiModel[];
  modelId: string;
  effort: string;
  /** Provider catalog default when no model is saved. */
  defaultModelId?: string;
}): AiSelection {
  const modelId = input.modelId.trim();
  const fallback = pickDefaultModel(input.models, input.defaultModelId);
  if (modelId.length === 0) {
    return {
      modelId: fallback?.id ?? '',
      effort: pickEffortFor(fallback, input.effort),
    };
  }

  const model =
    input.models.find((candidate) => candidate.id === modelId) ?? null;
  // A non-empty catalog is authoritative. A saved id it does not list is
  // stale (for example a model from the previous provider); only an empty
  // catalog keeps a hand-typed model id.
  if (model === null && input.models.length > 0) {
    return {
      modelId: fallback?.id ?? '',
      effort: pickEffortFor(fallback, input.effort),
    };
  }
  return { modelId, effort: pickEffortFor(model, input.effort) };
}

export type AiSettingsView = {
  /** Catalog select, refresh, prices and catalog errors. */
  showCatalog: boolean;
  /** Free-text model ID when the catalog is empty or failed (non-manual). */
  showModelIdInput: boolean;
  /** Provider usage/quota card; only providers with a usage endpoint show it. */
  showUsage: boolean;
  /** Reasoning-effort controls; manual providers never advertise efforts. */
  showEffort: boolean;
  /** Google TTS toggle/voice; only a provider with the capability shows them. */
  showTts: boolean;
};

export function aiSettingsView(input: {
  isManual: boolean;
  /** Only providers with a usage endpoint show the quota/usage card. */
  hasUsage: boolean;
  /** Capability gate from `providerSupportsTts`; never a provider id. */
  supportsTts: boolean;
  modelsStatus: 'idle' | 'loading' | 'ready' | 'error';
  modelCount: number;
  effortCount: number;
}): AiSettingsView {
  if (input.isManual) {
    return {
      showCatalog: false,
      // Manual settings render their own Model ID field; this fallback input
      // belongs to a failed/empty catalog only.
      showModelIdInput: false,
      showUsage: false,
      showEffort: false,
      showTts: input.supportsTts,
    };
  }
  return {
    showCatalog: true,
    showModelIdInput:
      input.modelsStatus === 'error' ||
      (input.modelsStatus === 'ready' && input.modelCount === 0),
    showUsage: input.hasUsage,
    showEffort: input.effortCount > 0,
    showTts: input.supportsTts,
  };
}

export type TtsModelOption = {
  value: string;
  label: string;
  hint: string;
};

/**
 * Settings copy for the two documented TTS models. The catalog entry carries
 * the default marker so the select never hardcodes the model list.
 */
export function ttsModelOptions(): TtsModelOption[] {
  return GEMINI_TTS_MODELS.map((model) => ({
    value: model.id,
    label: model.label,
    hint: model.hint,
  }));
}
