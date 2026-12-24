/**
 * Settings → Luyện tập → Mẫu câu (#261): which provider, model and thinking
 * level write lessons. It follows the stored settings, so a change on the AI
 * tab or in another window shows here.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  aiLessonProviderPatch,
  getAiProvider,
  MANUAL_AI_PROVIDER,
  resolveAiLessonProvider,
  resolveAiLessonSelection,
  type AiModel,
} from '@/lib/ai';
import { getRiffStorage, INDEX_KEY, type Settings } from '@/lib/storage';

import { saveManualEndpoint } from '../manual-endpoint';
import { useAiCatalog } from './useAiCatalog';
import { useAiKeyPresence } from './useAiKeyPresence';

export function useAiLessonSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    let cancelled = false;
    const read = async () => {
      try {
        const index = await getRiffStorage().getIndex();
        if (!cancelled) setSettings(index.settings);
      } catch {
        // Storage unavailable: the fields stay as they are.
      }
    };
    void read();

    const events =
      typeof chrome === 'undefined' ? undefined : chrome.storage?.onChanged;
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ) => {
      if (area === 'local' && INDEX_KEY in changes) void read();
    };
    events?.addListener(listener);
    return () => {
      cancelled = true;
      events?.removeListener(listener);
    };
  }, []);

  const lessonProvider = settings?.aiLessonProvider ?? '';
  const aiProvider = settings?.aiProvider ?? '';
  const baseUrl = settings?.aiManualBaseUrl ?? '';
  const provider = useMemo(
    () =>
      resolveAiLessonProvider({
        aiProvider,
        aiLessonProvider: lessonProvider,
        aiManualBaseUrl: baseUrl,
      }),
    [aiProvider, baseUrl, lessonProvider],
  );
  const loaded = settings !== null;
  const isManual = provider.id === MANUAL_AI_PROVIDER.id;
  const keys = useAiKeyPresence(provider.id, loaded);
  const catalog = useAiCatalog(provider, loaded);

  // A failed catalog still resolves the stored or suggested model id.
  const selection =
    settings !== null &&
    (catalog.status === 'ready' || catalog.status === 'error')
      ? resolveAiLessonSelection(settings, catalog.models)
      : null;
  const model: AiModel | null = selection?.model ?? null;
  const options =
    model === null || catalog.models.some((entry) => entry.id === model.id)
      ? catalog.models
      : [...catalog.models, model];

  const write = useCallback((patch: Partial<Settings>) => {
    setSettings((current) => current && { ...current, ...patch });
    void getRiffStorage()
      .updateSettings(patch)
      .catch(() => {
        // The choice still shows for this panel session.
      });
  }, []);

  const saveKey = useCallback(
    async (key: string) => {
      const value = key.trim();
      if (value.length === 0) return;
      await getRiffStorage().setAiKey(provider.id, value);
      keys.update({ configured: true, readFailed: false });
    },
    [keys.update, provider.id],
  );

  return {
    loaded,
    provider,
    isManual,
    needsBaseUrl: isManual && baseUrl.length === 0,
    /** The endpoint of the OpenAI-compatible provider, shared with the AI tab. */
    baseUrl,
    /** The stored settings say what was saved, and the key that went with it. */
    saveBaseUrl: saveManualEndpoint,
    /** '' follows the AI tab. */
    chosenProvider: getAiProvider(lessonProvider) ? lessonProvider : '',
    keys,
    catalog,
    model,
    options,
    effort: selection?.effort ?? '',
    /** What the endpoint's own Model ID field holds. */
    ownModelId: settings?.aiLessonModel ?? '',
    sharesTabModel: aiProvider === MANUAL_AI_PROVIDER.id,
    selectProvider: (id: string) => write(aiLessonProviderPatch(id)),
    chooseModel: (id: string) =>
      write({ aiLessonModel: id.trim(), aiLessonEffort: '' }),
    chooseEffort: (effort: string) => write({ aiLessonEffort: effort }),
    saveKey,
  };
}
