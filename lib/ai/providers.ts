/**
 * Provider presets for the shared AI adapter (issue #32).
 *
 * Adding a provider is data, not a new client: fill in its catalog, chat base
 * URL and optional usage endpoint. Google Gemini is the default preset;
 * OpenCode Go and a learner-configured endpoint remain available.
 */

import type { AiModel, AiProvider, AiStaticModel } from './types';

/** Default provider/model for a new profile. */
export const GEMINI_DEFAULT_MODEL_ID = 'gemini-3.5-flash-lite';
export const DEFAULT_AI_MODEL_ID = GEMINI_DEFAULT_MODEL_ID;
export const DEFAULT_AI_EFFORT = 'low';

/** OpenCode's cheap/fast catalog default, kept when that preset is selected. */
export const OPENCODE_DEFAULT_MODEL_ID = 'deepseek-v4.1-flash';

/** Gemini's OpenAI-compatible chat surface. */
export const GEMINI_CHAT_BASE_URL =
  'https://generativelanguage.googleapis.com/v1beta/openai';
export const GEMINI_MODELS_URL = `${GEMINI_CHAT_BASE_URL}/models`;

/**
 * Curated chat catalog. Gemini's `/v1beta/openai/models` lists every model
 * (TTS, Embeddings, Live, image) without the OpenCode `type` field, so the
 * shared parser would either drop all of them or show non-chat models. Keep
 * only the chat models this product uses; update IDs here when Google renames
 * them.
 */
const GEMINI_STATIC_MODELS: readonly AiStaticModel[] = [
  {
    id: GEMINI_DEFAULT_MODEL_ID,
    name: 'Gemini 3.5 Flash-Lite',
    efforts: ['low', 'medium', 'high'],
    inputPrice: 0.3,
    outputPrice: 2.5,
  },
  {
    id: 'gemini-3.8-flash',
    name: 'Gemini 3.8 Flash',
    efforts: ['low', 'medium', 'high'],
    inputPrice: 1.5,
    outputPrice: 7.5,
  },
  {
    id: 'gemini-4-hydrogen',
    name: 'Gemini 4 Hydrogen',
    efforts: ['low', 'medium', 'high'],
  },
];

/**
 * Google AI Studio / Gemini preset. It speaks the OpenAI-compatible surface,
 * so the shared adapter is reused unchanged; the curated static catalog
 * replaces Gemini's unusable `/models` list. Gemini 3/4 cannot disable
 * thinking, so no `none` effort is offered.
 */
export const GEMINI_PROVIDER: AiProvider = {
  id: 'gemini',
  label: 'Google Gemini',
  defaultModelId: GEMINI_DEFAULT_MODEL_ID,
  lessonModelId: GEMINI_DEFAULT_MODEL_ID,
  modelsUrl: GEMINI_MODELS_URL,
  chatBaseUrl: GEMINI_CHAT_BASE_URL,
  liveTranscription: 'gemini-live',
  tts: 'gemini-native',
  requiresKey: true,
  note: 'Text và âm thanh ghi Luyện đi tới Google Gemini API; key lấy tại aistudio.google.com/api-keys và chỉ lưu trên máy. Free tier có thể dùng dữ liệu để cải thiện sản phẩm; quota tuỳ model/project. Giá Gemini 3.8 Flash tăng từ 01/01/2027 ($1.50 vào / $7.50 ra mỗi 1M token).',
  staticModels: GEMINI_STATIC_MODELS,
};

export const OPENCODE_GO_PROVIDER: AiProvider = {
  id: 'opencode-go',
  label: 'OpenCode Go',
  defaultModelId: OPENCODE_DEFAULT_MODEL_ID,
  modelsUrl: 'https://opencode.ai/inference/go/v1/models',
  chatBaseUrl: 'https://opencode.ai/inference/go/openai/v1',
  usageUrl: 'https://opencode.ai/inference/go/v1/usage',
  sessionHeader: 'x-opencode-session',
  // DeepSeek's native API accepts `none` to disable thinking, but the catalog
  // only advertises low/high/max. Keep the fast off level available in Riff.
  reasoningOffModels: ['deepseek-v4.1-flash', 'deepseek-v4-pro'],
  note: 'Dịch vụ này dành cho traffic coding-agent; dịch nhiều có thể chạm giới hạn.',
  requiresKey: true,
};

/**
 * Learner-configured OpenAI-compatible endpoint (issue #94). The base URL is
 * not a preset value: `resolveAiProvider` fills it from settings, and the
 * catalog/usage endpoints stay absent. The key is optional for local servers.
 */
export const MANUAL_AI_PROVIDER: AiProvider = {
  id: 'manual',
  label: 'Tự cấu hình (OpenAI-compatible)',
  modelsUrl: '',
  chatBaseUrl: '',
  requiresKey: false,
  note:
    'Text chỉ đi tới endpoint bạn cấu hình; key (nếu có) gửi dạng Bearer và chỉ lưu trên máy.',
};

export const AI_PROVIDERS: readonly AiProvider[] = [
  GEMINI_PROVIDER,
  OPENCODE_GO_PROVIDER,
  MANUAL_AI_PROVIDER,
];

/** Map one curated catalog entry to the shared model shape. */
export function staticAiModel(
  provider: AiProvider,
  model: AiStaticModel,
): AiModel {
  return {
    id: model.id,
    name: model.name,
    providerId: provider.id,
    efforts: [...model.efforts],
    baseUrl: provider.chatBaseUrl,
    inputPrice: model.inputPrice ?? null,
    outputPrice: model.outputPrice ?? null,
  };
}

