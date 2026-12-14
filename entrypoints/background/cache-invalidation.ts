/**
 * Which in-memory AI caches a chrome.storage change must drop.
 *
 * The panel owns the clear action, but this service worker keeps its
 * own session LRUs (translations) and explanation answers. A removed
 * persistent document therefore has to invalidate the matching
 * in-memory copy here too, or a cleared answer could still be served
 * by this worker until it restarts.
 */
import { isAiAnswerKey, isAiTranslationKey } from '@/lib/storage';

export type StorageChanges = Record<
  string,
  { oldValue?: unknown; newValue?: unknown }
>;

export function aiCacheInvalidation(changes: StorageChanges): {
  translations: boolean;
  answers: boolean;
} {
  const removedKeys = Object.entries(changes)
    .filter(([, change]) => change.newValue === undefined)
    .map(([key]) => key);
  return {
    translations: removedKeys.some(isAiTranslationKey),
    answers: removedKeys.some(isAiAnswerKey),
  };
}
