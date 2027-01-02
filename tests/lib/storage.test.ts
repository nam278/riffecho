import { describe, expect, it, vi } from 'vitest';

import {
  AI_ANSWER_TTL_MS,
  AI_TRANSLATION_TTL_MS,
  DEFAULT_SETTINGS,
  DICTATION_GAME_KEY,
  DICTATION_GAME_PLAY_KEY,
  INDEX_KEY,
  MAX_AI_ANSWERS,
  MAX_AI_TRANSLATION_ENTRIES,
  MAX_AI_TRANSLATION_VIDEOS,
  MAX_VIDEOS,
  StorageQuotaError,
  StorageReadError,
  StorageValidationError,
  TRANSCRIPT_TTL_MS,
  aiAnswerKey,
  aiKey,
  aiTranslationKey,
  createDefaultIndex,
  createRiffStorage,
  getRiffStorage,
  isAiAnswerKey,
  isAiKeyStorageKey,
  isTranscriptFresh,
  progressKey,
  segmentId,
  videoKey,
  type AiTranslationEntry,
  type Index,
  type Progress,
  type RiffStorage,
  type StorageAreaLike,
  type TranscriptRecord,
  type VideoRecord,
} from '@/lib/storage';
import {
  DICTATION_GAME_VOLUME_COUNT,
  DICTATION_GAME_VOLUMES,
  createDefaultDictationGamePlay,
  createDefaultDictationGameProfile,
  unlockAllDictationGameProfile,
  type DictationGamePlay,
  type DictationGameProfile,
} from '@/lib/dictation-game';
import {
  DEFAULT_IN_PAGE_PANEL_WIDTH,
  IN_PAGE_PANEL_WIDTH_MAX,
  IN_PAGE_PANEL_WIDTH_MIN,
} from '@/lib/in-page-panel';
import {
  DEFAULT_EXTERNAL_SUBTITLE_STYLE,
  DEFAULT_PAGE_SUBTITLE_STYLE,
  type PageSubtitleStyle,
} from '@/lib/page-subtitle-style';
import {
  DEFAULT_TRANSCRIPT_STYLE,
  type TranscriptStyle,
} from '@/lib/transcript-style';
import { PARSER_VERSION, mergeCuesIntoSegments } from '@/lib/youtube';

const VIDEO_A = 'aaaaaaaaaaa';
const VIDEO_B = 'bbbbbbbbbbb';
const VIDEO_C = 'ccccccccccc';
const NOW = Date.UTC(2026, 11, 1);
const DAY = 24 * 60 * 60 * 1000;

type MemoryArea = StorageAreaLike & {
  data: Map<string, unknown>;
  setCalls: string[][];
  accessLevelCalls: Array<{ accessLevel: string }>;
  stats: { activeSets: number; maxConcurrentSets: number };
  failNextSetWithQuota: boolean;
};

type MemoryAreaOptions = {
  bytesInUse?: boolean;
  accessLevel?: boolean;
  delayMs?: number;
};

function storedBytes(data: Map<string, unknown>): number {
  const encoder = new TextEncoder();
  let total = 0;
  for (const [key, value] of data) {
    total += encoder.encode(key).length + encoder.encode(JSON.stringify(value)).length;
  }
  return total;
}

function createMemoryArea(options: MemoryAreaOptions = {}): MemoryArea {
  const data = new Map<string, unknown>();
  const setCalls: string[][] = [];
  const accessLevelCalls: Array<{ accessLevel: string }> = [];
  const stats = { activeSets: 0, maxConcurrentSets: 0 };
  const delayMs = options.delayMs ?? 0;

  const area = {
    data,
    setCalls,
    accessLevelCalls,
    stats,
    failNextSetWithQuota: false,
    get: async (keys?: string | string[] | null) => {
      if (keys === null || keys === undefined) {
        return Object.fromEntries(data);
      }
      const list = typeof keys === 'string' ? [keys] : keys;
      return Object.fromEntries(
        list.filter((key) => data.has(key)).map((key) => [key, data.get(key)]),
      );
    },
    set: async (items: Record<string, unknown>) => {
      stats.activeSets += 1;
      stats.maxConcurrentSets = Math.max(stats.maxConcurrentSets, stats.activeSets);
      setCalls.push(Object.keys(items));
      try {
        if (delayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        } else {
          await Promise.resolve();
        }
        if (area.failNextSetWithQuota) {
          area.failNextSetWithQuota = false;
          throw new Error('QUOTA_BYTES quota exceeded');
        }
        const next = new Map(data);
        for (const [key, value] of Object.entries(items)) {
          next.set(key, value);
        }
        data.clear();
        for (const [key, value] of next) {
          data.set(key, value);
        }
      } finally {
        stats.activeSets -= 1;
      }
    },
    remove: async (keys: string | string[]) => {
      const list = typeof keys === 'string' ? [keys] : keys;
      for (const key of list) {
        data.delete(key);
      }
    },
  } as MemoryArea;

  if (options.bytesInUse !== false) {
    area.getBytesInUse = async (keys?: string | string[] | null) => {
      if (keys === null || keys === undefined) {
        return storedBytes(data);
      }
      const list = typeof keys === 'string' ? [keys] : keys;
      const encoder = new TextEncoder();
      let total = 0;
      for (const key of list) {
        if (data.has(key)) {
          total +=
            encoder.encode(key).length +
            encoder.encode(JSON.stringify(data.get(key))).length;
        }
      }
      return total;
    };
  }

  if (options.accessLevel !== false) {
    area.setAccessLevel = async (access: { accessLevel: string }) => {
      accessLevelCalls.push(access);
    };
  }

  return area;
}

function transcript(overrides: Partial<TranscriptRecord> = {}): TranscriptRecord {
  return {
    segments: [
      { id: 'seg_0', startMs: 0, endMs: 2000, text: 'Hello there.' },
      { id: 'seg_2000', startMs: 2000, endMs: 4500, text: 'Learning English.' },
    ],
    track: 'manual',
    format: 'srv3',
    lang: 'en',
    fetchedAt: NOW,
    parserVersion: PARSER_VERSION,
    ...overrides,
  };
}

function video(videoId: string, overrides: Partial<VideoRecord> = {}): VideoRecord {
  return {
    videoId,
    title: `Video ${videoId}`,
    channel: 'Riff Test',
    durationMs: 90_000,
    thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    transcript: transcript(),
    ...overrides,
  };
}

function progress(overrides: Partial<Progress> = {}): Progress {
  return {
    activeSegmentId: 'seg_0',
    loopMarks: [],
    riffState: {
      seg_0: {
        status: 'new',
        repeats: 3,
        attempts: 0,
        goodCount: 0,
        lastAt: NOW,
      },
    },
    lastOpenedAt: NOW,
    ...overrides,
  };
}

describe('storage keys and segment ids', () => {
  it('splits video, progress, and index keys', () => {
    expect(videoKey(VIDEO_A)).toBe(`video:${VIDEO_A}`);
    expect(progressKey(VIDEO_A)).toBe(`progress:${VIDEO_A}`);
    expect(aiTranslationKey(VIDEO_A)).toBe(`ai-translation:${VIDEO_A}`);
    expect(INDEX_KEY).toBe('index');
  });

  it('derives a stable segment id from startMs, never a position index', () => {
    expect(segmentId(0)).toBe('seg_0');
    expect(segmentId(2500)).toBe('seg_2500');

    const cues = [{ startMs: 2500, endMs: 4000, text: 'Same riff.' }];
    const parsedOnce = mergeCuesIntoSegments(cues);
    const parsedAgain = mergeCuesIntoSegments(cues);
    expect(parsedOnce).toEqual(parsedAgain);
    expect(parsedOnce[0]?.id).toBe('seg_2500');
  });
});

describe('createRiffStorage', () => {
  it('keeps the no-embedding flag of a video', async () => {
    const storage = createRiffStorage(createMemoryArea(), { now: () => NOW });
    await storage.putVideo({ ...video(VIDEO_A), playableInEmbed: false });

    expect((await storage.getVideo(VIDEO_A))?.playableInEmbed).toBe(false);
  });

  it('stores video, progress, and index under separate keys', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area, { now: () => NOW });

    await storage.saveIndex(createDefaultIndex());
    await storage.putVideo(video(VIDEO_A));
    storage.enqueueProgress(VIDEO_A, progress());
    await storage.flush();

    expect([...area.data.keys()].sort()).toEqual(
      [INDEX_KEY, progressKey(VIDEO_A), videoKey(VIDEO_A)].sort(),
    );
    expect(area.data.has('videos')).toBe(false);
    expect((area.data.get(INDEX_KEY) as Index).videoIds).toEqual([VIDEO_A]);

    expect(await storage.getVideo(VIDEO_A)).toEqual(video(VIDEO_A));
    expect(await storage.getProgress(VIDEO_A)).toEqual(progress());
    expect(await storage.getVideo(VIDEO_B)).toBeNull();
    expect(await storage.getProgress(VIDEO_B)).toBeNull();
  });

  it('creates a default index when storage is empty', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    expect(await storage.getIndex()).toEqual({
      version: 1,
      videoIds: [],
      settings: { ...DEFAULT_SETTINGS },
    });
  });

  it('returns fresh nested style defaults instead of aliasing the constant', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.pageSubtitleStyle;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });
    const storage = createRiffStorage(area);

    const first = await storage.getIndex();
    const second = await storage.getIndex();

    expect(first.settings.pageSubtitleStyle).not.toBe(
      DEFAULT_PAGE_SUBTITLE_STYLE,
    );
    expect(first.settings.pageSubtitleStyle).not.toBe(
      second.settings.pageSubtitleStyle,
    );
    expect(first.settings.pageSubtitleStyle.en).not.toBe(
      second.settings.pageSubtitleStyle.en,
    );

    first.settings.pageSubtitleStyle.en.fontWeight = 900;
    first.settings.pageSubtitleStyle.background.mode = 'custom';
    expect(DEFAULT_PAGE_SUBTITLE_STYLE.en.fontWeight).toBe(700);
    expect(DEFAULT_PAGE_SUBTITLE_STYLE.background.mode).toBe('auto');
    expect((await storage.getIndex()).settings.pageSubtitleStyle).toEqual(
      DEFAULT_PAGE_SUBTITLE_STYLE,
    );
  });

  it('accepts only segment ids derived from startMs', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.putVideo(video(VIDEO_A));
    const stored = await storage.getVideo(VIDEO_A);
    expect(stored?.transcript.segments.map((segment) => segment.id)).toEqual([
      'seg_0',
      'seg_2000',
    ]);

    await expect(
      storage.putVideo(
        video(VIDEO_B, {
          transcript: transcript({
            segments: [{ id: 'seg_1', startMs: 2000, endMs: 4000, text: 'Wrong id.' }],
          }),
        }),
      ),
    ).rejects.toBeInstanceOf(StorageValidationError);
  });

  it('rejects a video record with no transcript segments', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await expect(
      storage.putVideo(
        video(VIDEO_A, { transcript: transcript({ segments: [] }) }),
      ),
    ).rejects.toBeInstanceOf(StorageValidationError);
    expect(area.data.has(videoKey(VIDEO_A))).toBe(false);
  });

  it('rejects extra fields such as recorded audio', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await expect(
      storage.putVideo({
        ...video(VIDEO_A),
        audioUrl: 'blob:riff/take-1',
      } as unknown as VideoRecord),
    ).rejects.toBeInstanceOf(StorageValidationError);
    await expect(
      storage.putVideo({
        ...video(VIDEO_A),
        transcript: { ...transcript(), blob: 'data:audio/webm;base64,AAAA' },
      } as unknown as VideoRecord),
    ).rejects.toBeInstanceOf(StorageValidationError);
    expect(area.data.has(videoKey(VIDEO_A))).toBe(false);
  });

  it('fails closed on invalid persisted payloads', async () => {
    const area = createMemoryArea();
    area.data.set(videoKey(VIDEO_A), { videoId: VIDEO_A, title: 42 });
    area.data.set(progressKey(VIDEO_A), {
      ...progress(),
      riffState: { seg_0: { status: 'bad' } },
    });

    const storage = createRiffStorage(area);

    expect(await storage.getVideo(VIDEO_A)).toBeNull();
    expect(await storage.getProgress(VIDEO_A)).toBeNull();
    expect(area.data.has(videoKey(VIDEO_A))).toBe(false);
    expect(area.data.has(progressKey(VIDEO_A))).toBe(false);
  });

  it('distinguishes a failed read from a missing record', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    await storage.putVideo(video(VIDEO_A));
    storage.enqueueProgress(VIDEO_A, progress());
    await storage.flush();

    const originalGet = area.get;
    area.get = async (keys?: string | string[] | null) => {
      if (keys === videoKey(VIDEO_A) || keys === progressKey(VIDEO_A)) {
        throw new Error('transient storage failure');
      }
      return originalGet(keys);
    };

    await expect(storage.getVideo(VIDEO_A)).rejects.toBeInstanceOf(StorageReadError);
    await expect(storage.getProgress(VIDEO_A)).rejects.toBeInstanceOf(StorageReadError);
    expect(area.data.has(videoKey(VIDEO_A))).toBe(true);
    expect(area.data.has(progressKey(VIDEO_A))).toBe(true);
    expect(await storage.getVideo(VIDEO_B)).toBeNull();
    expect(await storage.getProgress(VIDEO_B)).toBeNull();
  });

  it('sets trusted-context access once when the area supports it', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.getIndex();
    await storage.getIndex();

    expect(area.accessLevelCalls).toEqual([{ accessLevel: 'TRUSTED_CONTEXTS' }]);
  });

  it('works when the area has no setAccessLevel or getBytesInUse', async () => {
    const area = createMemoryArea({ accessLevel: false, bytesInUse: false });
    const storage = createRiffStorage(area);

    await storage.putVideo(video(VIDEO_A));
    storage.enqueueProgress(VIDEO_A, progress());
    await storage.flush();

    expect(await storage.getVideo(VIDEO_A)).toEqual(video(VIDEO_A));
    expect(await storage.getBytesInUse()).toBeGreaterThan(0);
  });

  it('reports stored bytes through getBytesInUse', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.putVideo(video(VIDEO_A));
    storage.enqueueProgress(VIDEO_A, progress());
    await storage.flush();

    expect(await storage.getBytesInUse()).toBe(storedBytes(area.data));
  });

  it('measures fallback bytes as UTF-8, not UTF-16 code units', async () => {
    const area = createMemoryArea({ bytesInUse: false });
    const storage = createRiffStorage(area);

    storage.enqueueProgress(
      VIDEO_A,
      progress({
        loopMarks: [{ id: 'mark_1', startMs: 0, endMs: 2000, label: 'Nhắc lại' }],
      }),
    );
    await storage.flush();
    expect(await storage.getBytesInUse()).toBe(storedBytes(area.data));
  });

  it('returns null instead of zero when storage cannot be measured', async () => {
    const area = createMemoryArea({ bytesInUse: false });
    area.get = async () => {
      throw new Error('storage unavailable');
    };
    const storage = createRiffStorage(area);

    expect(await storage.getBytesInUse()).toBeNull();
  });

  it('queues only validated progress writes', () => {
    const storage = createRiffStorage(createMemoryArea());

    expect(() => storage.enqueueProgress('short', progress())).toThrow(
      StorageValidationError,
    );
    expect(() =>
      storage.enqueueProgress(
        VIDEO_A,
        { ...progress(), activeSegmentId: 7 } as unknown as Progress,
      ),
    ).toThrow(StorageValidationError);
  });

  it('re-queues a failed batch so the next flush retries it', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    storage.enqueueProgress(VIDEO_A, progress());
    area.failNextSetWithQuota = true;

    await expect(storage.flush()).rejects.toThrow(/QUOTA_BYTES/);
    expect(area.data.has(progressKey(VIDEO_A))).toBe(false);

    expect(await storage.flush()).toEqual({ dropped: [] });
    expect(area.data.get(progressKey(VIDEO_A))).toEqual(progress());
  });

  it('coalesces repeated queued writes to the same key', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    const first = progress({ lastOpenedAt: NOW - DAY });
    const second = progress({ lastOpenedAt: NOW });

    storage.enqueueProgress(VIDEO_A, first);
    storage.enqueueProgress(VIDEO_A, second);
    await storage.flush();

    expect(area.data.get(progressKey(VIDEO_A))).toEqual(second);
    expect(area.setCalls.filter((keys) => keys.includes(progressKey(VIDEO_A)))).toHaveLength(1);
  });
});

