/**
 * Provider usage meters for the mobile AI tab (extension parity, ticket #33
 * / Settings → AI). The key is read from storage only for the request and
 * never kept in state or logs; the snapshot lives in memory for the mounted
 * tab. Nothing is fetched for a provider without a usage endpoint (Gemini,
 * manual), without a key, or while the AI tab is closed.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  aiFailureKind,
  getUsage,
  type AiFailureKind,
  type AiProvider,
  type AiUsageSnapshot,
} from '@riff/lib/ai';
import type { RiffStorage } from '@riff/lib/storage';

import { nativeFetch } from '@/platform/native-http';

export const AI_USAGE_TIMEOUT_MS = 15_000;

export type AiUsageStatus = 'idle' | 'loading' | 'ready' | 'error';

export type AiUsageController = {
  usage: AiUsageSnapshot | null;
  status: AiUsageStatus;
  error: AiFailureKind | null;
  /** Run one usage request (also used by the card's retry/refresh button). */
  refresh: () => void;
  /** Drop the snapshot and abort in-flight work (key saved/deleted). */
  reset: () => void;
};

type UsageStorage = Pick<RiffStorage, 'getAiKey'>;

export function useAiUsage(input: {
  provider: AiProvider;
  storage: UsageStorage;
  keyConfigured: boolean;
  /** Called when a stored key turned out to be missing after all. */
  onKeyMissing?: (configured: boolean) => void;
  /** Test seam; production uses nativeFetch. */
  fetchImpl?: typeof fetch;
}): AiUsageController {
  const {
    provider,
    storage,
    keyConfigured,
    onKeyMissing,
    fetchImpl = nativeFetch,
  } = input;
  const [usage, setUsage] = useState<AiUsageSnapshot | null>(null);
  const [status, setStatus] = useState<AiUsageStatus>('idle');
  const [error, setError] = useState<AiFailureKind | null>(null);
  const requestRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);

  const abortActive = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
  }, []);

  const reset = useCallback(() => {
    requestRef.current += 1;
    abortActive();
    setUsage(null);
    setStatus('idle');
    setError(null);
  }, [abortActive]);

  // Switching providers (or leaving the tab unmounts this hook) drops the
  // previous provider's meters and ignores any late response.
  useEffect(() => {
    requestRef.current += 1;
    abortActive();
    setUsage(null);
    setStatus('idle');
    setError(null);
    return () => {
      requestRef.current += 1;
      abortActive();
    };
  }, [abortActive, provider.id, provider.usageUrl]);

  const refresh = useCallback(() => {
    if (provider.usageUrl === undefined) {
      setUsage(null);
      setStatus('ready');
      setError(null);
      return;
    }
    const request = ++requestRef.current;
    abortActive();
    const controller = new AbortController();
    controllerRef.current = controller;
    setStatus('loading');
    setError(null);

    void (async () => {
      let timedOut = false;
      const timeout = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, AI_USAGE_TIMEOUT_MS);
      try {
        const key = await storage.getAiKey(provider.id);
        if (request !== requestRef.current) return;
        if (key === null || key.trim().length === 0) {
          onKeyMissing?.(false);
          setUsage(null);
          setStatus('ready');
          setError('not-configured');
          return;
        }
        const snapshot = await getUsage(
          provider,
          key,
          fetchImpl,
          controller.signal,
        );
        if (request !== requestRef.current) return;
        setUsage(snapshot);
        setStatus('ready');
      } catch (caught) {
        if (request !== requestRef.current) return;
        setUsage(null);
        setStatus('error');
        setError(timedOut ? 'network' : aiFailureKind(caught));
      } finally {
        clearTimeout(timeout);
        if (controllerRef.current === controller) {
          controllerRef.current = null;
        }
      }
    })();
  }, [abortActive, fetchImpl, onKeyMissing, provider, storage]);

  // One automatic check when a key is present for a provider that exposes
  // usage; panel remounts (reopening the AI tab) start fresh, like extension.
  useEffect(() => {
    if (
      provider.usageUrl === undefined ||
      !keyConfigured ||
      status !== 'idle'
    ) {
      return;
    }
    refresh();
  }, [keyConfigured, provider.usageUrl, refresh, status]);

  return { usage, status, error, refresh, reset };
}
