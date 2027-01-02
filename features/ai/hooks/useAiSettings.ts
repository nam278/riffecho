/**
 * Shared AI configuration used by the settings section (ticket #33).
 *
 * Loads the provider/model/effort from `Index.settings`, keeps the API key out
 * of React state (read from storage only when checking usage), and treats the
 * model catalog as best-effort: a catalog failure still lets the learner type
 * a model ID by hand.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  aiFailureKind,
  DEFAULT_AI_EFFORT,
  DEFAULT_AI_MODEL_ID,
  DEFAULT_AI_PROVIDER_ID,
  externalSubtitleResetForAiProvider,
  getAiProvider,
  getUsage,
  lessonResetForAiProvider,
  MANUAL_AI_PROVIDER,
  manualAiModel,
  normalizeManualBaseUrl,
  resolveAiProvider,
  type AiFailureKind,
  type AiModel,
  type AiProvider,
  type AiUsageSnapshot,
} from '@/lib/ai';
import {
  saveManualEndpoint,
  type ManualEndpointSaveResult,
} from '../manual-endpoint';
import { getRiffStorage, INDEX_KEY, type Settings } from '@/lib/storage';

import { AI_REQUEST_TIMEOUT_MS } from '../constants';
import { pickEffortFor, resolveAiSelection } from '../settings-view';
import { useAiCatalog, type LoadStatus } from './useAiCatalog';
import { useAiKeyPresence } from './useAiKeyPresence';

export type AiSettingsController = {
  provider: AiProvider;
  providerId: string;
  /** Provider label for status copy; matches `provider.label`. */
  providerLabel: string;
  /** True for the learner-configured OpenAI-compatible endpoint. */
  isManual: boolean;
  /** Saved manual base URL, empty until the learner grants its origin. */
  manualBaseUrl: string;
  /** Optional provider disclosure/policy line. */
  providerNote: string | null;
  modelId: string;
  effort: string;
  explainLevel: string;
  keyConfigured: boolean;
  keyReadFailed: boolean;
  models: AiModel[];
  modelOptions: AiModel[];
  selectedModel: AiModel | null;
  modelsStatus: LoadStatus;
  modelsError: AiFailureKind | null;
  usage: AiUsageSnapshot | null;
  usageStatus: LoadStatus;
  usageError: AiFailureKind | null;
  selectProvider: (providerId: string) => void;
  chooseModel: (modelId: string) => void;
  chooseEffort: (effort: string) => void;
  chooseExplainLevel: (level: string) => void;
  refreshModels: () => void;
  saveKey: (key: string) => Promise<void>;
  deleteKey: () => Promise<void>;
  saveManualBaseUrl: (raw: string) => Promise<ManualEndpointSaveResult>;
  refreshUsage: () => void;
};

function persist(patch: Partial<Settings>): void {
  void (async () => {
    try {
      await getRiffStorage().updateSettings(patch);
    } catch {
      // The in-memory settings still work for this panel session.
    }
  })();
}

/**
 * Writes only the configs that follow the AI tab provider (Mẫu câu lessons and
 * external-subtitle Dịch AI, #261/#288), after the read: the model resolved for
 * the new provider in the meantime stays, and pinned configs are untouched.
 */
function resetFollowingConfigs(): void {
  void getRiffStorage()
    .getIndex()
    .then(({ settings }) =>
      persist({
        ...lessonResetForAiProvider(settings),
        ...externalSubtitleResetForAiProvider(settings),
      }),
    )
    .catch(() => {
      // Same as `persist`: the panel session still works.
    });
}