describe('index migration', () => {
  it('rebuilds an old index from video keys and lastOpenedAt', async () => {
    const area = createMemoryArea();
    area.data.set(INDEX_KEY, {
      version: 0,
      videoIds: ['zzzzzzzzzzz'],
      settings: { ...DEFAULT_SETTINGS, uiLang: 'en' },
    });
    area.data.set(videoKey(VIDEO_A), video(VIDEO_A));
    area.data.set(videoKey(VIDEO_B), video(VIDEO_B));
    area.data.set(videoKey('short'), video('short'));
    area.data.set(progressKey(VIDEO_A), progress({ lastOpenedAt: NOW - DAY }));
    area.data.set(progressKey(VIDEO_B), progress({ lastOpenedAt: NOW }));

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index).toEqual({
      version: 1,
      videoIds: [VIDEO_B, VIDEO_A],
      settings: { ...DEFAULT_SETTINGS, uiLang: 'en' },
    });
    expect(area.data.get(INDEX_KEY)).toEqual(index);
  });

  it('defaults the theme for indexes written before the setting existed', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.theme;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.settings).toEqual({ ...DEFAULT_SETTINGS, uiLang: 'en' });
  });

  it('defaults translation off for indexes written before the setting existed', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.translationEnabled;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.settings.translationEnabled).toBe(false);
    expect(index.settings).toEqual({ ...DEFAULT_SETTINGS, uiLang: 'en' });
  });

  it('persists the theme setting', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    await storage.saveIndex({
      ...index,
      settings: { ...index.settings, theme: 'dark' },
    });

    expect((await storage.getIndex()).settings.theme).toBe('dark');
  });

  it('defaults the visual skin and page lookup for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.themeStyle;
    delete legacySettings.lookupPage;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.settings.themeStyle).toBe('notebook');
    expect(index.settings.lookupPage).toBe(true);
    expect(index.settings).toEqual({ ...DEFAULT_SETTINGS, uiLang: 'en' });
  });

  it('persists the visual skin', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    await storage.saveIndex({
      ...index,
      settings: { ...index.settings, themeStyle: 'cassette' },
    });

    expect((await storage.getIndex()).settings.themeStyle).toBe('cassette');
  });

  it('migrates the retired Gọn skin to Studio', async () => {
    const area = createMemoryArea();
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: { ...DEFAULT_SETTINGS, themeStyle: 'minimal' },
    });

    const index = await createRiffStorage(area).getIndex();

    expect(index.settings.themeStyle).toBe('studio');
  });

  it('defaults the translation source to auto for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.translationSource;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.settings.translationSource).toBe('auto');
    expect(index.settings).toEqual({ ...DEFAULT_SETTINGS, uiLang: 'en' });
  });

  it('defaults the native VI preference on for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.preferVietnameseCaptions;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.settings.preferVietnameseCaptions).toBe(true);
    expect(index.settings).toEqual({ ...DEFAULT_SETTINGS, uiLang: 'en' });
  });

  it('persists the native VI preference', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.updateSettings({ preferVietnameseCaptions: false });

    expect(
      (await storage.getIndex()).settings.preferVietnameseCaptions,
    ).toBe(false);
  });

  it('defaults the auto AI preference off for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.preferAiOverOnDevice;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.settings.preferAiOverOnDevice).toBe(false);
    expect(index.settings).toEqual({ ...DEFAULT_SETTINGS, uiLang: 'en' });
  });

  it('persists the auto AI preference', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.updateSettings({ preferAiOverOnDevice: true });

    expect(
      (await storage.getIndex()).settings.preferAiOverOnDevice,
    ).toBe(true);
  });

  it('persists the translation toggle and source', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.updateSettings({
      translationEnabled: true,
      translationSource: 'youtube',
    });

    const settings = (await storage.getIndex()).settings;
    expect(settings.translationEnabled).toBe(true);
    expect(settings.translationSource).toBe('youtube');
  });

  it('persists the shared AI provider, model and effort', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.updateSettings({
      aiProvider: 'opencode-go',
      aiModel: 'deepseek-v4-pro',
      aiEffort: 'high',
    });

    const settings = (await storage.getIndex()).settings;
    expect(settings.aiProvider).toBe('opencode-go');
    expect(settings.aiModel).toBe('deepseek-v4-pro');
    expect(settings.aiEffort).toBe('high');
  });

  it('defaults the shared AI provider, model and effort for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.aiProvider;
    delete legacySettings.aiModel;
    delete legacySettings.aiEffort;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.settings.aiProvider).toBe('gemini');
    expect(index.settings.aiModel).toBe('gemini-3.5-flash-lite');
    expect(index.settings.aiEffort).toBe('low');
    expect(index.settings).toEqual({ ...DEFAULT_SETTINGS, uiLang: 'en' });
  });

  it('persists the manual AI base URL in settings', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    expect((await storage.getIndex()).settings.aiManualBaseUrl).toBe('');

    await storage.updateSettings({
      aiManualBaseUrl: 'https://api.example.com/v1',
    });

    await expect(storage.getIndex()).resolves.toMatchObject({
      settings: { aiManualBaseUrl: 'https://api.example.com/v1' },
    });
  });

  it('stores the AI key per provider outside the index', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.setAiKey('opencode-go', '  sk-test  ');
    await expect(storage.getAiKey('opencode-go')).resolves.toBe('sk-test');
    await expect(storage.getAiKey('other')).resolves.toBeNull();
    expect(area.data.get(aiKey('opencode-go'))).toBe('sk-test');
    expect(isAiKeyStorageKey(aiKey('manual'))).toBe(true);
    expect(isAiKeyStorageKey(INDEX_KEY)).toBe(false);
    expect((await storage.getIndex()).settings).not.toHaveProperty('aiKey');

    await storage.setAiKey('opencode-go', '   ');
    await expect(storage.getAiKey('opencode-go')).resolves.toBeNull();
    expect(area.data.has(aiKey('opencode-go'))).toBe(false);
  });

  it('stores external subtitle provider keys locally, outside the index', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.setExternalSubtitleKey('subdl', '  subdl-test  ');
    await storage.setExternalSubtitleKey('opensubtitles', 'os-test');
    await expect(storage.getExternalSubtitleKey('subdl')).resolves.toBe(
      'subdl-test',
    );
    await expect(
      storage.getExternalSubtitleKey('opensubtitles'),
    ).resolves.toBe('os-test');
    expect(area.data.get('subdl:key')).toBe('subdl-test');
    expect(area.data.get('opensubtitles:key')).toBe('os-test');
    expect((await storage.getIndex()).settings).not.toHaveProperty(
      'opensubtitlesKey',
    );

    await storage.setExternalSubtitleKey('subdl', null);
    await expect(storage.getExternalSubtitleKey('subdl')).resolves.toBeNull();
    expect(area.data.has('subdl:key')).toBe(false);
  });

  it('reports a failed AI key read instead of pretending the key is missing', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    const originalGet = area.get;

    area.get = async (keys?: string | string[] | null) => {
      if (keys === aiKey('opencode-go')) {
        throw new Error('transient storage failure');
      }
      return originalGet(keys);
    };

    await expect(storage.getAiKey('opencode-go')).rejects.toBeInstanceOf(
      StorageReadError,
    );
  });

  it('defaults practice mode to watch for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.practiceMode;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.settings.practiceMode).toBe('watch');
    expect(index.settings).toEqual({ ...DEFAULT_SETTINGS, uiLang: 'en' });
  });

  it('persists every practice mode and rejects an unknown mode', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.updateSettings({ practiceMode: 'practice' });
    expect((await storage.getIndex()).settings.practiceMode).toBe('practice');

    await storage.updateSettings({ practiceMode: 'dictation' });
    expect((await storage.getIndex()).settings.practiceMode).toBe('dictation');

    await storage.updateSettings({ practiceMode: 'phrases' });
    expect((await storage.getIndex()).settings.practiceMode).toBe('phrases');
    await storage.updateSettings({ practiceMode: 'dictation' });

    await expect(
      storage.updateSettings({
        practiceMode: 'shadow' as never,
      }),
    ).rejects.toBeInstanceOf(StorageValidationError);
    expect((await storage.getIndex()).settings.practiceMode).toBe('dictation');
  });

  it('leaves the lesson provider, model and level unset for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = { ...DEFAULT_SETTINGS };
    delete legacySettings.aiLessonProvider;
    delete legacySettings.aiLessonModel;
    delete legacySettings.aiLessonEffort;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });
    const storage = createRiffStorage(area);

    expect((await storage.getIndex()).settings).toMatchObject({
      aiLessonProvider: '',
      aiLessonModel: '',
      aiLessonEffort: '',
    });

    await storage.updateSettings({
      aiLessonProvider: 'opencode-go',
      aiLessonModel: 'glm-5.3',
      aiLessonEffort: 'high',
    });
    expect((await storage.getIndex()).settings).toMatchObject({
      aiLessonProvider: 'opencode-go',
      aiLessonModel: 'glm-5.3',
      aiLessonEffort: 'high',
    });
  });

  it('leaves the external subtitle AI provider, model and level unset for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = { ...DEFAULT_SETTINGS };
    delete legacySettings.aiExternalSubtitleProvider;
    delete legacySettings.aiExternalSubtitleModel;
    delete legacySettings.aiExternalSubtitleEffort;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });
    const storage = createRiffStorage(area);

    expect((await storage.getIndex()).settings).toMatchObject({
      aiExternalSubtitleProvider: '',
      aiExternalSubtitleModel: '',
      aiExternalSubtitleEffort: '',
    });

    await storage.updateSettings({
      aiExternalSubtitleProvider: 'opencode-go',
      aiExternalSubtitleModel: 'glm-5.3',
      aiExternalSubtitleEffort: 'high',
    });
    expect((await storage.getIndex()).settings).toMatchObject({
      aiExternalSubtitleProvider: 'opencode-go',
      aiExternalSubtitleModel: 'glm-5.3',
      aiExternalSubtitleEffort: 'high',
      // Never touches the AI tab or lesson config.
      aiProvider: DEFAULT_SETTINGS.aiProvider,
      aiModel: DEFAULT_SETTINGS.aiModel,
      aiLessonProvider: '',
      aiLessonModel: '',
      aiLessonEffort: '',
    });

    await expect(
      storage.updateSettings({
        aiExternalSubtitleProvider: 3 as never,
      }),
    ).rejects.toBeInstanceOf(StorageValidationError);
  });

  it('defaults the dictation game on for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.dictationGame;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.settings.dictationGame).toBe(true);
    expect(index.settings).toEqual({ ...DEFAULT_SETTINGS, uiLang: 'en' });
  });

  it('keeps an explicit dictation game off and rejects non-booleans', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.updateSettings({ dictationGame: false });
    expect((await storage.getIndex()).settings.dictationGame).toBe(false);

    await expect(
      storage.updateSettings({ dictationGame: 'yes' as never }),
    ).rejects.toBeInstanceOf(StorageValidationError);
    expect((await storage.getIndex()).settings.dictationGame).toBe(false);
  });

  it('defaults the dictation edge tolerance on for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.dictationIgnoreEdgeExtras;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.settings.dictationIgnoreEdgeExtras).toBe(true);
    expect(index.settings).toEqual({ ...DEFAULT_SETTINGS, uiLang: 'en' });
  });

  it('persists the dictation edge tolerance and rejects non-booleans', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.updateSettings({ dictationIgnoreEdgeExtras: false });
    expect((await storage.getIndex()).settings.dictationIgnoreEdgeExtras).toBe(
      false,
    );

    await expect(
      storage.updateSettings({ dictationIgnoreEdgeExtras: 'yes' as never }),
    ).rejects.toBeInstanceOf(StorageValidationError);
    expect((await storage.getIndex()).settings.dictationIgnoreEdgeExtras).toBe(
      false,
    );
  });

  it('keeps dictation results out of progress', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    expect(() =>
      storage.enqueueProgress(VIDEO_A, {
        ...progress(),
        dictation: { entries: {}, currentSegmentId: 'seg_0' },
      } as unknown as Progress),
    ).toThrow(StorageValidationError);
    await storage.flush();

    expect(area.data.has(progressKey(VIDEO_A))).toBe(false);
  });

  it('defaults watch auto-scroll on for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.autoScroll;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.settings.autoScroll).toBe(true);
    expect(index.settings).toEqual({ ...DEFAULT_SETTINGS, uiLang: 'en' });
  });

  it('persists watch auto-scroll and rejects a non-boolean', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.updateSettings({ autoScroll: false });
    expect((await storage.getIndex()).settings.autoScroll).toBe(false);

    await expect(
      storage.updateSettings({
        autoScroll: 'yes' as never,
      }),
    ).rejects.toBeInstanceOf(StorageValidationError);
    expect((await storage.getIndex()).settings.autoScroll).toBe(false);
  });

  it('defaults mobile background audio off for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.backgroundAudio;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.settings.backgroundAudio).toBe(false);
    expect(index.settings).toEqual({ ...DEFAULT_SETTINGS, uiLang: 'en' });
  });

  it('persists mobile background audio and rejects a non-boolean', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.updateSettings({ backgroundAudio: true });
    expect((await storage.getIndex()).settings.backgroundAudio).toBe(true);

    await expect(
      storage.updateSettings({ backgroundAudio: 'yes' as never }),
    ).rejects.toBeInstanceOf(StorageValidationError);
    expect((await storage.getIndex()).settings.backgroundAudio).toBe(true);
  });

  it('keeps mobile auto-next off until it is turned on', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = { ...DEFAULT_SETTINGS };
    delete legacySettings.autoNext;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });
    const storage = createRiffStorage(area);

    expect((await storage.getIndex()).settings.autoNext).toBe(false);
    await storage.updateSettings({ autoNext: true });
    expect((await storage.getIndex()).settings.autoNext).toBe(true);
    await expect(
      storage.updateSettings({ autoNext: 'yes' as never }),
    ).rejects.toBeInstanceOf(StorageValidationError);
  });

  it('defaults the page subtitle bar on, below the video, for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.pageSubtitle;
    delete legacySettings.pageSubtitleInVideo;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.settings.pageSubtitle).toBe(true);
    expect(index.settings.pageSubtitleInVideo).toBe(false);
    expect(index.settings).toEqual({ ...DEFAULT_SETTINGS, uiLang: 'en' });
  });

  it('keeps an explicit in-video placement from a v1.16 index', async () => {
    const area = createMemoryArea();
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: {
        ...DEFAULT_SETTINGS,
        pageSubtitleInVideo: true,
      },
    });

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.settings.pageSubtitleInVideo).toBe(true);
  });

  it('persists the page subtitle placement toggle and rejects a non-boolean', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.updateSettings({ pageSubtitleInVideo: true });
    expect((await storage.getIndex()).settings.pageSubtitleInVideo).toBe(true);

    await expect(
      storage.updateSettings({
        pageSubtitleInVideo: 'yes' as never,
      }),
    ).rejects.toBeInstanceOf(StorageValidationError);
    expect((await storage.getIndex()).settings.pageSubtitleInVideo).toBe(true);
  });

  it('persists the page subtitle toggle and rejects a non-boolean', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.updateSettings({ pageSubtitle: false });
    expect((await storage.getIndex()).settings.pageSubtitle).toBe(false);

    await expect(
      storage.updateSettings({
        pageSubtitle: 'yes' as never,
      }),
    ).rejects.toBeInstanceOf(StorageValidationError);
    expect((await storage.getIndex()).settings.pageSubtitle).toBe(false);
  });

  it('defaults the external subtitle switch on for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.externalSubtitle;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const storage = createRiffStorage(area);
    expect((await storage.getIndex()).settings.externalSubtitle).toBe(true);
    expect(DEFAULT_SETTINGS.externalSubtitle).toBe(true);
  });

  it('keeps an explicit external subtitle off and rejects a non-boolean', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.updateSettings({ externalSubtitle: false });
    expect((await storage.getIndex()).settings.externalSubtitle).toBe(false);

    await expect(
      storage.updateSettings({ externalSubtitle: 'yes' as never }),
    ).rejects.toBeInstanceOf(StorageValidationError);
    expect((await storage.getIndex()).settings.externalSubtitle).toBe(false);
  });

  it('defaults the external subtitle style to an independent 125% copy for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.externalSubtitleStyle;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const storage = createRiffStorage(area);
    const first = await storage.getIndex();
    const second = await storage.getIndex();

    expect(first.settings.externalSubtitleStyle).toEqual(
      DEFAULT_EXTERNAL_SUBTITLE_STYLE,
    );
    expect(first.settings.externalSubtitleStyle.en.sizePercent).toBe(125);
    expect(first.settings.externalSubtitleStyle.vi.sizePercent).toBe(125);
    expect(first.settings.pageSubtitleStyle).toEqual(
      DEFAULT_PAGE_SUBTITLE_STYLE,
    );
    expect(first.settings.pageSubtitleStyle.en.sizePercent).toBe(100);
    expect(first.settings.externalSubtitleStyle).not.toBe(
      DEFAULT_SETTINGS.externalSubtitleStyle,
    );
    expect(first.settings.externalSubtitleStyle).not.toBe(
      second.settings.externalSubtitleStyle,
    );
    expect(first.settings.externalSubtitleStyle.en).not.toBe(
      second.settings.externalSubtitleStyle.en,
    );
    expect(first.settings.externalSubtitleStyle).not.toBe(
      first.settings.pageSubtitleStyle,
    );

    first.settings.externalSubtitleStyle.en.fontWeight = 900;
    expect(first.settings.pageSubtitleStyle.en.fontWeight).toBe(700);
    expect(DEFAULT_PAGE_SUBTITLE_STYLE.en.fontWeight).toBe(700);
    expect((await storage.getIndex()).settings.externalSubtitleStyle).toEqual(
      DEFAULT_EXTERNAL_SUBTITLE_STYLE,
    );
  });

  it('keeps an already-stored external style as-is and fills missing nested fields with external defaults', async () => {
    const area = createMemoryArea();
    const stored = {
      ...DEFAULT_EXTERNAL_SUBTITLE_STYLE,
      en: { ...DEFAULT_EXTERNAL_SUBTITLE_STYLE.en, sizePercent: 100 },
      vi: { ...DEFAULT_EXTERNAL_SUBTITLE_STYLE.vi, sizePercent: 90 },
      background: { mode: 'custom', color: '#112233', opacity: 70 },
    };
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: {
        ...DEFAULT_SETTINGS,
        externalSubtitleStyle: stored,
      },
    });
    const storage = createRiffStorage(area);
    expect((await storage.getIndex()).settings.externalSubtitleStyle).toEqual(
      stored,
    );

    // Partial nested style: missing fields get the external 125% defaults.
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: {
        ...DEFAULT_SETTINGS,
        externalSubtitleStyle: {
          en: { fontFamily: 'serif' },
          vi: { fontWeight: 600 },
          background: { mode: 'custom' },
        },
      },
    });
    const partial = await createRiffStorage(area).getIndex();
    expect(partial.settings.externalSubtitleStyle).toEqual({
      en: {
        ...DEFAULT_EXTERNAL_SUBTITLE_STYLE.en,
        fontFamily: 'serif',
      },
      vi: {
        ...DEFAULT_EXTERNAL_SUBTITLE_STYLE.vi,
        fontWeight: 600,
      },
      background: {
        ...DEFAULT_EXTERNAL_SUBTITLE_STYLE.background,
        mode: 'custom',
      },
    });
    expect(partial.settings.externalSubtitleStyle.en.sizePercent).toBe(125);
    expect(partial.settings.externalSubtitleStyle.vi.sizePercent).toBe(125);
    expect(partial.settings.pageSubtitleStyle.en.sizePercent).toBe(100);
  });

  it('persists the external subtitle style independently from the page subtitle style', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    const custom: PageSubtitleStyle = {
      en: {
        fontFamily: 'bangers',
        fontWeight: 400,
        italic: true,
        color: '#ffcc00',
        sizePercent: 140,
        shadow: 20,
        edge: 'outline',
      },
      vi: {
        fontFamily: 'serif',
        fontWeight: 600,
        italic: false,
        color: 'auto',
        sizePercent: 90,
        shadow: 'auto',
        edge: 'auto',
      },
      background: { mode: 'custom', color: '#112233', opacity: 75 },
    };

    await storage.updateSettings({ externalSubtitleStyle: custom });
    let index = await storage.getIndex();
    expect(index.settings.externalSubtitleStyle).toEqual(custom);
    expect(index.settings.pageSubtitleStyle).toEqual(
      DEFAULT_PAGE_SUBTITLE_STYLE,
    );

    await storage.updateSettings({
      pageSubtitleStyle: {
        ...DEFAULT_PAGE_SUBTITLE_STYLE,
        en: { ...DEFAULT_PAGE_SUBTITLE_STYLE.en, fontWeight: 800 },
      },
    });
    index = await storage.getIndex();
    expect(index.settings.externalSubtitleStyle).toEqual(custom);
    expect(index.settings.pageSubtitleStyle.en.fontWeight).toBe(800);

    const reloaded = createRiffStorage(area);
    expect((await reloaded.getIndex()).settings.externalSubtitleStyle).toEqual(
      custom,
    );
  });

  it('rejects an invalid external subtitle style and keeps the stored one', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await expect(
      storage.updateSettings({
        externalSubtitleStyle: {
          ...DEFAULT_EXTERNAL_SUBTITLE_STYLE,
          en: { ...DEFAULT_EXTERNAL_SUBTITLE_STYLE.en, fontWeight: 250 },
        } as never,
      }),
    ).rejects.toBeInstanceOf(StorageValidationError);
    await expect(
      storage.updateSettings({
        externalSubtitleStyle: {
          ...DEFAULT_EXTERNAL_SUBTITLE_STYLE,
          background: { mode: 'off' },
        } as never,
      }),
    ).rejects.toBeInstanceOf(StorageValidationError);

    expect(
      (await storage.getIndex()).settings.externalSubtitleStyle,
    ).toEqual(DEFAULT_EXTERNAL_SUBTITLE_STYLE);
  });

  it('defaults external bottom percent to 0 for older indexes and persists 0–50 independently', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.externalSubtitleBottomPercent;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });
    const storage = createRiffStorage(area);
    expect((await storage.getIndex()).settings.externalSubtitleBottomPercent).toBe(
      0,
    );
    expect(DEFAULT_SETTINGS.externalSubtitleBottomPercent).toBe(0);

    await storage.updateSettings({ externalSubtitleBottomPercent: 25 });
    let index = await storage.getIndex();
    expect(index.settings.externalSubtitleBottomPercent).toBe(25);
    expect(index.settings.pageSubtitleStyle).toEqual(
      DEFAULT_PAGE_SUBTITLE_STYLE,
    );
    expect(index.settings.externalSubtitleStyle).toEqual(
      DEFAULT_EXTERNAL_SUBTITLE_STYLE,
    );

    for (const bad of [-1, 51, 1.5, '25', Number.NaN]) {
      await expect(
        storage.updateSettings({
          externalSubtitleBottomPercent: bad as never,
        }),
      ).rejects.toBeInstanceOf(StorageValidationError);
      expect(
        (await storage.getIndex()).settings.externalSubtitleBottomPercent,
      ).toBe(25);
    }

    const reloaded = createRiffStorage(area);
    expect((await reloaded.getIndex()).settings.externalSubtitleBottomPercent).toBe(
      25,
    );
  });

  it('defaults the transcript style for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.transcriptStyle;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.settings.transcriptStyle).toEqual(DEFAULT_TRANSCRIPT_STYLE);
    expect(index.settings).toEqual({ ...DEFAULT_SETTINGS, uiLang: 'en' });
  });

  it('persists a custom transcript style and rejects invalid updates', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    const custom: TranscriptStyle = {
      en: {
        fontFamily: 'serif',
        fontWeight: 800,
        italic: false,
        sizePercent: 120,
      },
      vi: {
        fontFamily: 'nunito',
        fontWeight: 400,
        italic: false,
        sizePercent: 90,
      },
    };

    await storage.updateSettings({ transcriptStyle: custom });
    const index = await storage.getIndex();
    expect(index.settings.transcriptStyle).toEqual(custom);

    await expect(
      storage.updateSettings({
        transcriptStyle: {
          ...custom,
          en: { ...custom.en, fontWeight: 950 },
        },
      }),
    ).rejects.toBeInstanceOf(StorageValidationError);
    expect((await storage.getIndex()).settings.transcriptStyle).toEqual(
      custom,
    );
  });

  it('fills partial nested transcript styles with defaults', async () => {
    const area = createMemoryArea();
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: {
        ...DEFAULT_SETTINGS,
        transcriptStyle: {
          en: { fontFamily: 'mono', sizePercent: 130 },
          vi: { italic: false },
        },
      },
    });

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.settings.transcriptStyle).toEqual({
      en: {
        fontFamily: 'mono',
        fontWeight: 700,
        italic: false,
        sizePercent: 130,
      },
      vi: {
        fontFamily: 'inter',
        fontWeight: 500,
        italic: false,
        sizePercent: 100,
      },
    });
  });

  it('defaults the page subtitle style for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.pageSubtitleStyle;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.settings.pageSubtitleStyle).toEqual(
      DEFAULT_PAGE_SUBTITLE_STYLE,
    );
    expect(index.settings).toEqual({ ...DEFAULT_SETTINGS, uiLang: 'en' });
  });

  it('fills partial nested page subtitle styles with defaults', async () => {
    const area = createMemoryArea();
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: {
        ...DEFAULT_SETTINGS,
        pageSubtitleStyle: {
          en: { fontWeight: 700, sizePercent: 120 },
          vi: { fontFamily: 'nunito' },
          background: { mode: 'custom' },
        },
      },
    });

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.settings.pageSubtitleStyle).toEqual({
      en: {
        ...DEFAULT_PAGE_SUBTITLE_STYLE.en,
        fontWeight: 700,
        sizePercent: 120,
      },
      vi: {
        ...DEFAULT_PAGE_SUBTITLE_STYLE.vi,
        fontFamily: 'nunito',
        fontWeight: 500,
      },
      background: {
        ...DEFAULT_PAGE_SUBTITLE_STYLE.background,
        mode: 'custom',
      },
    });
  });

  it('persists a custom page subtitle style', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    const custom: PageSubtitleStyle = {
      en: {
        fontFamily: 'bangers',
        fontWeight: 400,
        italic: true,
        color: '#ffcc00',
        sizePercent: 140,
        shadow: 20,
        edge: 'outline',
      },
      vi: {
        fontFamily: 'serif',
        fontWeight: 600,
        italic: false,
        color: 'auto',
        sizePercent: 90,
        shadow: 'auto',
        edge: 'auto',
      },
      background: { mode: 'custom', color: '#112233', opacity: 75 },
    };

    await storage.updateSettings({ pageSubtitleStyle: custom });
    expect((await storage.getIndex()).settings.pageSubtitleStyle).toEqual(
      custom,
    );

    const reloaded = createRiffStorage(area);
    expect((await reloaded.getIndex()).settings.pageSubtitleStyle).toEqual(
      custom,
    );
  });

  it('rejects invalid page subtitle styles and keeps unrelated settings', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    await storage.updateSettings({ uiLang: 'en' });

    const invalidPatches: Array<Record<string, unknown>> = [
      { en: { fontFamily: 'comic' } },
      { en: { fontWeight: 250 } },
      { en: { color: 'red' } },
      { en: { sizePercent: 200 } },
      { en: { edge: 'neon' } },
      { vi: { shadow: 101 } },
      { background: { mode: 'off' } },
      { background: { color: '#12345' } },
      { background: { opacity: 101 } },
    ];

    for (const patch of invalidPatches) {
      await expect(
        storage.updateSettings({
          pageSubtitleStyle: {
            ...DEFAULT_PAGE_SUBTITLE_STYLE,
            ...patch,
          } as never,
        }),
      ).rejects.toBeInstanceOf(StorageValidationError);
    }

    const index = await storage.getIndex();
    expect(index.settings.uiLang).toBe('en');
    expect(index.settings.pageSubtitleStyle).toEqual(
      DEFAULT_PAGE_SUBTITLE_STYLE,
    );
  });

  it('keeps the page subtitle style global, never per video', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    await storage.putVideo(video(VIDEO_A));
    storage.enqueueProgress(VIDEO_A, progress());
    await storage.flush();

    const storedVideo = area.data.get(videoKey(VIDEO_A)) as Record<
      string,
      unknown
    >;
    const storedProgress = area.data.get(progressKey(VIDEO_A)) as Record<
      string,
      unknown
    >;
    expect(storedVideo).not.toHaveProperty('pageSubtitleStyle');
    expect(storedProgress).not.toHaveProperty('pageSubtitleStyle');
    expect((await storage.getIndex()).settings.pageSubtitleStyle).toEqual(
      DEFAULT_PAGE_SUBTITLE_STYLE,
    );
  });

  it('defaults lookup settings for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.lookupEnabled;
    delete legacySettings.lookupSelection;
    delete legacySettings.lookupDoubleClick;
    delete legacySettings.lookupAutoOpen;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.settings).toMatchObject({
      lookupEnabled: true,
      lookupSelection: true,
      lookupDoubleClick: true,
      lookupAutoOpen: true,
    });
    expect(index.settings).toEqual({ ...DEFAULT_SETTINGS, uiLang: 'en' });
  });

  it('persists lookup settings and rejects non-booleans', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.updateSettings({
      lookupEnabled: false,
      lookupSelection: false,
      lookupDoubleClick: true,
      lookupAutoOpen: false,
    });

    const settings = (await storage.getIndex()).settings;
    expect(settings.lookupEnabled).toBe(false);
    expect(settings.lookupSelection).toBe(false);
    expect(settings.lookupDoubleClick).toBe(true);
    expect(settings.lookupAutoOpen).toBe(false);

    await expect(
      storage.updateSettings({ lookupEnabled: 'yes' as never }),
    ).rejects.toBeInstanceOf(StorageValidationError);
    expect((await storage.getIndex()).settings.lookupEnabled).toBe(false);
  });

  it('defaults /btw off for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.aiBtwEnabled;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const index = await createRiffStorage(area).getIndex();

    expect(index.settings.aiBtwEnabled).toBe(false);
    expect(index.settings).toEqual({ ...DEFAULT_SETTINGS, uiLang: 'en' });
  });

  it('persists /btw and rejects a non-boolean', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.updateSettings({ aiBtwEnabled: true });
    expect((await storage.getIndex()).settings.aiBtwEnabled).toBe(true);

    await expect(
      storage.updateSettings({ aiBtwEnabled: 'yes' as never }),
    ).rejects.toBeInstanceOf(StorageValidationError);
    expect((await storage.getIndex()).settings.aiBtwEnabled).toBe(true);
  });

  it('defaults the /btw system prompt for older indexes and round-trips it', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.aiBtwSystemPrompt;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const storage = createRiffStorage(area);
    expect((await storage.getIndex()).settings.aiBtwSystemPrompt).toBe('');

    await storage.updateSettings({
      aiBtwSystemPrompt: 'Chỉ trả lời bằng tiếng Anh.',
    });
    expect((await storage.getIndex()).settings.aiBtwSystemPrompt).toBe(
      'Chỉ trả lời bằng tiếng Anh.',
    );

    await storage.updateSettings({ aiBtwSystemPrompt: '' });
    expect((await storage.getIndex()).settings.aiBtwSystemPrompt).toBe('');
  });

  it('defaults the panel surface and width for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.panelSurface;
    delete legacySettings.inPagePanelWidth;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const index = await createRiffStorage(area).getIndex();

    expect(index.settings.panelSurface).toBe('side');
    expect(index.settings.inPagePanelWidth).toBe(DEFAULT_IN_PAGE_PANEL_WIDTH);
    expect(index.settings).toEqual({ ...DEFAULT_SETTINGS, uiLang: 'en' });
  });

  it('defaults Google TTS off with Kore for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.aiTtsEnabled;
    delete legacySettings.aiTtsVoice;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.settings.aiTtsEnabled).toBe(false);
    expect(index.settings.aiTtsVoice).toBe('Kore');
    expect(index.settings).toEqual({ ...DEFAULT_SETTINGS, uiLang: 'en' });
  });

  it('persists the Google TTS toggle and voice', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.updateSettings({ aiTtsEnabled: true, aiTtsVoice: 'Puck' });

    const settings = (await storage.getIndex()).settings;
    expect(settings.aiTtsEnabled).toBe(true);
    expect(settings.aiTtsVoice).toBe('Puck');

    await expect(
      storage.updateSettings({ aiTtsEnabled: 'yes' as never }),
    ).rejects.toBeInstanceOf(StorageValidationError);
    expect((await storage.getIndex()).settings.aiTtsEnabled).toBe(true);
  });

  it('accepts an unknown stored TTS voice so the resolver can default it', async () => {
    const area = createMemoryArea();
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: { ...DEFAULT_SETTINGS, aiTtsVoice: 'renamed-voice' },
    });

    const index = await createRiffStorage(area).getIndex();

    expect(index.settings.aiTtsVoice).toBe('renamed-voice');
  });

  it('defaults the TTS model to Flash-Lite for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.aiTtsModel;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const index = await createRiffStorage(area).getIndex();

    expect(index.settings.aiTtsModel).toBe('gemini-3.8-flash-lite-tts');
    expect(index.settings).toEqual({ ...DEFAULT_SETTINGS, uiLang: 'en' });
  });

  it('persists the TTS model for this and later storage instances', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.updateSettings({ aiTtsModel: 'gemini-3.8-flash-tts' });

    expect((await storage.getIndex()).settings.aiTtsModel).toBe(
      'gemini-3.8-flash-tts',
    );
    const reloaded = createRiffStorage(area);
    expect((await reloaded.getIndex()).settings.aiTtsModel).toBe(
      'gemini-3.8-flash-tts',
    );
  });

  it('accepts an unknown stored TTS model so the resolver can default it', async () => {
    const area = createMemoryArea();
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: { ...DEFAULT_SETTINGS, aiTtsModel: 'retired-tts' },
    });

    const index = await createRiffStorage(area).getIndex();

    expect(index.settings.aiTtsModel).toBe('retired-tts');
  });

  it('rejects invalid TTS model updates and keeps the saved value', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    await storage.updateSettings({ aiTtsModel: 'gemini-3.8-flash-tts' });

    for (const invalid of [42, null, {}]) {
      await expect(
        storage.updateSettings({ aiTtsModel: invalid as never }),
      ).rejects.toBeInstanceOf(StorageValidationError);
    }

    expect((await storage.getIndex()).settings.aiTtsModel).toBe(
      'gemini-3.8-flash-tts',
    );
  });

  it('defaults the live transcription provider and model for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.aiLiveProvider;
    delete legacySettings.aiLiveModel;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const index = await createRiffStorage(area).getIndex();

    expect(index.settings.aiLiveProvider).toBe('selected');
    expect(index.settings.aiLiveModel).toBe('gemini-transcribe-live-1');
    expect(index.settings).toEqual({ ...DEFAULT_SETTINGS, uiLang: 'en' });
  });

  it('persists the live transcription provider and model', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.updateSettings({
      aiLiveProvider: 'gemini',
      aiLiveModel: 'gemini-3.5-transcribe-live',
    });

    const settings = (await storage.getIndex()).settings;
    expect(settings.aiLiveProvider).toBe('gemini');
    expect(settings.aiLiveModel).toBe('gemini-3.5-transcribe-live');

    const reloaded = createRiffStorage(area);
    const reloadedSettings = (await reloaded.getIndex()).settings;
    expect(reloadedSettings.aiLiveProvider).toBe('gemini');
    expect(reloadedSettings.aiLiveModel).toBe('gemini-3.5-transcribe-live');
  });

  it('accepts unknown live provider/model values so resolvers can default them', async () => {
    const area = createMemoryArea();
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: {
        ...DEFAULT_SETTINGS,
        aiLiveProvider: 'future-live-provider',
        aiLiveModel: 'future-live-model',
      },
    });

    const index = await createRiffStorage(area).getIndex();

    expect(index.settings.aiLiveProvider).toBe('future-live-provider');
    expect(index.settings.aiLiveModel).toBe('future-live-model');
  });

  it('rejects invalid live provider/model updates and keeps the saved values', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    await storage.updateSettings({
      aiLiveProvider: 'gemini',
      aiLiveModel: 'gemini-3.5-transcribe-live',
    });

    for (const invalid of [42, null, {}]) {
      await expect(
        storage.updateSettings({ aiLiveProvider: invalid as never }),
      ).rejects.toBeInstanceOf(StorageValidationError);
      await expect(
        storage.updateSettings({ aiLiveModel: invalid as never }),
      ).rejects.toBeInstanceOf(StorageValidationError);
    }

    const settings = (await storage.getIndex()).settings;
    expect(settings.aiLiveProvider).toBe('gemini');
    expect(settings.aiLiveModel).toBe('gemini-3.5-transcribe-live');
  });

  it('defaults the on-device listening engine for older indexes', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.aiLivePreferAi;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const index = await createRiffStorage(area).getIndex();

    expect(index.settings.aiLivePreferAi).toBe(false);
    expect(index.settings).toEqual({ ...DEFAULT_SETTINGS, uiLang: 'en' });
  });

  it('keeps Gemini for older indexes that pinned the live provider', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
      aiLiveProvider: 'gemini',
    };
    delete legacySettings.aiLivePreferAi;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });

    const index = await createRiffStorage(area).getIndex();

    expect(index.settings.aiLivePreferAi).toBe(true);
    expect(index.settings.uiLang).toBe('en');
  });

  it('never rewrites an explicitly stored engine preference', async () => {
    const area = createMemoryArea();
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: {
        ...DEFAULT_SETTINGS,
        aiLiveProvider: 'gemini',
        aiLivePreferAi: false,
      },
    });

    const index = await createRiffStorage(area).getIndex();

    expect(index.settings.aiLivePreferAi).toBe(false);
  });

  it('persists the preferred listening engine', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.updateSettings({ aiLivePreferAi: true });
    expect((await storage.getIndex()).settings.aiLivePreferAi).toBe(true);

    const reloaded = createRiffStorage(area);
    expect((await reloaded.getIndex()).settings.aiLivePreferAi).toBe(true);
  });

  it('rejects a non-boolean engine preference and keeps the saved value', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    await storage.updateSettings({ aiLivePreferAi: true });

    for (const invalid of ['yes', 1, null, {}]) {
      await expect(
        storage.updateSettings({ aiLivePreferAi: invalid as never }),
      ).rejects.toBeInstanceOf(StorageValidationError);
    }

    expect((await storage.getIndex()).settings.aiLivePreferAi).toBe(true);
  });

  it('stores the optional TinyASR switch, defaulting older indexes off', async () => {
    const area = createMemoryArea();
    const legacySettings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
    };
    delete legacySettings.aiLiveTinyasr;
    area.data.set(INDEX_KEY, {
      version: 1,
      videoIds: [],
      settings: legacySettings,
    });
    const legacy = await createRiffStorage(area).getIndex();
    expect(legacy.settings.aiLiveTinyasr).toBe(false);

    const storage = createRiffStorage(area);
    await storage.updateSettings({ aiLiveTinyasr: true });
    expect((await storage.getIndex()).settings.aiLiveTinyasr).toBe(true);
    for (const invalid of ['yes', 1, null, {}]) {
      await expect(
        storage.updateSettings({ aiLiveTinyasr: invalid as never }),
      ).rejects.toBeInstanceOf(StorageValidationError);
    }
    expect((await storage.getIndex()).settings.aiLiveTinyasr).toBe(true);
  });

  it('resets a corrupt index safely when there are no videos', async () => {
    const area = createMemoryArea();
    area.data.set(INDEX_KEY, 'not-an-index');

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index).toEqual(createDefaultIndex());
    expect(area.data.get(INDEX_KEY)).toEqual(index);
  });

  it('filters corrupt video records out of the rebuilt index', async () => {
    const area = createMemoryArea();
    area.data.set(videoKey(VIDEO_A), video(VIDEO_A));
    area.data.set(videoKey(VIDEO_B), { videoId: VIDEO_B, transcript: [] });
    area.data.set(progressKey(VIDEO_A), progress({ lastOpenedAt: NOW }));

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.videoIds).toEqual([VIDEO_A]);
  });

  it('deletes invalid, legacy, and mismatched video records during rebuild', async () => {
    const area = createMemoryArea();
    area.data.set(INDEX_KEY, { version: 0, videoIds: [] });
    area.data.set(videoKey(VIDEO_A), video(VIDEO_A));
    area.data.set(videoKey('short'), video('short'));
    // Schema-valid record stored under the wrong key: unusable as VIDEO_B.
    area.data.set(videoKey(VIDEO_B), video(VIDEO_C));
    area.data.set(videoKey(VIDEO_C), { ...video(VIDEO_C), title: 42 });
    area.data.set(progressKey(VIDEO_A), progress({ lastOpenedAt: NOW }));

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.videoIds).toEqual([VIDEO_A]);
    expect([...area.data.keys()].filter((key) => key.startsWith('video:'))).toEqual([
      videoKey(VIDEO_A),
    ]);
  });

  it('does not persist a rebuild when the index read failed transiently', async () => {
    const area = createMemoryArea();
    const oldIndex = { version: 0, videoIds: [] };
    area.data.set(INDEX_KEY, oldIndex);
    area.data.set(videoKey(VIDEO_A), video(VIDEO_A));

    const originalGet = area.get;
    let failNextIndexRead = true;
    area.get = async (keys?: string | string[] | null) => {
      if (failNextIndexRead && keys === INDEX_KEY) {
        failNextIndexRead = false;
        throw new Error('transient storage failure');
      }
      return originalGet(keys);
    };

    const storage = createRiffStorage(area);
    const index = await storage.getIndex();

    expect(index.videoIds).toEqual([VIDEO_A]);
    expect(area.data.get(INDEX_KEY)).toEqual(oldIndex);
  });
});

