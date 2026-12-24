/**
 * AI request configuration shared by features (ticket #34).
 *
 * The model catalog is loaded only while an AI consumer is active. Requests
 * read the current provider/model/effort and API key from storage at call time,
 * so changing Settings does not require holding the key in React state or
 * keeping a stale config object. A missing catalog falls back to a manual
 * model with the provider's chat base URL.
 *
 * Mẫu câu lessons have their own provider and model (#261): their key and
 * catalog are read only when one is asked for.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  createAiSessionId,
  DEFAULT_AI_PROVIDER,
  listModels,
  isAiProviderConfigured,
  loadAiLessonConfig,
  MANUAL_AI_PROVIDER,
  manualAiRequestConfig,
  probeAiLesson,
  resolveAiEffort,
  resolveAiModel,
  resolveAiProvider,
  type AiLessonConfig,
  type AiModel,
  type AiProvider,
} from '@/lib/ai';
import {
  aiKey,
  getRiffStorage,
  INDEX_KEY,
  isAiKeyStorageKey,
} from '@/lib/storage';

import { AI_REQUEST_TIMEOUT_MS } from '../constants';

export type AiRequestConfig = {
  provider: AiProvider;
  model: AiModel;
  effort: string;
  apiKey: string;
};

export type AiConfig = {
  /** Opaque per-panel routing id shared by every AI request. */
  sessionId: string;
  /** Provider label for status copy; defaults to the first preset. */
  providerLabel: string;
  /** Changes when provider/model/effort or an API key changes. */
  revision: number;
  /** Read the current settings and key; null means the AI config is incomplete. */
  getRequestConfig: () => Promise<AiRequestConfig | null>;
  /**
   * Cheap "is AI configured" probe for routing decisions (sentence
   * explanation offer, #236): key presence (or manual Base URL + Model
   * ID) only. It never fetches a catalog and never awaits one, so a
   * routing decision cannot be delayed by the model list and a saved
   * catalog model id still reads as configured while the list is cold.
   */
  probeConfigured: () => Promise<boolean>;
};

export type AiLessonAccess = {
  /** The config of one lesson request; null when lessons are not set up. */
  getLessonConfig: (signal?: AbortSignal) => Promise<AiLessonConfig | null>;
  /** Whether a lesson can be asked for, without fetching a catalog. */
  probeLessonConfigured: () => Promise<{
    configured: boolean;
    providerLabel: string;
  }>;
  /** Changes when a lesson setting, the AI tab's provider or a key changes. */
  lessonRevision: number;
};

const TRANSLATION_FIELDS = [
  'aiProvider',
  'aiModel',
  'aiEffort',
  'aiManualBaseUrl',
] as const;

const LESSON_FIELDS = [
  'aiProvider',
  'aiModel',
  'aiManualBaseUrl',
  'aiLessonProvider',
  'aiLessonModel',
  'aiLessonEffort',
] as const;

/** Whether one index write changed any of these settings. */
function settingsChanged(
  change: { oldValue?: unknown; newValue?: unknown },
  fields: readonly string[],
): boolean {
  const signature = (value: unknown): string | null => {
    const settings = (value as { settings?: Record<string, unknown> } | null)
      ?.settings;
    return settings === undefined
      ? null
      : fields.map((field) => String(settings[field])).join('|');
  };
  const next = signature(change.newValue);
  return next !== null && next !== signature(change.oldValue);
}

