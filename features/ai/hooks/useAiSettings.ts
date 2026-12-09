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
  DEFAULT_GEMINI_TTS_VOICE,
  GEMINI_TTS_MODEL_ID,
  getAiProvider,
  getUsage,
  listModels,
  MANUAL_AI_PROVIDER,
  manualAiModel,
  normalizeManualBaseUrl,
  providerSupportsLiveTranscription,
  resolveAiProvider,
  resolveGeminiTtsModel,
  resolveGeminiTtsVoice,
  type AiFailureKind,
  type AiModel,
  type AiProvider,
  type AiUsageSnapshot,
} from '@/lib/ai';
import {
  DEFAULT_LIVE_TRANSCRIBE_PROVIDER_ID,
  LIVE_TRANSCRIBE_MODEL_ID,
  resolveLiveTranscriptionModel,
  resolveLiveTranscriptionProvider,
  resolveLiveTranscriptionProviderId,
  type LiveTranscribeProviderId,
} from '@/lib/live-transcribe';
import type { ManualEndpointSaveError } from '../copy';
import { getRiffStorage, type Settings } from '@/lib/storage';

import { AI_REQUEST_TIMEOUT_MS } from '../constants';
import { pickEffortFor, resolveAiSelection } from '../settings-view';

type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export type ManualEndpointSaveResult =
  | { ok: true; baseUrl: string }
  | { ok: false; reason: ManualEndpointSaveError };