describe('removeVideo', () => {
  it('removes the video, progress, and index entry', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.putVideo(video(VIDEO_A));
    await storage.putVideo(video(VIDEO_B));
    storage.enqueueProgress(VIDEO_A, progress());
    await storage.flush();

    await storage.removeVideo(VIDEO_A);

    expect(await storage.getVideo(VIDEO_A)).toBeNull();
    expect(await storage.getProgress(VIDEO_A)).toBeNull();
    expect(area.data.has(videoKey(VIDEO_A))).toBe(false);
    expect(area.data.has(progressKey(VIDEO_A))).toBe(false);
    expect((await storage.getIndex()).videoIds).toEqual([VIDEO_B]);
  });
});

describe('AI translation cache', () => {
  const CACHE_KEY = 'opencode-go|deepseek-v4.1-flash|high|1234abcd';
  const aiVideoId = (index: number) => `v${String(index).padStart(10, '0')}`;

  it('round-trips entries under the per-video key', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area, { now: () => NOW });

    await storage.putAiTranslations(VIDEO_A, {
      [CACHE_KEY]: { translation: 'xin chào', at: NOW },
    });

    expect(area.data.has(aiTranslationKey(VIDEO_A))).toBe(true);
    expect(await storage.getAiTranslations(VIDEO_A)).toEqual({
      version: 1,
      updatedAt: NOW,
      entries: {
        [CACHE_KEY]: { translation: 'xin chào', at: NOW },
      },
    });
    expect(await storage.getAiTranslations(VIDEO_B)).toBeNull();
  });

  it('merges new entries and refreshes updatedAt', async () => {
    const area = createMemoryArea();
    let clock = NOW;
    const storage = createRiffStorage(area, { now: () => clock });

    await storage.putAiTranslations(VIDEO_A, {
      first: { translation: 'một', at: clock },
    });
    clock += DAY;
    await storage.putAiTranslations(VIDEO_A, {
      second: { translation: 'hai', at: clock },
    });

    const cache = await storage.getAiTranslations(VIDEO_A);
    expect(cache?.updatedAt).toBe(clock);
    expect(Object.keys(cache?.entries ?? {}).sort()).toEqual([
      'first',
      'second',
    ]);
  });

  it('drops entries older than 30 days on read', async () => {
    const area = createMemoryArea();
    let clock = NOW;
    const storage = createRiffStorage(area, { now: () => clock });

    await storage.putAiTranslations(VIDEO_A, {
      [CACHE_KEY]: { translation: 'xin chào', at: clock },
    });

    clock = NOW + AI_TRANSLATION_TTL_MS - 1;
    expect(await storage.getAiTranslations(VIDEO_A)).not.toBeNull();

    clock = NOW + AI_TRANSLATION_TTL_MS;
    expect(await storage.getAiTranslations(VIDEO_A)).toBeNull();
    expect(area.data.has(aiTranslationKey(VIDEO_A))).toBe(false);
  });

  it('drops invalid cache documents and removes the key', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area, { now: () => NOW });
    area.data.set(aiTranslationKey(VIDEO_A), {
      version: 2,
      updatedAt: NOW,
      entries: {},
    });

    expect(await storage.getAiTranslations(VIDEO_A)).toBeNull();
    expect(area.data.has(aiTranslationKey(VIDEO_A))).toBe(false);
  });

  it('treats a future timestamp as expired', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area, { now: () => NOW });
    area.data.set(aiTranslationKey(VIDEO_A), {
      version: 1,
      updatedAt: NOW,
      entries: { [CACHE_KEY]: { translation: 'xin chào', at: NOW + 1 } },
    });

    expect(await storage.getAiTranslations(VIDEO_A)).toBeNull();
    expect(area.data.has(aiTranslationKey(VIDEO_A))).toBe(false);
  });

  it('caps entries per video, keeping the newest', async () => {
    const area = createMemoryArea();
    let clock = NOW;
    const storage = createRiffStorage(area, { now: () => clock });

    const entries: Record<string, AiTranslationEntry> = {};
    for (let index = 0; index < MAX_AI_TRANSLATION_ENTRIES; index += 1) {
      entries[`entry-${index}`] = {
        translation: `bản dịch ${index}`,
        at: clock,
      };
    }
    await storage.putAiTranslations(VIDEO_A, entries);

    clock += 1;
    await storage.putAiTranslations(VIDEO_A, {
      newest: { translation: 'mới nhất', at: clock },
    });

    const cache = await storage.getAiTranslations(VIDEO_A);
    expect(Object.keys(cache?.entries ?? {})).toHaveLength(
      MAX_AI_TRANSLATION_ENTRIES,
    );
    expect(cache?.entries.newest).toEqual({
      translation: 'mới nhất',
      at: clock,
    });
    expect(cache?.entries[`entry-${MAX_AI_TRANSLATION_ENTRIES - 1}`]).toBeUndefined();
  });

  it('caps the number of video cache documents', async () => {
    const area = createMemoryArea();
    let clock = NOW;
    const storage = createRiffStorage(area, { now: () => clock });

    for (let index = 0; index <= MAX_AI_TRANSLATION_VIDEOS; index += 1) {
      clock += 1000;
      await storage.putAiTranslations(aiVideoId(index), {
        [CACHE_KEY]: { translation: `bản dịch ${index}`, at: clock },
      });
    }

    const cacheKeys = [...area.data.keys()].filter((key) =>
      key.startsWith('ai-translation:'),
    );
    expect(cacheKeys).toHaveLength(MAX_AI_TRANSLATION_VIDEOS);
    expect(area.data.has(aiTranslationKey(aiVideoId(0)))).toBe(false);
    expect(
      area.data.has(aiTranslationKey(aiVideoId(MAX_AI_TRANSLATION_VIDEOS))),
    ).toBe(true);
  });

  it('evicts the oldest cache document when the area is at quota', async () => {
    const area = createMemoryArea();
    let clock = NOW;
    const storage = createRiffStorage(area, { now: () => clock });

    await storage.putAiTranslations(VIDEO_A, {
      [CACHE_KEY]: { translation: 'cũ', at: clock },
    });
    clock += DAY;
    area.failNextSetWithQuota = true;
    await storage.putAiTranslations(VIDEO_B, {
      [CACHE_KEY]: { translation: 'mới', at: clock },
    });

    expect(area.data.has(aiTranslationKey(VIDEO_A))).toBe(false);
    expect(await storage.getAiTranslations(VIDEO_B)).not.toBeNull();
  });

  it('removes the cache with its video', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area, { now: () => NOW });

    await storage.putVideo(video(VIDEO_A));
    await storage.putAiTranslations(VIDEO_A, {
      [CACHE_KEY]: { translation: 'xin chào', at: NOW },
    });
    await storage.removeVideo(VIDEO_A);

    expect(area.data.has(aiTranslationKey(VIDEO_A))).toBe(false);
  });

  it('clears only AI translation caches', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area, { now: () => NOW });

    await storage.putVideo(video(VIDEO_A));
    await storage.setAiKey('opencode-go', 'secret');
    await storage.putAiTranslations(VIDEO_A, {
      [CACHE_KEY]: { translation: 'xin chào', at: NOW },
    });
    await storage.putAiTranslations(VIDEO_B, {
      [CACHE_KEY]: { translation: 'tạm biệt', at: NOW },
    });

    await storage.clearAiTranslations();

    expect(area.data.has(aiTranslationKey(VIDEO_A))).toBe(false);
    expect(area.data.has(aiTranslationKey(VIDEO_B))).toBe(false);
    expect(await storage.getAiKey('opencode-go')).toBe('secret');
    expect(await storage.getVideo(VIDEO_A)).not.toBeNull();
  });

  it('rejects an invalid video id or cache entry', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area, { now: () => NOW });

    await expect(storage.getAiTranslations('bad')).rejects.toBeInstanceOf(
      StorageValidationError,
    );
    await expect(
      storage.putAiTranslations(VIDEO_A, {
        [CACHE_KEY]: { translation: '', at: NOW },
      }),
    ).rejects.toBeInstanceOf(StorageValidationError);
  });
});

