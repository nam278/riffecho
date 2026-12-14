/**
 * Persistent AI translation cache seam for mobile (#182): the shared
 * `lib/storage` layer owns validation and the TTL/LRU caps (90 days on
 * mobile via `RiffStorageOptions.limits`); this module merges a
 * video's document into the app-session cache (`ai-translation.ts`)
 * and writes new entries back. Loads happen once per video per cache
 * generation; a clear (Settings → AI) resets both layers so stale
 * session entries cannot resurrect cleared rows.
 */
import type { RiffStorage } from '@riff/lib/storage';

import {
  resetAiTranslationSessionCache,
  writeAiTranslationCache,
} from '@/state/ai-translation';

const loadedVideos = new Set<string>();
let generation = 0;

export function resetAiTranslationCacheMemory(): void {
  generation += 1;
  loadedVideos.clear();
  resetAiTranslationSessionCache();
}

/**
 * Merge one video's persistent entries into the session cache. Loads
 * once per video per generation; a failed read is not remembered, so
 * the next miss retries against the live request outcome.
 */
export async function ensureAiTranslationCacheLoaded(
  storage: RiffStorage,
  videoId: string,
): Promise<void> {
  if (loadedVideos.has(videoId)) return;
  const atGeneration = generation;
  try {
    const cache = await storage.getAiTranslations(videoId);
    if (atGeneration !== generation) return;
    if (cache !== null) {
      for (const [cacheKey, entry] of Object.entries(cache.entries)) {
        writeAiTranslationCache(cacheKey, entry.translation);
      }
    }
    loadedVideos.add(videoId);
  } catch {
    // Best-effort: the live request still decides the outcome.
  }
}

/** Persist one entry; session cache is written by the caller on success. */
export async function persistAiTranslation(
  storage: RiffStorage,
  videoId: string,
  cacheKey: string,
  translation: string,
): Promise<void> {
  try {
    await storage.putAiTranslations(videoId, {
      [cacheKey]: { translation, at: Date.now() },
    });
  } catch {
    // Best-effort: the session entry still serves this app session.
  }
}