export function useAiConfig({
  enabled,
}: {
  enabled: boolean;
}): AiConfig & AiLessonAccess {
  const modelsRef = useRef<AiModel[]>([]);
  const catalogRef = useRef<Promise<void> | null>(null);
  const [sessionId] = useState(createAiSessionId);
  const [providerLabel, setProviderLabel] = useState(
    DEFAULT_AI_PROVIDER.label,
  );
  const [revision, setRevision] = useState(0);
  const [lessonRevision, setLessonRevision] = useState(0);

  useEffect(() => {
    if (!enabled) {
      modelsRef.current = [];
      catalogRef.current = null;
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      AI_REQUEST_TIMEOUT_MS,
    );

    const load = (async () => {
      let provider = DEFAULT_AI_PROVIDER;
      try {
        const index = await getRiffStorage().getIndex();
        provider = resolveAiProvider(index.settings);
        if (!cancelled) {
          setProviderLabel(provider.label);
        }
      } catch {
        // Keep the default preset; the request path reads settings again.
      }

      if (provider.id === MANUAL_AI_PROVIDER.id) {
        modelsRef.current = [];
        return;
      }

      try {
        const models = await listModels(provider, fetch, controller.signal);
        if (!cancelled) {
          modelsRef.current = models;
        }
      } catch {
        if (!cancelled) {
          modelsRef.current = [];
        }
      }
    })();

    catalogRef.current = load;
    void load.finally(() => {
      clearTimeout(timeout);
    });

    return () => {
      cancelled = true;
      clearTimeout(timeout);
      controller.abort();
      catalogRef.current = null;
    };
  }, [enabled, revision]);

  useEffect(() => {
    if (
      typeof chrome === 'undefined' ||
      chrome.storage?.onChanged === undefined
    ) {
      return;
    }

    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName !== 'local') {
        return;
      }
      const keys = Object.keys(changes).filter(isAiKeyStorageKey);
      if (keys.length > 0) {
        setLessonRevision((value) => value + 1);
        // Fixing/replacing the translation key must clear a fatal row queue
        // even when provider/model/effort stay the same. A key only lessons
        // use leaves the rows alone.
        void getRiffStorage()
          .getIndex()
          .then(
            (index) =>
              keys.includes(aiKey(resolveAiProvider(index.settings).id)),
            () => true,
          )
          .then((translationKey) => {
            if (translationKey) setRevision((value) => value + 1);
          });
        return;
      }
      const change = changes[INDEX_KEY];
      if (change === undefined) {
        return;
      }
      if (settingsChanged(change, TRANSLATION_FIELDS)) {
        setRevision((value) => value + 1);
      }
      if (settingsChanged(change, LESSON_FIELDS)) {
        setLessonRevision((value) => value + 1);
      }
    };

    chrome.storage.onChanged.addListener(listener);
    return () => {
      chrome.storage.onChanged.removeListener(listener);
    };
  }, []);

  const probeConfigured = useCallback(async (): Promise<boolean> => {
    try {
      const storage = getRiffStorage();
      const index = await storage.getIndex();
      const provider = resolveAiProvider(index.settings);
      const apiKey = await storage.getAiKey(provider.id);
      return isAiProviderConfigured(
        provider,
        index.settings.aiModel,
        apiKey,
      );
    } catch {
      return false;
    }
  }, []);

  const getRequestConfig = useCallback(async (): Promise<AiRequestConfig | null> => {
    try {
      const storage = getRiffStorage();
      const index = await storage.getIndex();
      const provider = resolveAiProvider(index.settings);
      const apiKey = await storage.getAiKey(provider.id);
      if (provider.requiresKey && apiKey === null) {
        return null;
      }

      if (provider.id === MANUAL_AI_PROVIDER.id) {
        return manualAiRequestConfig(
          provider,
          index.settings.aiModel,
          apiKey,
        );
      }

      // The catalog gives the model's real base URL and effort list. Wait for
      // it so the first request after enabling AI does not drop the effort.
      // Only wait when a request will actually be made.
      const catalog = catalogRef.current;
      if (catalog !== null) {
        await catalog;
      }

      const model = resolveAiModel(
        provider,
        modelsRef.current,
        index.settings.aiModel,
      );
      if (model === null) {
        return null;
      }

      return {
        provider,
        model,
        effort: resolveAiEffort(model, index.settings.aiEffort),
        apiKey: apiKey ?? '',
      };
    } catch {
      return null;
    }
  }, []);

  const getLessonConfig = useCallback(
    async (signal?: AbortSignal) => {
      const storage = getRiffStorage();
      const { settings } = await storage.getIndex();
      return loadAiLessonConfig({
        settings,
        getAiKey: storage.getAiKey,
        fetchImpl: fetch,
        sessionId,
        signal,
      });
    },
    [sessionId],
  );

  const probeLessonConfigured = useCallback(async () => {
    const storage = getRiffStorage();
    const { settings } = await storage.getIndex();
    return probeAiLesson({ settings, getAiKey: storage.getAiKey });
  }, []);

  return useMemo(
    () => ({
      sessionId,
      getRequestConfig,
      probeConfigured,
      providerLabel,
      revision,
      getLessonConfig,
      probeLessonConfigured,
      lessonRevision,
    }),
    [
      getLessonConfig,
      getRequestConfig,
      lessonRevision,
      probeConfigured,
      probeLessonConfigured,
      providerLabel,
      revision,
      sessionId,
    ],
  );
}