describe('AI answer cache', () => {
  const CACHE_KEY = 'opencode-go|deepseek-v4.1-flash|high|1234abcd';
  const EXPLAIN_KEY =
    'opencode-go\u0000model\u0000high\u0000https://api.example/v1\u0000explain\u0000Hello world.';
  const READER_KEY =
    'opencode-go\u0000model\u0000high\u0000https://api.example/v1\u0000reader-paragraph\u0000A paragraph.';

  it('round-trips one answer per identity', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area, { now: () => NOW });

    await storage.putAiAnswer(EXPLAIN_KEY, 'Nghĩa: xin chào.');
    await storage.putAiAnswer(READER_KEY, 'Một đoạn văn.');

    expect(area.data.has(aiAnswerKey(EXPLAIN_KEY))).toBe(true);
    expect(area.data.has(aiAnswerKey(READER_KEY))).toBe(true);
    expect(isAiAnswerKey(aiAnswerKey(EXPLAIN_KEY))).toBe(true);
    expect(await storage.getAiAnswer(EXPLAIN_KEY)).toBe('Nghĩa: xin chào.');
    expect(await storage.getAiAnswer(READER_KEY)).toBe('Một đoạn văn.');
    expect(
      await storage.getAiAnswer('another\u0000identity'),
    ).toBeNull();
  });

  it('drops answers older than 30 days on read', async () => {
    const area = createMemoryArea();
    let clock = NOW;
    const storage = createRiffStorage(area, { now: () => clock });

    await storage.putAiAnswer(EXPLAIN_KEY, 'Nghĩa: xin chào.');
    clock = NOW + AI_ANSWER_TTL_MS - 1;
    expect(await storage.getAiAnswer(EXPLAIN_KEY)).not.toBeNull();

    clock = NOW + AI_ANSWER_TTL_MS;
    expect(await storage.getAiAnswer(EXPLAIN_KEY)).toBeNull();
    expect(area.data.has(aiAnswerKey(EXPLAIN_KEY))).toBe(false);
  });

  it('treats a hash collision as a miss instead of a wrong answer', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area, { now: () => NOW });
    area.data.set(aiAnswerKey(EXPLAIN_KEY), {
      key: 'some other identity',
      text: 'Câu trả lời của câu khác.',
      at: NOW,
    });

    expect(await storage.getAiAnswer(EXPLAIN_KEY)).toBeNull();
    expect(area.data.has(aiAnswerKey(EXPLAIN_KEY))).toBe(false);
  });

  it('caps answers globally, keeping the newest', async () => {
    const area = createMemoryArea();
    let clock = NOW;
    const storage = createRiffStorage(area, { now: () => clock });

    for (let index = 0; index < MAX_AI_ANSWERS; index += 1) {
      clock += 1;
      await storage.putAiAnswer(`answer-${index}`, `câu trả lời ${index}`);
    }

    clock += 1;
    await storage.putAiAnswer('newest', 'mới nhất');

    const answerKeys = [...area.data.keys()].filter(isAiAnswerKey);
    expect(answerKeys).toHaveLength(MAX_AI_ANSWERS);
    expect(area.data.has(aiAnswerKey('answer-0'))).toBe(false);
    expect(area.data.has(aiAnswerKey('newest'))).toBe(true);
  });

  it('evicts the oldest answer when the area is at quota', async () => {
    const area = createMemoryArea();
    let clock = NOW;
    const storage = createRiffStorage(area, { now: () => clock });

    await storage.putAiAnswer('old', 'cũ');
    clock += DAY;
    area.failNextSetWithQuota = true;
    await storage.putAiAnswer('new', 'mới');

    expect(area.data.has(aiAnswerKey('old'))).toBe(false);
    expect(await storage.getAiAnswer('new')).toBe('mới');
  });

  it('clears only answers', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area, { now: () => NOW });

    await storage.setAiKey('opencode-go', 'secret');
    await storage.putAiTranslations(VIDEO_A, {
      [CACHE_KEY]: { translation: 'xin chào', at: NOW },
    });
    await storage.putAiAnswer(EXPLAIN_KEY, 'Nghĩa: xin chào.');

    await storage.clearAiAnswers();

    expect(area.data.has(aiAnswerKey(EXPLAIN_KEY))).toBe(false);
    expect(area.data.has(aiTranslationKey(VIDEO_A))).toBe(true);
    expect(await storage.getAiKey('opencode-go')).toBe('secret');
  });

  it('rejects an empty key or answer', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area, { now: () => NOW });

    await expect(storage.getAiAnswer('   ')).rejects.toBeInstanceOf(
      StorageValidationError,
    );
    await expect(
      storage.putAiAnswer(EXPLAIN_KEY, ''),
    ).rejects.toBeInstanceOf(StorageValidationError);
  });
});