export type AiSettingsController = {
  provider: AiProvider;
  providerId: string;
  /** Provider label for status copy; matches `provider.label`. */
  providerLabel: string;
  /** True for the learner-configured OpenAI-compatible endpoint. */
  isManual: boolean;
  /** Saved manual base URL, empty until the learner grants its origin. */
  manualBaseUrl: string;
  manualSaveBusy: boolean;
  manualSaveError: ManualEndpointSaveError | null;
  /** Optional provider disclosure/policy line. */
  providerNote: string | null;
  modelId: string;
  effort: string;
  /** v1.30: lookup pronunciation through the provider's native TTS. */
  ttsEnabled: boolean;
  /** v1.30: prebuilt Gemini voice name, resolved to Kore when unknown. */
  ttsVoice: string;
  /** v1.30: native TTS model id, resolved to Flash-Lite when unknown. */
  ttsModel: string;
  /** v1.30: live provider choice; `selected` follows the main provider. */
  liveProviderId: string;
  /** v1.30: live model, resolved to the documented default when stale. */
  liveModelId: string;
  /** v1.33: true opts into Gemini Live; false uses Chrome on-device. */
  preferAi: boolean;
  /** True when the effective live provider has a stored key. */
  liveKeyConfigured: boolean;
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
  setTtsEnabled: (enabled: boolean) => void;
  chooseTtsVoice: (voice: string) => void;
  chooseTtsModel: (modelId: string) => void;
  chooseLiveProvider: (providerId: string) => void;
  chooseLiveModel: (modelId: string) => void;
  setPreferAi: (enabled: boolean) => void;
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

type KeyPresenceState = {
  configured: boolean;
  readFailed: boolean;
};

type KeyPresence = KeyPresenceState & {
  /** Apply a save/delete/usage result without waiting for a new read. */
  update: (patch: Partial<KeyPresenceState>) => void;
};

/**
 * Read one provider's key presence. `enabled` is false before settings load
 * and for an unsupported live provider; the last known value is kept while
 * disabled. A failed read is never presented as a configured key, so the UI
 * cannot claim a key exists when storage could not be read.
 */
function useAiKeyPresence(
  providerId: string,
  enabled: boolean,
): KeyPresence {
  const [state, setState] = useState<KeyPresenceState>({
    configured: false,
    readFailed: false,
  });

  const update = useCallback((patch: Partial<KeyPresenceState>) => {
    setState((current) => ({ ...current, ...patch }));
  }, []);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    let cancelled = false;
    update({ readFailed: false });

    void (async () => {
      try {
        const key = await getRiffStorage().getAiKey(providerId);
        if (!cancelled) {
          update({ configured: key !== null, readFailed: false });
        }
      } catch {
        if (!cancelled) {
          update({ configured: false, readFailed: true });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled, providerId, update]);

  return { ...state, update };
}

export function useAiSettings(): AiSettingsController {
  const [providerId, setProviderId] = useState(DEFAULT_AI_PROVIDER_ID);
  const [modelId, setModelId] = useState(DEFAULT_AI_MODEL_ID);
  const [effort, setEffort] = useState(DEFAULT_AI_EFFORT);
  const [ttsEnabled, setTtsEnabledState] = useState(false);
  const [ttsVoice, setTtsVoice] = useState<string>(DEFAULT_GEMINI_TTS_VOICE);
  const [ttsModel, setTtsModel] = useState<string>(GEMINI_TTS_MODEL_ID);
  const [liveProviderId, setLiveProviderId] =
    useState<LiveTranscribeProviderId>(DEFAULT_LIVE_TRANSCRIBE_PROVIDER_ID);
  const [liveModelId, setLiveModelId] =
    useState<string>(LIVE_TRANSCRIBE_MODEL_ID);
  const [preferAi, setPreferAiState] = useState(false);
  const [manualBaseUrl, setManualBaseUrl] = useState('');
  const [manualSaveBusy, setManualSaveBusy] = useState(false);
  const [manualSaveError, setManualSaveError] =
    useState<ManualEndpointSaveError | null>(null);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [models, setModels] = useState<AiModel[]>([]);
  const [modelsStatus, setModelsStatus] = useState<LoadStatus>('idle');
  const [modelsError, setModelsError] = useState<AiFailureKind | null>(null);
  const [modelsVersion, setModelsVersion] = useState(0);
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
  const liveProvider = useMemo(
    () =>
      resolveLiveTranscriptionProvider({
        aiProvider: providerId,
        aiManualBaseUrl: manualBaseUrl,
        aiLiveProvider: liveProviderId,
      }),
    [liveProviderId, manualBaseUrl, providerId],
  );
  const liveProviderSupports =
    providerSupportsLiveTranscription(liveProvider);
  const keyPresence = useAiKeyPresence(provider.id, settingsLoaded);
  const liveKeyPresence = useAiKeyPresence(
    liveProvider.id,
    settingsLoaded && liveProviderSupports,
  );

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
          setTtsEnabledState(index.settings.aiTtsEnabled);
          setTtsVoice(resolveGeminiTtsVoice(index.settings.aiTtsVoice));
          setTtsModel(resolveGeminiTtsModel(index.settings.aiTtsModel));
          setLiveProviderId(
            resolveLiveTranscriptionProviderId(
              index.settings.aiLiveProvider,
            ),
          );
          setLiveModelId(
            resolveLiveTranscriptionModel(index.settings.aiLiveModel),
          );
          setPreferAiState(index.settings.aiLivePreferAi);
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

  useEffect(() => {
    if (isManual) {
      setModels([]);
      setModelsStatus('ready');
      setModelsError(null);
      return;
    }

    let cancelled = false;
    let timedOut = false;
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, AI_REQUEST_TIMEOUT_MS);
    setModelsStatus('loading');
    setModelsError(null);

    void listModels(provider, fetch, controller.signal)
      .then((next) => {
        if (cancelled) {
          return;
        }
        setModels(next);
        setModelsStatus('ready');
      })
      .catch((error: unknown) => {
        if (cancelled) {
          return;
        }
        setModelsStatus('error');
        setModelsError(timedOut ? 'network' : aiFailureKind(error));
      })
      .finally(() => {
        clearTimeout(timeout);
      });

    return () => {
      cancelled = true;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [isManual, provider, modelsVersion]);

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
    setModels([]);
    setModelsStatus('idle');
    setModelsError(null);
    keyPresence.update({ configured: false, readFailed: false });
    setUsage(null);
    setUsageStatus('idle');
    setUsageError(null);
    persist({
      aiProvider: nextProviderId,
      aiModel: '',
      aiEffort: '',
    });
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
    setEffort(nextEffort);
    persist({ aiEffort: nextEffort });
  }, []);

  const setTtsEnabled = useCallback((enabled: boolean) => {
    pickedRef.current = true;
    setTtsEnabledState(enabled);
    persist({ aiTtsEnabled: enabled });
  }, []);

  const chooseTtsVoice = useCallback((voice: string) => {
    pickedRef.current = true;
    const next = resolveGeminiTtsVoice(voice);
    setTtsVoice(next);
    persist({ aiTtsVoice: next });
  }, []);

  const chooseTtsModel = useCallback((modelId: string) => {
    pickedRef.current = true;
    const next = resolveGeminiTtsModel(modelId);
    setTtsModel(next);
    persist({ aiTtsModel: next });
  }, []);

  const chooseLiveProvider = useCallback((nextProviderId: string) => {
    pickedRef.current = true;
    const next = resolveLiveTranscriptionProviderId(nextProviderId);
    setLiveProviderId(next);
    persist({ aiLiveProvider: next });
  }, []);

  const chooseLiveModel = useCallback((nextModelId: string) => {
    pickedRef.current = true;
    const next = resolveLiveTranscriptionModel(nextModelId);
    setLiveModelId(next);
    persist({ aiLiveModel: next });
  }, []);

  const setPreferAi = useCallback((enabled: boolean) => {
    pickedRef.current = true;
    setPreferAiState(enabled);
    persist({ aiLivePreferAi: enabled });
  }, []);

  const saveManualBaseUrl = useCallback(
    async (raw: string): Promise<ManualEndpointSaveResult> => {
      const normalized = normalizeManualBaseUrl(raw);
      if (!normalized.ok) {
        setManualSaveError(normalized.reason);
        return normalized;
      }

      setManualSaveBusy(true);
      setManualSaveError(null);
      try {
        const granted = await chrome.permissions.request({
          origins: [normalized.endpoint.permissionPattern],
        });
        if (!granted) {
          setManualSaveError('permission');
          return { ok: false, reason: 'permission' };
        }

        const storage = getRiffStorage();
        // Compare against storage, not this hook's state: the popup and the
        // side panel can both be mounted, and the other surface may have
        // saved a newer endpoint.
        const index = await storage.getIndex();
        const changed =
          index.settings.aiManualBaseUrl !== normalized.endpoint.baseUrl;
        if (changed) {
          // Remove the old credential before exposing the new host. If the
          // settings write then fails the key is gone, but a concurrent
          // reader can never pair the new URL with the old key.
          await storage.setAiKey(MANUAL_AI_PROVIDER.id, null);
        }
        await storage.updateSettings({
          aiManualBaseUrl: normalized.endpoint.baseUrl,
        });
        if (changed) {
          keyPresence.update({ configured: false });
        }
        setManualBaseUrl(normalized.endpoint.baseUrl);
        return { ok: true, baseUrl: normalized.endpoint.baseUrl };
      } catch {
        setManualSaveError('failed');
        return { ok: false, reason: 'failed' };
      } finally {
        setManualSaveBusy(false);
      }
    },
    [keyPresence.update],
  );

  const refreshModels = useCallback(() => {
    setModelsVersion((version) => version + 1);
  }, []);

  const saveKey = useCallback(
    async (key: string) => {
      const value = key.trim();
      if (value.length === 0) {
        return;
      }
      await getRiffStorage().setAiKey(provider.id, value);
      keyPresence.update({ configured: true, readFailed: false });
      if (liveProvider.id === provider.id) {
        liveKeyPresence.update({ configured: true, readFailed: false });
      }
      setUsage(null);
      setUsageStatus('idle');
      setUsageError(null);
    },
    [keyPresence.update, liveKeyPresence.update, liveProvider.id, provider.id],
  );

  const deleteKey = useCallback(async () => {
    await getRiffStorage().setAiKey(provider.id, null);
    keyPresence.update({ configured: false, readFailed: false });
    if (liveProvider.id === provider.id) {
      liveKeyPresence.update({ configured: false, readFailed: false });
    }
    setUsage(null);
    setUsageStatus('idle');
    setUsageError(null);
  }, [
    keyPresence.update,
    liveKeyPresence.update,
    liveProvider.id,
    provider.id,
  ]);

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
    ttsEnabled,
    ttsVoice,
    ttsModel,
    liveProviderId,
    liveModelId,
    preferAi,
    liveKeyConfigured: liveKeyPresence.configured,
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
    setTtsEnabled,
    chooseTtsVoice,
    chooseTtsModel,
    chooseLiveProvider,
    chooseLiveModel,
    setPreferAi,
    refreshModels,
    saveKey,
    deleteKey,
    saveManualBaseUrl,
    refreshUsage,
    isManual,
    manualBaseUrl,
    manualSaveBusy,
    manualSaveError,
  };
}
