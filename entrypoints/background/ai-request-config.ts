/**
 * Background AI request config (#236): the key/model/effort resolution
 * shared by every background-owned AI feature (page subtitle
 * translation, AI gloss, sentence explanation). It is the only place a
 * content-script-initiated request can reach the learner's provider,
 * because the key must never leave the background.
 *
 * The catalog is optional: a manual provider carries its own base URL
 * and model, and a catalog failure falls back to the provider default
 * model instead of blocking the request (prompt/cache behaviour stays
 * with the callers).
 */

import { AI_REQUEST_TIMEOUT_MS } from '@/features/ai/constants';
import {
  aiFailureKind,
  createAiSessionId,
  getAiProvider,
  listModels,
  isAiProviderConfigured,
  MANUAL_AI_PROVIDER,
  manualAiRequestConfig,
  resolveAiEffort,
  resolveAiExternalSubtitleConfig,
  resolveAiExternalSubtitleProvider,
  resolveAiModel,
  resolveAiProvider,
  type AiFailureKind,
  type AiModel,
  type AiProvider,
} from '@/lib/ai';
import { getRiffStorage } from '@/lib/storage';

const CATALOG_TTL_MS = 5 * 60 * 1000;

/** One routing id per service-worker lifetime, shared by every request. */
export const backgroundAiSessionId = createAiSessionId();

let catalog: {
  providerId: string;
  models: AiModel[];
  at: number;
} | null = null;

type CatalogResult = {
  models: AiModel[];
  error: AiFailureKind | null;
};

async function readCatalogResult(provider: AiProvider): Promise<CatalogResult> {
  if (
    catalog !== null &&
    catalog.providerId === provider.id &&
    Date.now() - catalog.at < CATALOG_TTL_MS
  ) {
    return { models: catalog.models, error: null };
  }

  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, AI_REQUEST_TIMEOUT_MS);
  try {
    const models = await listModels(provider, fetch, controller.signal);
    catalog = { providerId: provider.id, models, at: Date.now() };
    return { models, error: null };
  } catch (error) {
    // The catalog is optional; the provider default model still works.
    return {
      models: [],
      error: timedOut || controller.signal.aborted ? 'network' : aiFailureKind(error),
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function readCatalog(provider: AiProvider): Promise<AiModel[]> {
  return (await readCatalogResult(provider)).models;
}

/**
 * Cheap "is AI configured" probe for routing decisions in content
 * scripts (#236): key presence (or manual Base URL + Model ID) only.
 * It never fetches or awaits the model catalog, so deciding whether to
 * offer the explanation card cannot be delayed by the model list.
 */
export async function probeBackgroundAiConfigured(): Promise<boolean> {
  try {
    const storage = getRiffStorage();
    const index = await storage.getIndex();
    const provider = resolveAiProvider(index.settings);
    const apiKey = await storage.getAiKey(provider.id);
    return isAiProviderConfigured(provider, index.settings.aiModel, apiKey);
  } catch {
    return false;
  }
}

export type BackgroundAiConfig = {
  provider: AiProvider;
  model: AiModel;
  effort: string;
  apiKey: string;
};

/** Resolve the key/model/effort once for a single or batch request. */
export async function resolveBackgroundAiConfig(): Promise<BackgroundAiConfig | null> {
  const storage = getRiffStorage();
  const index = await storage.getIndex();
  const provider = resolveAiProvider(index.settings);

  const apiKey = await storage.getAiKey(provider.id);
  if (provider.requiresKey && apiKey === null) {
    return null;
  }

  if (provider.id === MANUAL_AI_PROVIDER.id) {
    return manualAiRequestConfig(provider, index.settings.aiModel, apiKey);
  }

  const models = await readCatalog(provider);
  const model = resolveAiModel(provider, models, index.settings.aiModel);
  if (model === null) {
    return null;
  }

  return {
    provider,
    model,
    effort: resolveAiEffort(model, index.settings.aiEffort),
    apiKey: apiKey ?? '',
  };
}

/**
 * Dedicated external-subtitle Dịch AI config (#288): the external provider's
 * own key and catalog, never the AI tab's translation model or the lesson
 * model. Static catalogs and manual endpoints never fetch.
 */
export async function resolveBackgroundExternalSubtitleAiConfig(): Promise<BackgroundAiConfig | null> {
  const storage = getRiffStorage();
  const index = await storage.getIndex();
  const settings = index.settings;
  const provider = resolveAiExternalSubtitleProvider(settings);
  const apiKey = await storage.getAiKey(provider.id).catch(() => null);
  if (provider.requiresKey && apiKey === null) {
    return null;
  }
  const models =
    provider.id === MANUAL_AI_PROVIDER.id ? [] : await readCatalog(provider);
  const config = resolveAiExternalSubtitleConfig(settings, models, apiKey);
  if (config === null) {
    return null;
  }
  return {
    provider: config.provider,
    model: config.model,
    effort: config.effort,
    apiKey: config.apiKey,
  };
}

/**
 * Model catalog for the popover's Dịch AI settings (#288), loaded lazily only
 * when that settings view asks. Static catalogs and manual endpoints fetch
 * nothing.
 */
export async function loadBackgroundExternalSubtitleAiCatalog(
  providerId: string,
): Promise<CatalogResult> {
  if (providerId === MANUAL_AI_PROVIDER.id) {
    return { models: [], error: null };
  }
  const provider = getAiProvider(providerId);
  if (provider === null) {
    return { models: [], error: 'no-model' };
  }
  return readCatalogResult(provider);
}