describe('AI cache limit overrides', () => {
  const aiVideoId = (index: number) => `v${String(index).padStart(10, '0')}`;

  it('applies caller caps and TTL to translations and answers', async () => {
    const area = createMemoryArea();
    let clock = NOW;
    const storage = createRiffStorage(area, {
      now: () => clock,
      limits: {
        maxAiTranslationVideos: 2,
        maxAiTranslationEntries: 2,
        maxAiAnswers: 2,
        aiCacheTtlMs: DAY,
      },
    });

    await storage.putAiTranslations(VIDEO_A, {
      one: { translation: 'một', at: clock },
    });
    clock += 1;
    await storage.putAiTranslations(VIDEO_A, {
      two: { translation: 'hai', at: clock },
    });
    clock += 1;
    await storage.putAiTranslations(VIDEO_A, {
      three: { translation: 'ba', at: clock },
    });
    const translations = await storage.getAiTranslations(VIDEO_A);
    expect(Object.keys(translations?.entries ?? {}).sort()).toEqual([
      'three',
      'two',
    ]);

    clock += 1;
    await storage.putAiAnswer('one', 'câu một');
    clock += 1;
    await storage.putAiAnswer('two', 'câu hai');
    clock += 1;
    await storage.putAiAnswer('three', 'câu ba');
    expect(area.data.has(aiAnswerKey('one'))).toBe(false);
    expect(await storage.getAiAnswer('three')).toBe('câu ba');

    clock += DAY;
    expect(await storage.getAiTranslations(VIDEO_A)).toBeNull();
    expect(await storage.getAiAnswer('three')).toBeNull();
  });

  it('caps translation documents at the caller limit', async () => {
    const area = createMemoryArea();
    let clock = NOW;
    const storage = createRiffStorage(area, {
      now: () => clock,
      limits: { maxAiTranslationVideos: 2 },
    });

    for (let index = 0; index < 3; index += 1) {
      clock += 1;
      await storage.putAiTranslations(aiVideoId(index), {
        entry: { translation: `bản dịch ${index}`, at: clock },
      });
    }

    const cacheKeys = [...area.data.keys()].filter((key) =>
      key.startsWith('ai-translation:'),
    );
    expect(cacheKeys).toHaveLength(2);
    expect(area.data.has(aiTranslationKey(aiVideoId(0)))).toBe(false);
  });
});

