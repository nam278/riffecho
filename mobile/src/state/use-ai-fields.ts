/**
 * What the AI fields of Settings read, for the AI tab and the Mẫu câu group:
 * whether a provider has a key, and its models.
 */
import { useCallback, useEffect, useState } from 'react';

import {
  aiFailureKind,
  listModels,
  MANUAL_AI_PROVIDER,
  type AiFailureKind,
  type AiModel,
  type AiProvider,
} from '@riff/lib/ai';
import type { RiffStorage } from '@riff/lib/storage';

import { nativeFetch } from '@/platform/native-http';

/**
 * One provider's key presence. A failed read is never presented as a
 * configured key (extension rule).
 */
export function useKeyPresence(storage: RiffStorage, providerId: string) {
  const [state, setState] = useState<{
    providerId: string;
    configured: boolean;
    readFailed: boolean;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setState(null);
    void storage
      .getAiKey(providerId)
      .then((key) => ({
        configured: key !== null && key.trim().length > 0,
        readFailed: false,
      }))
      .catch(() => ({ configured: false, readFailed: true }))
      .then((read) => {
        if (!cancelled) setState({ providerId, ...read });
      });
    return () => {
      cancelled = true;
    };
  }, [providerId, storage]);

  /** Apply a save or a delete without waiting for a new read. */
  const update = useCallback(
    (configured: boolean) =>
      setState({ providerId, configured, readFailed: false }),
    [providerId],
  );

  const current = state?.providerId === providerId ? state : null;
  return {
    /** False until this provider's key has been read. */
    known: current !== null,
    configured: current?.configured ?? false,
    readFailed: current?.readFailed ?? false,
    update,
  };
}

export type CatalogStatus = 'idle' | 'loading' | 'ready' | 'error';

/**
 * The model list of one provider (static for Gemini, fetched otherwise; a
 * manual endpoint has none). What was loaded for another provider is never
 * reported.
 */
export function useModelCatalog(provider: AiProvider) {
  const [loaded, setLoaded] = useState<{
    providerId: string;
    models: AiModel[];
    status: CatalogStatus;
    error: AiFailureKind | null;
  }>({ providerId: '', models: [], status: 'idle', error: null });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const providerId = provider.id;
    if (providerId === MANUAL_AI_PROVIDER.id) {
      setLoaded({ providerId, models: [], status: 'idle', error: null });
      return;
    }
    let cancelled = false;
    setLoaded({ providerId, models: [], status: 'loading', error: null });
    void listModels(provider, nativeFetch)
      .then((models) => {
        if (!cancelled) {
          setLoaded({ providerId, models, status: 'ready', error: null });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoaded({
            providerId,
            models: [],
            status: 'error',
            error: aiFailureKind(error),
          });
        }
      });
    return () => {
      cancelled = true;
    };
    // A catalog belongs to the provider, not to the object holding it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider.id, version]);

  const refresh = useCallback(() => setVersion((n) => n + 1), []);
  const current = loaded.providerId === provider.id;
  return {
    models: current ? loaded.models : [],
    status: current ? loaded.status : ('idle' as const),
    error: current ? loaded.error : null,
    refresh,
  };
}
