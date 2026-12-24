/** One provider's model list for a settings section. */

import { useCallback, useEffect, useState } from 'react';

import {
  aiFailureKind,
  listModels,
  MANUAL_AI_PROVIDER,
  type AiFailureKind,
  type AiModel,
  type AiProvider,
} from '@/lib/ai';

import { AI_REQUEST_TIMEOUT_MS } from '../constants';

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export type AiCatalog = {
  models: AiModel[];
  status: LoadStatus;
  error: AiFailureKind | null;
  refresh: () => void;
};

type Loaded = {
  provider: AiProvider | null;
  models: AiModel[];
  status: LoadStatus;
  error: AiFailureKind | null;
};

const NOTHING: Loaded = {
  provider: null,
  models: [],
  status: 'idle',
  error: null,
};

/**
 * `provider` must keep its identity between renders. What was loaded for
 * another provider is never reported, not even for the render that switches.
 */
export function useAiCatalog(
  provider: AiProvider,
  enabled: boolean,
): AiCatalog {
  const [loaded, setLoaded] = useState<Loaded>(NOTHING);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    if (provider.id === MANUAL_AI_PROVIDER.id) {
      setLoaded({ provider, models: [], status: 'ready', error: null });
      return;
    }

    let cancelled = false;
    let timedOut = false;
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, AI_REQUEST_TIMEOUT_MS);
    setLoaded((current) => ({
      provider,
      models: current.provider === provider ? current.models : [],
      status: 'loading',
      error: null,
    }));

    void listModels(provider, fetch, controller.signal)
      .then((models) => {
        if (!cancelled) {
          setLoaded({ provider, models, status: 'ready', error: null });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoaded({
            provider,
            models: [],
            status: 'error',
            error: timedOut ? 'network' : aiFailureKind(error),
          });
        }
      })
      .finally(() => {
        clearTimeout(timeout);
      });

    return () => {
      cancelled = true;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [enabled, provider, version]);

  const refresh = useCallback(() => {
    setVersion((current) => current + 1);
  }, []);

  const current = loaded.provider === provider ? loaded : NOTHING;
  return {
    models: current.models,
    status: current.status,
    error: current.error,
    refresh,
  };
}