/** A journey written the only way there is: with its play half. */
function putGame(
  storage: RiffStorage,
  profile: DictationGameProfile,
  play: DictationGamePlay = createDefaultDictationGamePlay(),
): Promise<void> {
  return storage.updateDictationGame(() => ({ profile, play }));
}

describe('dictation game profile', () => {
  function gameProfile(
    overrides: Partial<DictationGameProfile> = {},
  ): DictationGameProfile {
    return {
      ...createDefaultDictationGameProfile(NOW),
      level: 7,
      xp: 120,
      streak: 3,
      bestStreak: 9,
      totalSentences: 42,
      totalPerfect: 5,
      journey: {
        tribulation: 27,
        runs: 1,
        scriptures: ['chapter-1', 'chapter-2', 'chapter-3'],
        ngos: ['ngo-1', 'ngo-27'],
      },
      ...overrides,
    };
  }

  it('round-trips a valid profile under its own key', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    const profile = gameProfile();

    await putGame(storage, profile);

    expect(DICTATION_GAME_KEY).toBe('game:dictation');
    expect(await storage.getDictationGame()).toEqual(profile);
    expect(area.data.get(DICTATION_GAME_KEY)).toEqual(profile);
    // The game profile is global and never touches the index or video keys.
    expect(area.data.has(INDEX_KEY)).toBe(false);
    expect(area.data.has(videoKey(VIDEO_A))).toBe(false);
  });

  it('returns null and drops malformed records', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    const valid = gameProfile();
    const broken: unknown[] = [
      null,
      { ...valid, level: 0 },
      { ...valid, level: 100 },
      { ...valid, version: 2 },
      { ...valid, journey: { ...valid.journey, tribulation: 82 } },
      { ...valid, journey: { ...valid.journey, ngos: ['orb-1'] } },
      { ...valid, journey: { ...valid.journey, scriptures: ['chapter-10'] } },
      { ...valid, orbs: 7 },
      // A v1.31 7-orb profile is not migrated.
      {
        version: 1,
        level: 1,
        xp: 0,
        orbs: 7,
        streak: 0,
        bestStreak: 0,
        totalSentences: 1,
        totalPerfect: 0,
        summons: 0,
        updatedAt: NOW,
      },
    ];

    for (const value of broken) {
      area.data.set(DICTATION_GAME_KEY, value);
      expect(await storage.getDictationGame()).toBeNull();
      expect(area.data.has(DICTATION_GAME_KEY)).toBe(false);
    }
  });

  it('round-trips Quyển 2 ids next to Quyển 1 ids', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    const profile = gameProfile({
      journey: {
        tribulation: 9,
        runs: 1,
        scriptures: ['chapter-1', 'final', 'q2-chapter-1', 'q2-final'],
        ngos: ['ngo-1', 'ngo-81', 'q2-ngo-1', 'q2-ngo-81'],
      },
    });

    await putGame(storage, profile);

    expect(await storage.getDictationGame()).toEqual(profile);
  });

  it('round-trips Quyển 3 ids next to Quyển 1 and 2 ids', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    const profile = gameProfile({
      journey: {
        tribulation: 9,
        runs: 2,
        scriptures: [
          'chapter-1',
          'q2-final',
          'q3-chapter-1',
          'q3-chapter-9',
          'q3-final',
        ],
        ngos: ['ngo-1', 'q2-ngo-81', 'q3-ngo-1', 'q3-ngo-81'],
      },
    });

    await putGame(storage, profile);

    expect(await storage.getDictationGame()).toEqual(profile);
  });

  it('still reads a profile saved before Quyển 3 shipped', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    const profile = gameProfile({
      journey: {
        tribulation: 81,
        runs: 2,
        scriptures: ['chapter-1', 'final', 'q2-chapter-1', 'q2-final'],
        ngos: ['ngo-1', 'ngo-81', 'q2-ngo-1', 'q2-ngo-81'],
      },
    });
    area.data.set(DICTATION_GAME_KEY, profile);

    expect(await storage.getDictationGame()).toEqual(profile);
  });

  it('holds the whole collection of every shipped volume', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    const full = unlockAllDictationGameProfile(gameProfile(), NOW);
    // Every volume holds its chapter pages plus one summary page.
    const pageCount = DICTATION_GAME_VOLUMES.reduce(
      (sum, volume) => sum + volume.scriptures.length + 1,
      0,
    );
    const ngoCount = DICTATION_GAME_VOLUMES.reduce(
      (sum, volume) => sum + volume.ngos.length,
      0,
    );

    expect(full.journey.scriptures).toHaveLength(pageCount);
    expect(full.journey.ngos).toHaveLength(ngoCount);
    await putGame(storage, full);

    expect(await storage.getDictationGame()).toEqual(full);
  });

  it('rejects ids of unshipped volumes, malformed ids and duplicates', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    const valid = gameProfile();
    const withScriptures = (scriptures: string[]) => ({
      ...valid,
      journey: { ...valid.journey, scriptures },
    });
    const withNgos = (ngos: string[]) => ({
      ...valid,
      journey: { ...valid.journey, ngos },
    });
    const broken: unknown[] = [
      withScriptures([`q${DICTATION_GAME_VOLUME_COUNT + 1}-chapter-1`]),
      withScriptures([`q${DICTATION_GAME_VOLUME_COUNT + 1}-final`]),
      withScriptures(['q3-chapter-10']),
      withScriptures(['q3-chapter-0']),
      withScriptures(['q3-final', 'q3-final']),
      withScriptures(['q3-ngo-1']),
      withScriptures(['q1-final']),
      withScriptures(['q2-chapter-10']),
      withScriptures(['q2-chapter-0']),
      withScriptures(['Q2-final']),
      withScriptures(['q2-final ']),
      withScriptures(['q2final']),
      withScriptures(['q2-ngo-1']),
      withScriptures(['q2-final', 'q2-final']),
      withNgos([`q${DICTATION_GAME_VOLUME_COUNT + 1}-ngo-1`]),
      withNgos(['q3-ngo-0']),
      withNgos(['q3-ngo-82']),
      withNgos(['q3-chapter-1']),
      withNgos(['q3-ngo-5', 'q3-ngo-5']),
      withNgos(['q2-ngo-0']),
      withNgos(['q2-ngo-82']),
      withNgos(['q2-ngo-01']),
      withNgos(['q2-chapter-1']),
      withNgos(['q2-ngo-5', 'q2-ngo-5']),
    ];

    for (const value of broken) {
      area.data.set(DICTATION_GAME_KEY, value);
      expect(await storage.getDictationGame()).toBeNull();
      expect(area.data.has(DICTATION_GAME_KEY)).toBe(false);
      await expect(
        putGame(storage, value as DictationGameProfile),
      ).rejects.toBeInstanceOf(StorageValidationError);
    }
  });

  it('rejects an invalid write without touching the saved profile', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    const profile = gameProfile();
    await putGame(storage, profile);

    await expect(
      putGame(storage, { ...profile, level: 100 }),
    ).rejects.toBeInstanceOf(StorageValidationError);
    await expect(
      putGame(storage, {
        ...profile,
        journey: { ...profile.journey, tribulation: -1 },
      }),
    ).rejects.toBeInstanceOf(StorageValidationError);

    expect(await storage.getDictationGame()).toEqual(profile);
  });

  it('reports a failed read instead of pretending the profile is missing', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    await putGame(storage, gameProfile());

    const originalGet = area.get;
    area.get = async (keys?: string | string[] | null) => {
      if (keys === DICTATION_GAME_KEY) {
        throw new Error('transient storage failure');
      }
      return originalGet(keys);
    };

    await expect(storage.getDictationGame()).rejects.toBeInstanceOf(
      StorageReadError,
    );
    expect(area.data.has(DICTATION_GAME_KEY)).toBe(true);
  });
});