export function useAiSettings(): AiSettingsController {
  const [providerId, setProviderId] = useState(DEFAULT_AI_PROVIDER_ID);
  const [modelId, setModelId] = useState(DEFAULT_AI_MODEL_ID);
  const [effort, setEffort] = useState(DEFAULT_AI_EFFORT);
  const [explainLevel, setExplainLevel] = useState('');
  const [manualBaseUrl, setManualBaseUrl] = useState('');
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [usage, setUsage] = useState<AiUsageSnapshot | null>(null);
  const [usageStatus, setUsageStatus] = useState<LoadStatus>('idle');
  const [usageError, setUsageError] = useState<AiFailureKind | null>(null);
  const pickedRef = useRef(false);
  const usageRequestRef = useRef(0);

  const provider = useMemo(
    () =>
      resolveAiProvider({
        aiProvider: providerId,
        aiManualBaseUrl: manualBaseUrl,
      }),
    [manualBaseUrl, providerId],
  );
  const isManual = provider.id === MANUAL_AI_PROVIDER.id;
  const keyPresence = useAiKeyPresence(provider.id, settingsLoaded);
  // Only after the stored provider is read: resolving the saved model against
  // the default provider's catalog would persist that fallback over it.
  const catalog = useAiCatalog(provider, settingsLoaded);
  const { models, status: modelsStatus, error: modelsError } = catalog;

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const index = await getRiffStorage().getIndex();
        if (cancelled) {
          return;
        }
        if (!pickedRef.current) {
          setProviderId(
            getAiProvider(index.settings.aiProvider) === null
              ? DEFAULT_AI_PROVIDER_ID
              : index.settings.aiProvider,
          );
          setModelId(index.settings.aiModel);
          setEffort(index.settings.aiEffort);
          setExplainLevel(index.settings.aiExplainLevel);
          setManualBaseUrl(index.settings.aiManualBaseUrl);
        }
      } catch {
        // Storage unavailable: keep the provider defaults.
      }
      if (!cancelled) {
        setSettingsLoaded(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // The Mẫu câu group, the popup and the side panel save the same endpoint.
  useEffect(() => {
    const events =
      typeof chrome === 'undefined' ? undefined : chrome.storage?.onChanged;
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ) => {
      if (area !== 'local' || !(INDEX_KEY in changes)) return;
      void getRiffStorage()
        .getIndex()
        .then(({ settings }) => setManualBaseUrl(settings.aiManualBaseUrl))
        .catch(() => {
          // Keep what is shown.
        });
    };
    events?.addListener(listener);
    return () => events?.removeListener(listener);
  }, []);

  useEffect(() => {
    if (!settingsLoaded || modelsStatus !== 'ready' || isManual) {
      return;
    }
    const next = resolveAiSelection({
      models,
      modelId,
      effort,
      defaultModelId: provider.defaultModelId,
    });
    if (next.modelId !== modelId) {
      setModelId(next.modelId);
      persist({ aiModel: next.modelId });
    }
    if (next.effort !== effort) {
      setEffort(next.effort);
      persist({ aiEffort: next.effort });
    }
  }, [
    effort,
    isManual,
    modelId,
    models,
    modelsStatus,
    provider.defaultModelId,
    settingsLoaded,
  ]);

  const refreshUsage = useCallback(() => {
    if (
      provider.id === MANUAL_AI_PROVIDER.id ||
      provider.usageUrl === undefined
    ) {
      setUsage(null);
      setUsageStatus('ready');
      setUsageError(null);
      return;
    }
    const request = ++usageRequestRef.current;
    setUsageStatus('loading');
    setUsageError(null);

    void (async () => {
      let timedOut = false;
      const controller = new AbortController();
      const timeout = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, AI_REQUEST_TIMEOUT_MS);
      try {
        const key = await getRiffStorage().getAiKey(provider.id);
        if (request !== usageRequestRef.current) {
          return;
        }
        if (key === null) {
          keyPresence.update({ configured: false });
          setUsage(null);
          setUsageStatus('ready');
          setUsageError('not-configured');
          return;
        }
        const snapshot = await getUsage(
          provider,
          key,
          fetch,
          controller.signal,
        );
        if (request !== usageRequestRef.current) {
          return;
        }
        setUsage(snapshot);
        setUsageStatus('ready');
      } catch (error) {
        if (request !== usageRequestRef.current) {
          return;
        }
        setUsage(null);
        setUsageStatus('error');
        setUsageError(timedOut ? 'network' : aiFailureKind(error));
      } finally {
        clearTimeout(timeout);
      }
    })();
  }, [keyPresence.update, provider]);

  useEffect(() => {
    if (isManual || !settingsLoaded || !keyPresence.configured || usageStatus !== 'idle') {
      return;
    }
    refreshUsage();
  }, [
    isManual,
    keyPresence.configured,
    refreshUsage,
    settingsLoaded,
    usageStatus,
  ]);

  const selectProvider = useCallback((nextProviderId: string) => {
    if (getAiProvider(nextProviderId) === null) {
      return;
    }
    pickedRef.current = true;
    setProviderId(nextProviderId);
    setModelId('');
    setEffort('');
    keyPresence.update({ configured: false, readFailed: false });
    setUsage(null);
    setUsageStatus('idle');
    setUsageError(null);
    persist({
      aiProvider: nextProviderId,
      aiModel: '',
      aiEffort: '',
    });
    resetFollowingConfigs();
  }, [keyPresence.update]);

  const chooseModel = useCallback(
    (nextModelId: string) => {
      const id = nextModelId.trim();
      if (id.length === 0) {
        return;
      }
      pickedRef.current = true;
      const known = models.find((model) => model.id === id) ?? null;
      const nextEffort = pickEffortFor(known, effort);
      setModelId(id);
      setEffort(nextEffort);
      persist({ aiModel: id, aiEffort: nextEffort });
    },
    [effort, models],
  );

  const chooseEffort = useCallback((nextEffort: string) => {
    pickedRef.current = true;
    setEffort(nextEffort);
    persist({ aiEffort: nextEffort });
  }, []);

  const chooseExplainLevel = useCallback((nextLevel: string) => {
    setExplainLevel(nextLevel);
    persist({ aiExplainLevel: nextLevel });
  }, []);

  const saveManualBaseUrl = useCallback(
    async (raw: string): Promise<ManualEndpointSaveResult> => {
      const result = await saveManualEndpoint(raw);
      if (result.ok) {
        if (result.changed) {
          keyPresence.update({ configured: false });
        }
        setManualBaseUrl(result.baseUrl);
      }
      return result;
    },
    [keyPresence.update],
  );

  const saveKey = useCallback(
    async (key: string) => {
      const value = key.trim();
      if (value.length === 0) {
        return;
      }
      await getRiffStorage().setAiKey(provider.id, value);
      keyPresence.update({ configured: true, readFailed: false });
      setUsage(null);
      setUsageStatus('idle');
      setUsageError(null);
    },
    [keyPresence.update, provider.id],
  );

  const deleteKey = useCallback(async () => {
    await getRiffStorage().setAiKey(provider.id, null);
    keyPresence.update({ configured: false, readFailed: false });
    setUsage(null);
    setUsageStatus('idle');
    setUsageError(null);
  }, [keyPresence.update, provider.id]);

  const selectedModel = useMemo(() => {
    if (modelId.trim().length === 0) {
      return null;
    }
    return (
      models.find((model) => model.id === modelId) ??
      manualAiModel(provider, modelId)
    );
  }, [modelId, models, provider]);

  const modelOptions = useMemo(() => {
    if (
      selectedModel === null ||
      models.some((model) => model.id === selectedModel.id)
    ) {
      return models;
    }
    return [...models, selectedModel];
  }, [models, selectedModel]);

  return {
    provider,
    providerId,
    providerLabel: provider.label,
    providerNote: provider.note ?? null,
    modelId,
    effort,
    explainLevel,
    keyConfigured: keyPresence.configured,
    keyReadFailed: keyPresence.readFailed,
    models,
    modelOptions,
    selectedModel,
    modelsStatus,
    modelsError,
    usage,
    usageStatus,
    usageError,
    selectProvider,
    chooseModel,
    chooseEffort,
    chooseExplainLevel,
    refreshModels: catalog.refresh,
    saveKey,
    deleteKey,
    saveManualBaseUrl,
    refreshUsage,
    isManual,
    manualBaseUrl,
  };
}
