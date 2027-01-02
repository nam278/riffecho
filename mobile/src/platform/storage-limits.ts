/**
 * Mobile storage limits: IndexedDB has far more room than the extension's
 * ~10 MB local storage area. Videos: 100 and 30 MB (owner 2027-01-02, down
 * from 200), so that videos **Tự chuyển video** opens unattended do not push
 * studied ones and their progress out (2026-12-24). AI caches (owner
 * decision 2026-12-14): 100 videos, 10,000 entries per video, 2,000 persisted
 * answers and a 90-day TTL. Mẫu câu lessons: 100 videos.
 *
 * Kept separate from `platform/storage.ts` so pure controllers can read the
 * caps under tests that mock the storage platform.
 */
export const MOBILE_STORAGE_LIMITS = {
  maxVideos: 100,
  maxVideoBytes: 30 * 1024 * 1024,
  maxAiTranslationVideos: 100,
  maxAiTranslationEntries: 10_000,
  maxAiAnswers: 2_000,
  aiCacheTtlMs: 90 * 24 * 60 * 60 * 1000,
  maxLessons: 100,
} as const;