describe('dictation game play state', () => {
  const profile = (): DictationGameProfile => ({
    ...createDefaultDictationGameProfile(NOW),
    level: 7,
    xp: 120,
    journey: {
      tribulation: 8,
      runs: 0,
      scriptures: ['chapter-1'],
      ngos: ['ngo-1', 'ngo-2'],
    },
  });
  const play = (): DictationGamePlay => ({
    version: 1,
    rage: 55,
    bossDamage: 120,
    tiers: { 'ngo-1': 'rare', 'ngo-2': 'epic' },
  });

  it('loads a journey stored before the play state unchanged, writing nothing', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    area.data.set(DICTATION_GAME_KEY, profile());

    expect(await storage.getDictationGameState()).toEqual({
      profile: profile(),
      play: createDefaultDictationGamePlay(),
    });
    expect(area.setCalls).toEqual([]);
  });

  it('round-trips the play state, written with the journey in one set', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await putGame(storage, profile(), play());

    expect(DICTATION_GAME_PLAY_KEY).toBe('game:play');
    expect(area.setCalls).toEqual([
      [DICTATION_GAME_KEY, DICTATION_GAME_PLAY_KEY],
    ]);
    expect(await storage.getDictationGameState()).toEqual({
      profile: profile(),
      play: play(),
    });
  });

  it('keeps game:dictation in the exact shape an older build reads', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await putGame(storage, profile(), play());
    const stored = area.data.get(DICTATION_GAME_KEY) as DictationGameProfile;

    expect(Object.keys(stored).sort()).toEqual([
      'bestStreak',
      'journey',
      'level',
      'streak',
      'totalPerfect',
      'totalSentences',
      'updatedAt',
      'version',
      'xp',
    ]);
    expect(Object.keys(stored.journey).sort()).toEqual([
      'ngos',
      'runs',
      'scriptures',
      'tribulation',
    ]);
    expect(stored.version).toBe(1);
  });

  /** Written by the engine that still had daily quests (002a24c). */
  const questEraGame = () => ({
    profile: {
      version: 1 as const,
      level: 6,
      xp: 320,
      streak: 9,
      bestStreak: 9,
      totalSentences: 11,
      totalPerfect: 5,
      journey: {
        tribulation: 8,
        runs: 0,
        scriptures: [],
        ngos: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `ngo-${n}` as const),
      },
      updatedAt: 1797991202000,
    },
    play: {
      version: 1 as const,
      rage: 56,
      bossDamage: 364,
      tiers: {
        'ngo-1': 'epic' as const,
        'ngo-2': 'epic' as const,
        'ngo-3': 'epic' as const,
        'ngo-4': 'rare' as const,
        'ngo-5': 'epic' as const,
        'ngo-6': 'rare' as const,
        'ngo-7': 'epic' as const,
        'ngo-8': 'rare' as const,
      },
      days: 2,
      week: ['2026-12-22', '2026-12-23'],
      quests: {
        day: '2026-12-23',
        sentences: 2,
        combo: 0,
        run: 0,
        cards: 0,
      },
    },
  });

  it('loads a record with the daily quest fields, then writes them away', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    const old = questEraGame();
    const { days, week, quests, ...kept } = old.play;
    area.data.set(DICTATION_GAME_KEY, old.profile);
    area.data.set(DICTATION_GAME_PLAY_KEY, old.play);

    expect(await storage.getDictationGameState()).toEqual({
      profile: old.profile,
      play: kept,
    });
    expect(area.setCalls).toEqual([]);

    await storage.updateDictationGame((stored) => ({
      profile: stored.profile!,
      play: stored.play,
    }));
    expect(area.data.get(DICTATION_GAME_PLAY_KEY)).toStrictEqual(kept);
  });

  it('reads a broken game:play as fresh and never touches the journey', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    const broken: unknown[] = [
      null,
      'play',
      { ...play(), version: 2 },
      { ...play(), armed: 'clone' },
      { ...play(), rage: 101 },
      { ...play(), bossDamage: 400 },
      { ...play(), tiers: { 'orb-1': 'rare' } },
      { ...play(), tiers: { 'ngo-1': 'common' } },
    ];

    for (const value of broken) {
      area.data.set(DICTATION_GAME_KEY, profile());
      area.data.set(DICTATION_GAME_PLAY_KEY, value);

      expect(await storage.getDictationGameState()).toEqual({
        profile: profile(),
        play: createDefaultDictationGamePlay(),
      });
      expect(area.data.get(DICTATION_GAME_KEY)).toEqual(profile());
      expect(area.setCalls).toEqual([]);
    }
  });

  it('keeps tiers only for cards the journey holds', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    const stray: DictationGamePlay = {
      ...play(),
      tiers: { 'ngo-1': 'rare', 'ngo-40': 'epic' },
    };

    await putGame(storage, profile(), stray);
    expect(
      (area.data.get(DICTATION_GAME_PLAY_KEY) as DictationGamePlay).tiers,
    ).toEqual({ 'ngo-1': 'rare' });

    area.data.set(DICTATION_GAME_PLAY_KEY, stray);
    expect((await storage.getDictationGameState()).play.tiers).toEqual({
      'ngo-1': 'rare',
    });
    // An older build's Xoá hành trình leaves game:play behind.
    area.data.delete(DICTATION_GAME_KEY);
    expect((await storage.getDictationGameState()).play.tiers).toEqual({});
  });

  it('writes neither key when either half is invalid or the update declines', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await expect(
      putGame(storage, profile(), { ...play(), rage: 200 }),
    ).rejects.toBeInstanceOf(StorageValidationError);
    await storage.updateDictationGame(() => null);

    expect(area.setCalls).toEqual([]);
  });

  it('writes nothing when the play state cannot be read', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    const originalGet = area.get;
    area.get = async (keys?: string | string[] | null) => {
      if (keys === DICTATION_GAME_PLAY_KEY) {
        throw new Error('transient storage failure');
      }
      return originalGet(keys);
    };
    const update = vi.fn(() => null);

    await expect(storage.updateDictationGame(update)).rejects.toBeInstanceOf(
      StorageReadError,
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('tells watchers about either game key and nothing else', () => {
    const area = createMemoryArea();
    const listeners = new Set<(changes: Record<string, unknown>) => void>();
    area.onChanged = {
      addListener: (listener) => listeners.add(listener),
      removeListener: (listener) => listeners.delete(listener),
    };
    const heard = vi.fn();
    const stop = createRiffStorage(area).watchDictationGame(heard);

    for (const listener of listeners) {
      listener({ [INDEX_KEY]: {} });
      listener({ [DICTATION_GAME_KEY]: {} });
      listener({ [DICTATION_GAME_PLAY_KEY]: {} });
    }

    expect(heard).toHaveBeenCalledTimes(2);
    stop();
    expect(listeners.size).toBe(0);
  });

  it('tells settings watchers about index writes and nothing else', () => {
    const area = createMemoryArea();
    const listeners = new Set<(changes: Record<string, unknown>) => void>();
    area.onChanged = {
      addListener: (listener) => listeners.add(listener),
      removeListener: (listener) => listeners.delete(listener),
    };
    const heard = vi.fn();
    const stop = createRiffStorage(area).watchSettings(heard);

    for (const listener of listeners) {
      listener({ [DICTATION_GAME_KEY]: {} });
      listener({ [INDEX_KEY]: {} });
      listener({ [progressKey(VIDEO_A)]: {} });
    }

    expect(heard).toHaveBeenCalledTimes(1);
    stop();
    expect(listeners.size).toBe(0);
  });
});

describe('getRiffStorage', () => {
  it('refuses to bind when chrome.storage.local is unavailable', () => {
    expect(() => getRiffStorage()).toThrow(/chrome\.storage\.local/);
  });
});

describe('transcript cache freshness', () => {
  const recordAt = (fetchedAt: number, parserVersion = PARSER_VERSION): VideoRecord =>
    video(VIDEO_A, { transcript: transcript({ fetchedAt, parserVersion }) });

  it('accepts a fresh transcript from the same parser version', () => {
    expect(isTranscriptFresh(recordAt(NOW - DAY), NOW, PARSER_VERSION)).toBe(true);
  });

  it('expires once the transcript is seven days old', () => {
    expect(
      isTranscriptFresh(recordAt(NOW - TRANSCRIPT_TTL_MS + 1), NOW, PARSER_VERSION),
    ).toBe(true);
    expect(
      isTranscriptFresh(recordAt(NOW - TRANSCRIPT_TTL_MS), NOW, PARSER_VERSION),
    ).toBe(false);
    expect(
      isTranscriptFresh(recordAt(NOW - TRANSCRIPT_TTL_MS - 1), NOW, PARSER_VERSION),
    ).toBe(false);
  });

  it('rejects a different parser version even when the record is fresh', () => {
    expect(isTranscriptFresh(recordAt(NOW), NOW, PARSER_VERSION + 1)).toBe(false);
  });

  it('treats a future fetchedAt as stale', () => {
    expect(isTranscriptFresh(recordAt(NOW + 1), NOW, PARSER_VERSION)).toBe(false);
  });

  it('never treats an empty transcript as a fresh cache', () => {
    expect(
      isTranscriptFresh(
        video(VIDEO_A, { transcript: transcript({ segments: [] }) }),
        NOW,
        PARSER_VERSION,
      ),
    ).toBe(false);
  });

  it('uses the injected clock through the storage adapter', () => {
    const storage = createRiffStorage(createMemoryArea(), { now: () => NOW });

    expect(storage.isFresh(recordAt(NOW - DAY), PARSER_VERSION)).toBe(true);
    expect(storage.isFresh(recordAt(NOW - TRANSCRIPT_TTL_MS), PARSER_VERSION)).toBe(false);
  });
});