/** Provider selected for a new profile. */
export const DEFAULT_AI_PROVIDER = GEMINI_PROVIDER;
export const DEFAULT_AI_PROVIDER_ID = DEFAULT_AI_PROVIDER.id;

export function getAiProvider(providerId: string): AiProvider | null {
  return AI_PROVIDERS.find((provider) => provider.id === providerId) ?? null;
}

export type AiProviderSettings = {
  aiProvider: string;
  aiManualBaseUrl?: string;
};

/**
 * Resolve the stored provider id, injecting the manual base URL. Unknown ids
 * fall back to the default Gemini preset so a stale profile still has a
 * provider.
 */
export function resolveAiProvider(settings: AiProviderSettings): AiProvider {
  if (settings.aiProvider === MANUAL_AI_PROVIDER.id) {
    return {
      ...MANUAL_AI_PROVIDER,
      chatBaseUrl: settings.aiManualBaseUrl?.trim() ?? '',
    };
  }
  return getAiProvider(settings.aiProvider) ?? GEMINI_PROVIDER;
}

/**
 * Prefer the provider's known cheap/fast default when the catalog still has it;
 * otherwise keep its first chat model so the UI always has a usable value.
 */
export function pickDefaultModel(
  models: readonly AiModel[],
  defaultModelId?: string,
): AiModel | null {
  const preferred =
    defaultModelId === undefined
      ? undefined
      : models.find((model) => model.id === defaultModelId);
  return preferred ?? models[0] ?? null;
}

/**
 * Prefer `low` for translation; otherwise keep the first level that still
 * thinks. `none` is an explicit speed choice, never a silent fallback when a
 * model (e.g. DeepSeek V4 Pro) has no `low`.
 */
export function pickDefaultEffort(model: AiModel | null): string {
  if (model === null || model.efforts.length === 0) {
    return '';
  }
  if (model.efforts.includes(DEFAULT_AI_EFFORT)) {
    return DEFAULT_AI_EFFORT;
  }
  return model.efforts.find((effort) => effort !== 'none') ?? model.efforts[0] ?? '';
}

/**
 * A model ID typed by hand when the catalog is unavailable. It uses the
 * provider's fallback chat URL and sends no effort because capabilities are
 * unknown.
 */
export function manualAiModel(
  provider: AiProvider,
  modelId: string,
): AiModel | null {
  const id = modelId.trim();
  if (id.length === 0) {
    return null;
  }
  return {
    id,
    name: id,
    providerId: provider.id,
    efforts: [],
    baseUrl: provider.chatBaseUrl,
    inputPrice: null,
    outputPrice: null,
  };
}

/**
 * Request config for the manual provider. Unlike the catalog path there is no
 * effort or model lookup: the learner's Model ID and base URL are the config,
 * and the key may be empty for a local server.
 */
export function manualAiRequestConfig(
  provider: AiProvider,
  modelId: string,
  apiKey: string | null,
): {
  provider: AiProvider;
  model: AiModel;
  effort: '';
  apiKey: string;
} | null {
  if (provider.id !== MANUAL_AI_PROVIDER.id) {
    return null;
  }
  const baseUrl = provider.chatBaseUrl.trim();
  const model = manualAiModel({ ...provider, chatBaseUrl: baseUrl }, modelId);
  if (baseUrl.length === 0 || model === null) {
    return null;
  }
  return { provider: { ...provider, chatBaseUrl: baseUrl }, model, effort: '', apiKey: apiKey ?? '' };
}

/**
 * Key-presence configuration rule shared by the panel probe
 * (`useAiConfig`) and the background content-script probe (#236): a
 * manual provider is configured when its Base URL + Model ID resolve,
 * otherwise the preset must not require a key or a non-empty key must
 * exist. Reads no storage and fetches nothing.
 */
export function isAiProviderConfigured(
  provider: AiProvider,
  modelId: string,
  apiKey: string | null,
): boolean {
  if (provider.id === MANUAL_AI_PROVIDER.id) {
    return manualAiRequestConfig(provider, modelId, apiKey) !== null;
  }
  return !provider.requiresKey || (apiKey ?? '').trim().length > 0;
}

/**
 * Resolve the stored model id against the provider catalog, keeping a manual
 * model usable when the catalog is unavailable.
 *
 * An empty saved id follows the provider default. A static catalog is
 * authoritative: an id it does not list (for example a model saved under a
 * different provider) falls back instead of being sent to the wrong host.
 */
export function resolveAiModel(
  provider: AiProvider,
  models: readonly AiModel[],
  modelId: string,
): AiModel | null {
  const id = modelId.trim();
  const catalogModel = models.find((candidate) => candidate.id === id);
  if (catalogModel !== undefined) {
    return catalogModel;
  }
  if (provider.staticModels === undefined) {
    const typedModel = manualAiModel(provider, id);
    if (typedModel !== null) {
      return typedModel;
    }
  } else {
    // The static catalog is authoritative even before `listModels` resolves.
    // Keep the learner's selected curated model instead of silently dropping
    // to the default.
    const staticModel = provider.staticModels.find((model) => model.id === id);
    if (staticModel !== undefined) {
      return staticAiModel(provider, staticModel);
    }
  }
  const fallback = pickDefaultModel(models, provider.defaultModelId);
  return (
    fallback ?? manualAiModel(provider, provider.defaultModelId ?? '')
  );
}

/** Use the stored effort only when the resolved model advertises it. */
export function resolveAiEffort(model: AiModel, effort: string): string {
  return model.efforts.includes(effort) ? effort : '';
}