describe('quota eviction', () => {
  async function saveWithLastOpened(
    storage: ReturnType<typeof createRiffStorage>,
    videoId: string,
    lastOpenedAt: number,
  ): Promise<void> {
    await storage.putVideo(video(videoId));
    storage.enqueueProgress(videoId, progress({ lastOpenedAt }));
    await storage.flush();
  }

  it('evicts the least recently opened video when the video cap is exceeded', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area, { limits: { maxVideos: 2 } });

    await saveWithLastOpened(storage, VIDEO_A, NOW - 2 * DAY);
    await saveWithLastOpened(storage, VIDEO_B, NOW - DAY);
    await saveWithLastOpened(storage, VIDEO_C, NOW);

    expect(await storage.getVideo(VIDEO_A)).toBeNull();
    expect(await storage.getProgress(VIDEO_A)).toBeNull();
    expect(await storage.getVideo(VIDEO_B)).toEqual(video(VIDEO_B));
    expect(await storage.getVideo(VIDEO_C)).toEqual(video(VIDEO_C));
    expect((await storage.getIndex()).videoIds).toEqual([VIDEO_B, VIDEO_C]);
  });

  it('never evicts the active video while updating it', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area, { limits: { maxVideos: 1 } });

    await saveWithLastOpened(storage, VIDEO_A, NOW - DAY);
    await storage.putVideo({ ...video(VIDEO_A), title: 'Updated title' });

    expect((await storage.getVideo(VIDEO_A))?.title).toBe('Updated title');
    expect((await storage.getIndex()).videoIds).toEqual([VIDEO_A]);
  });

  it('evicts by the byte budget, keeping the current video', async () => {
    const area = createMemoryArea();
    const unit = videoKey(VIDEO_A).length + JSON.stringify(video(VIDEO_A)).length;
    const storage = createRiffStorage(area, {
      limits: { maxVideoBytes: unit * 2 },
    });

    await saveWithLastOpened(storage, VIDEO_A, NOW - 2 * DAY);
    await saveWithLastOpened(storage, VIDEO_B, NOW - DAY);
    await saveWithLastOpened(storage, VIDEO_C, NOW);

    expect(await storage.getVideo(VIDEO_A)).toBeNull();
    expect(await storage.getVideo(VIDEO_B)).not.toBeNull();
    expect(await storage.getVideo(VIDEO_C)).not.toBeNull();
  });

  it('sizes the videos once per write, however many it evicts', async () => {
    const area = createMemoryArea();
    const unit = videoKey(VIDEO_A).length + JSON.stringify(video(VIDEO_A)).length;
    const storage = createRiffStorage(area, {
      limits: { maxVideoBytes: unit * 2 },
    });
    await saveWithLastOpened(storage, VIDEO_A, NOW - 2 * DAY);
    await saveWithLastOpened(storage, VIDEO_B, NOW - DAY);

    const sizeOf = area.getBytesInUse!;
    const sized: string[] = [];
    area.getBytesInUse = async (keys) => {
      sized.push(...[keys ?? []].flat());
      return sizeOf(keys);
    };
    // Twice the size of the others: both have to go.
    const big = video(VIDEO_C, {
      title: 'x'.repeat(Math.floor(unit / 2)),
    });
    await storage.putVideo(big);

    expect((await storage.getIndex()).videoIds).toEqual([VIDEO_C]);
    // Each stored video is sized once, and once more only if it is removed.
    for (const videoId of [VIDEO_A, VIDEO_B]) {
      expect(sized.filter((key) => key === videoKey(videoId))).toHaveLength(2);
    }
  });

  it('rejects a single video over the byte budget', async () => {
    const area = createMemoryArea();
    const unit = videoKey(VIDEO_A).length + JSON.stringify(video(VIDEO_A)).length;
    const storage = createRiffStorage(area, {
      limits: { maxVideoBytes: unit - 1 },
    });

    await expect(storage.putVideo(video(VIDEO_A))).rejects.toBeInstanceOf(
      StorageQuotaError,
    );
    expect(await storage.getVideo(VIDEO_A)).toBeNull();
  });

  it('evicts to keep the whole store under the area QUOTA_BYTES budget', async () => {
    const area = createMemoryArea();
    const unit = videoKey(VIDEO_A).length + JSON.stringify(video(VIDEO_A)).length;
    const storage = createRiffStorage(area);
    await saveWithLastOpened(storage, VIDEO_A, NOW - DAY);

    const used = await storage.getBytesInUse();
    expect(used).not.toBeNull();
    area.QUOTA_BYTES = (used ?? 0) + Math.floor(unit / 2);

    await saveWithLastOpened(storage, VIDEO_B, NOW);

    expect(await storage.getVideo(VIDEO_A)).toBeNull();
    expect(await storage.getVideo(VIDEO_B)).toEqual(video(VIDEO_B));
    expect((await storage.getIndex()).videoIds).toEqual([VIDEO_B]);
  });

  it('refuses a video the area QUOTA_BYTES budget cannot hold', async () => {
    const area = createMemoryArea();
    area.QUOTA_BYTES = 1;
    const storage = createRiffStorage(area);

    await expect(storage.putVideo(video(VIDEO_A))).rejects.toBeInstanceOf(
      StorageQuotaError,
    );
    expect(area.data.has(videoKey(VIDEO_A))).toBe(false);
  });

  it('retries a QUOTA_BYTES failure by evicting the LRU video', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area, { limits: { maxVideos: MAX_VIDEOS } });

    await saveWithLastOpened(storage, VIDEO_A, NOW - 2 * DAY);
    await saveWithLastOpened(storage, VIDEO_B, NOW - DAY);
    area.failNextSetWithQuota = true;

    await saveWithLastOpened(storage, VIDEO_C, NOW);

    expect(await storage.getVideo(VIDEO_A)).toBeNull();
    expect(await storage.getVideo(VIDEO_B)).not.toBeNull();
    expect(await storage.getVideo(VIDEO_C)).not.toBeNull();
    expect((await storage.getIndex()).videoIds).toEqual([VIDEO_B, VIDEO_C]);
  });

  it('never records a video id whose write failed on quota', async () => {
    const area = createMemoryArea();
    area.data.set(INDEX_KEY, createDefaultIndex());
    const storage = createRiffStorage(area);
    area.failNextSetWithQuota = true;

    await expect(storage.putVideo(video(VIDEO_A))).rejects.toBeInstanceOf(
      StorageQuotaError,
    );

    expect(area.data.has(videoKey(VIDEO_A))).toBe(false);
    const persisted = area.data.get(INDEX_KEY) as Index | undefined;
    expect(persisted?.videoIds ?? []).not.toContain(VIDEO_A);
    expect((await storage.getIndex()).videoIds).not.toContain(VIDEO_A);
  });

  it('keeps an existing id in the index when its record survived a failed update', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    await saveWithLastOpened(storage, VIDEO_A, NOW);

    area.failNextSetWithQuota = true;
    await expect(
      storage.putVideo({ ...video(VIDEO_A), title: 'Retitled but not stored' }),
    ).rejects.toBeInstanceOf(StorageQuotaError);

    expect((await storage.getVideo(VIDEO_A))?.title).toBe(`Video ${VIDEO_A}`);
    expect((await storage.getIndex()).videoIds).toEqual([VIDEO_A]);
  });

  it('reclaims orphan video records before evicting indexed videos', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area, { limits: { maxVideos: MAX_VIDEOS } });
    await saveWithLastOpened(storage, VIDEO_A, NOW - DAY);
    // Orphan: the record exists but the index no longer references it.
    area.data.set(videoKey(VIDEO_C), video(VIDEO_C));
    area.failNextSetWithQuota = true;

    await saveWithLastOpened(storage, VIDEO_B, NOW);

    expect(area.data.has(videoKey(VIDEO_C))).toBe(false);
    expect(await storage.getVideo(VIDEO_A)).toEqual(video(VIDEO_A));
    expect(await storage.getVideo(VIDEO_B)).toEqual(video(VIDEO_B));
    expect((await storage.getIndex()).videoIds).toEqual([VIDEO_A, VIDEO_B]);
  });

  it('removes an orphan AI translation cache before evicting indexed videos', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area, { limits: { maxVideos: MAX_VIDEOS } });
    await saveWithLastOpened(storage, VIDEO_A, NOW - DAY);
    area.data.set(aiTranslationKey(VIDEO_C), {
      version: 1,
      updatedAt: NOW,
      entries: {
        'opencode-go|model|high|1234abcd': {
          translation: 'bản dịch mồ côi',
          at: NOW,
        },
      },
    });
    area.failNextSetWithQuota = true;

    await saveWithLastOpened(storage, VIDEO_B, NOW);

    expect(area.data.has(aiTranslationKey(VIDEO_C))).toBe(false);
    expect(await storage.getVideo(VIDEO_A)).toEqual(video(VIDEO_A));
    expect(await storage.getVideo(VIDEO_B)).toEqual(video(VIDEO_B));
    expect((await storage.getIndex()).videoIds).toEqual([VIDEO_A, VIDEO_B]);
  });

  it('removes the AI translation cache of an evicted video', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area, { limits: { maxVideos: 2 } });

    await saveWithLastOpened(storage, VIDEO_A, NOW - 2 * DAY);
    await saveWithLastOpened(storage, VIDEO_B, NOW - DAY);
    await storage.putAiTranslations(VIDEO_A, {
      'opencode-go|model|high|1234abcd': {
        translation: 'xin chào',
        at: NOW,
      },
    });

    await saveWithLastOpened(storage, VIDEO_C, NOW);

    expect(await storage.getVideo(VIDEO_A)).toBeNull();
    expect(area.data.has(aiTranslationKey(VIDEO_A))).toBe(false);
    expect((await storage.getIndex()).videoIds).toEqual([VIDEO_B, VIDEO_C]);
  });
});

describe('settings updates', () => {
  it('merges a patch with the stored index', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);
    await storage.saveIndex({
      ...createDefaultIndex(),
      settings: { ...DEFAULT_SETTINGS, uiLang: 'en' },
    });

    await storage.updateSettings({ theme: 'dark', defaultRepeats: 5 });

    expect((await storage.getIndex()).settings).toEqual({
      ...DEFAULT_SETTINGS,
      uiLang: 'en',
      theme: 'dark',
      defaultRepeats: 5,
    });
  });

  it('persists the panel surface and width so broadcasts see the change', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.updateSettings({
      panelSurface: 'in-page',
      inPagePanelWidth: 480,
    });

    const settings = (await storage.getIndex()).settings;
    expect(settings.panelSurface).toBe('in-page');
    expect(settings.inPagePanelWidth).toBe(480);
    // The background relays settings whenever the `index` key changes.
    expect(area.setCalls.some((keys) => keys.includes(INDEX_KEY))).toBe(true);
    expect(area.data.get(INDEX_KEY)).toMatchObject({
      settings: { panelSurface: 'in-page', inPagePanelWidth: 480 },
    });
  });

  it('rejects unknown surfaces and out-of-bounds or fractional widths', async () => {
    const area = createMemoryArea();
    const storage = createRiffStorage(area);

    await storage.updateSettings({
      panelSurface: 'in-page',
      inPagePanelWidth: 480,
    });

    for (const panelSurface of ['overlay', 'inpage', ''] as const) {
      await expect(
        storage.updateSettings({ panelSurface: panelSurface as never }),
      ).rejects.toBeInstanceOf(StorageValidationError);
    }
    for (const inPagePanelWidth of [
      IN_PAGE_PANEL_WIDTH_MIN - 1,
      IN_PAGE_PANEL_WIDTH_MAX + 1,
      400.5,
      Number.NaN,
    ]) {
      await expect(
        storage.updateSettings({ inPagePanelWidth: inPagePanelWidth as never }),
      ).rejects.toBeInstanceOf(StorageValidationError);
    }

    const settings = (await storage.getIndex()).settings;
    expect(settings.panelSurface).toBe('in-page');
    expect(settings.inPagePanelWidth).toBe(480);
  });

  it('keeps video ids when a settings write races a video write', async () => {
    const area = createMemoryArea({ delayMs: 5 });
    const storage = createRiffStorage(area);

    await Promise.all([
      storage.updateSettings({ theme: 'dark' }),
      storage.putVideo(video(VIDEO_A)),
    ]);

    const index = await storage.getIndex();
    expect(index.videoIds).toEqual([VIDEO_A]);
    expect(index.settings.theme).toBe('dark');
  });
});

describe('write serialization', () => {
  it('never overlaps queued writes from concurrent flushes', async () => {
    const area = createMemoryArea({ delayMs: 5 });
    const storage = createRiffStorage(area);

    storage.enqueueProgress(VIDEO_A, progress());
    const first = storage.flush();
    // Let the first flush leave the queue and enter area.set.
    await new Promise((resolve) => setTimeout(resolve, 0));
    storage.enqueueProgress(VIDEO_B, progress());
    const second = storage.flush();

    await Promise.all([first, second]);

    expect(area.setCalls).toHaveLength(2);
    expect(area.stats.maxConcurrentSets).toBe(1);
    expect(area.data.has(progressKey(VIDEO_A))).toBe(true);
    expect(area.data.has(progressKey(VIDEO_B))).toBe(true);
  });
});
