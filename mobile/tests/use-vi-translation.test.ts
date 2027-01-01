// @vitest-environment happy-dom
/**
 * Hook-level invariants for the VI translation state machine (#182
 * review): `auto` without Ưu tiên AI issues zero AI network calls,
 * the YouTube track is not refetched/cleared on sentence change, the
 * explicit-AI route translates through the shared adapter, and
 * auto+Ưu tiên AI falls back to YouTube rows with the failure kind
 * retained for the disclosed hint.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Segment } from '@riff/lib/messages';

const mocks = vi.hoisted(() => ({
  nativeFetch: vi.fn(),
  loadViTrack: vi.fn(),
  getAiKey: vi.fn(),
}));

vi.mock('@/platform/native-http', () => ({ nativeFetch: mocks.nativeFetch }));
vi.mock('@/platform/vi-translation', () => ({
  loadViTrack: mocks.loadViTrack,
  clearViTranslationCacheForVideo: vi.fn(async () => undefined),
}));
vi.mock('@/platform/storage', () => ({
  mobileStorageArea: { remove: vi.fn(async () => undefined) },
}));

import { useViTranslation, type ViTranslationState } from '@/state/use-vi-translation';
import { resetAiCatalogCache } from '@/state/ai-config';
import { resetAiTranslationCacheMemory } from '@/state/ai-translation-cache';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const segments: Segment[] = [
  { id: 'seg_0', startMs: 0, endMs: 1_000, text: 'Hello world.' },
  { id: 'seg_1000', startMs: 1_000, endMs: 2_000, text: 'Second sentence.' },
  { id: 'seg_2000', startMs: 2_000, endMs: 3_000, text: 'Third sentence.' },
];

const viCues: Segment[] = [
  { id: 'vi_0', startMs: 0, endMs: 1_000, text: 'Xin chào thế giới.' },
  { id: 'vi_1000', startMs: 1_000, endMs: 2_000, text: 'Câu thứ hai.' },
  { id: 'vi_2000', startMs: 2_000, endMs: 3_000, text: 'Câu thứ ba.' },
];

const storage = {
  getAiKey: mocks.getAiKey,
  getAiTranslations: vi.fn(async () => null),
  putAiTranslations: vi.fn(async () => undefined),
};

let root: Root | null = null;
let latest: ViTranslationState | null = null;

function Probe(props: Parameters<typeof useViTranslation>[0]) {
  latest = useViTranslation(props);
  return null;
}

type HookProps = Parameters<typeof useViTranslation>[0];

function baseProps(overrides: Partial<HookProps> = {}): HookProps {
  return {
    storage: storage as never,
    videoId: 'video-1',
    enSegments: segments,
    activeSegmentId: 'seg_0',
    enabled: true,
    settings: {
      translationEnabled: true,
      translationSource: 'auto',
      preferVietnameseCaptions: true,
      preferAiOverOnDevice: false,
      aiProvider: 'gemini',
      aiModel: '',
      aiEffort: '',
      aiManualBaseUrl: '',
    },
    ...overrides,
  } as HookProps;
}

async function render(props: HookProps) {
  if (root === null) {
    root = createRoot(document.createElement('div'));
  }
  await act(async () => {
    root?.render(createElement(Probe, props));
  });
}

async function flush(times = 4) {
  for (let i = 0; i < times; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
}

async function until(condition: () => boolean) {
  for (let i = 0; i < 60 && !condition(); i += 1) {
    await flush(1);
  }
  expect(condition()).toBe(true);
}

function chatResponse(content: string) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ choices: [{ message: { content } }] }),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  latest = null;
  resetAiCatalogCache();
  resetAiTranslationCacheMemory();
  mocks.getAiKey.mockResolvedValue('test-key');
  mocks.loadViTrack.mockResolvedValue({
    ok: true,
    record: { segments: viCues, translated: true },
  });
  mocks.nativeFetch.mockImplementation(async (url: string, init?: { body?: string }) => {
    const body = init?.body ?? '';
    const parsed = JSON.parse(body || '{}') as {
      messages?: Array<{ content?: string }>;
    };
    const userContent = parsed.messages?.[1]?.content ?? '';
    const targets = (userContent.match(/Câu cần dịch:/g) ?? []).length;
    if (url.includes('chat/completions')) {
      if (targets > 1) {
        return chatResponse(
          JSON.stringify(Array.from({ length: targets }, () => 'VI dòng.')),
        );
      }
      return chatResponse('Xin chào thế giới.');
    }
    throw new Error(`unexpected fetch ${url}`);
  });
});

afterEach(async () => {
  if (root !== null) {
    const current = root;
    root = null;
    await act(async () => {
      current.unmount();
    });
  }
});

describe('useViTranslation invariants', () => {
  it('auto without Ưu tiên AI never calls the AI network (key present)', async () => {
    await render(baseProps());
    await until(() => latest?.phase === 'ready');

    expect(latest?.source).toBe('youtube');
    expect(latest?.bySegmentId.get('seg_0')).toBe('Xin chào thế giới.');
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
  });

  it('YouTube rows survive a sentence change without refetch or flicker', async () => {
    await render(
      baseProps({
        settings: {
          ...baseProps().settings,
          translationSource: 'youtube',
        } as never,
      }),
    );
    await until(() => latest?.phase === 'ready');
    const loadsAfterReady = mocks.loadViTrack.mock.calls.length;
    expect(loadsAfterReady).toBeGreaterThan(0);

    await render(baseProps({ activeSegmentId: 'seg_1000', settings: {
      ...baseProps().settings,
      translationSource: 'youtube',
    } as never }));
    await flush();

    expect(mocks.loadViTrack.mock.calls.length).toBe(loadsAfterReady);
    expect(latest?.phase).toBe('ready');
    expect(latest?.bySegmentId.get('seg_1000')).toBe('Câu thứ hai.');
  });

  it('explicit AI route translates the active sentence', async () => {
    await render(
      baseProps({
        settings: {
          ...baseProps().settings,
          translationSource: 'ai',
        } as never,
      }),
    );
    await until(() => latest?.phase === 'ready' && latest.source === 'ai');

    expect(latest?.bySegmentId.get('seg_0')).toBe('Xin chào thế giới.');
    expect(mocks.loadViTrack).not.toHaveBeenCalled();
  });

  it('auto + Ưu tiên AI falls back to YouTube rows and keeps the failure kind', async () => {
    mocks.nativeFetch.mockImplementation(async () => ({
      ok: false,
      status: 500,
      json: async () => ({ error: { message: 'boom' } }),
    }));

    await render(
      baseProps({
        settings: {
          ...baseProps().settings,
          preferAiOverOnDevice: true,
        } as never,
      }),
    );
    await until(() => latest?.source === 'youtube-fallback');

    expect(latest?.phase).toBe('ready');
    expect(latest?.aiFailureKind).not.toBeNull();
    expect(latest?.bySegmentId.get('seg_0')).toBe('Xin chào thế giới.');
  });

  it('translation off stays inert: no load, no fetch, no rows', async () => {
    await render(
      baseProps({
        settings: {
          ...baseProps().settings,
          translationEnabled: false,
        } as never,
      }),
    );
    await flush();

    expect(latest?.phase).toBe('off');
    expect(latest?.bySegmentId.size).toBe(0);
    expect(mocks.loadViTrack).not.toHaveBeenCalled();
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
  });

  const preferAi = () =>
    ({
      ...baseProps().settings,
      preferAiOverOnDevice: true,
    }) as never;

  it('keeps the AI rows and their source through a silent gap', async () => {
    await render(baseProps({ settings: preferAi() }));
    await until(() => latest?.source === 'ai' && latest.phase === 'ready');
    const before = [...(latest?.bySegmentId ?? [])];
    expect(before.length).toBeGreaterThan(0);

    await render(baseProps({ settings: preferAi(), activeSegmentId: null }));
    await flush();

    expect(latest?.source).toBe('ai');
    expect(latest?.phase).toBe('ready');
    expect([...(latest?.bySegmentId ?? [])]).toEqual(before);
  });

  it('keeps a window that is still running when a gap starts', async () => {
    let held = true;
    const waiting: Array<() => void> = [];
    const respond = mocks.nativeFetch.getMockImplementation()!;
    mocks.nativeFetch.mockImplementation(async (url: string, init) => {
      if (held) {
        await new Promise<void>((resolve) => waiting.push(resolve));
      }
      return respond(url, init);
    });
    await render(baseProps({ settings: preferAi() }));
    await until(() => waiting.length > 0);

    await render(baseProps({ settings: preferAi(), activeSegmentId: null }));
    held = false;
    await act(async () => waiting.forEach((resolve) => resolve()));
    await until(() => latest?.source === 'ai');

    expect(latest?.bySegmentId.get('seg_0')).toBe('Xin chào thế giới.');
  });

  it('dictation mode sends only the exposed sentence, with no context or prefetch', async () => {
    await render(
      baseProps({
        mode: 'dictation',
        activeSegmentId: 'seg_1000',
        settings: {
          ...baseProps().settings,
          translationSource: 'ai',
        } as never,
      }),
    );
    await until(() => latest?.phase === 'ready' && latest.source === 'ai');

    const calls = mocks.nativeFetch.mock.calls.filter(([url]) =>
      String(url).includes('chat/completions'),
    );
    expect(calls).toHaveLength(1);
    const body = String(calls[0]?.[1]?.body ?? '');
    expect(body).toContain('Second sentence.');
    expect(body).not.toContain('Hello world.');
    expect(body).not.toContain('Third sentence.');
    expect([...latest!.bySegmentId.keys()]).toEqual(['seg_1000']);
  });

  it('practice mode translates the active sentence with context and warms upcoming rows', async () => {
    await render(
      baseProps({
        mode: 'practice',
        activeSegmentId: 'seg_1000',
        settings: {
          ...baseProps().settings,
          translationSource: 'ai',
        } as never,
      }),
    );
    await until(() => latest?.phase === 'ready' && latest.source === 'ai');

    const activeCall = mocks.nativeFetch.mock.calls.find(([url, init]) => {
      if (!String(url).includes('chat/completions')) return false;
      const body = String(init?.body ?? '');
      return !body.includes('Trả về đúng một JSON array');
    });
    expect(activeCall).toBeDefined();
    const activeBody = String(activeCall?.[1]?.body ?? '');
    expect(activeBody).toContain('Hello world.');
    expect(activeBody).toContain('Third sentence.');
    expect(latest?.bySegmentId.get('seg_1000')).toBe('Xin chào thế giới.');
    expect(latest?.bySegmentId.has('seg_2000')).toBe(true);
  });

  it('marks the active row pending until its translation arrives', async () => {
    let release = (): void => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    mocks.nativeFetch.mockImplementation(async () => {
      await gate;
      return chatResponse('Bản dịch mới.');
    });
    await render(
      baseProps({
        settings: {
          ...baseProps().settings,
          translationSource: 'ai',
        } as never,
      }),
    );
    await until(() => mocks.nativeFetch.mock.calls.length > 0);
    expect(latest?.pending.has('seg_0')).toBe(true);

    release();
    await until(() => latest?.phase === 'ready');
    expect(latest?.pending.size).toBe(0);
    expect(latest?.bySegmentId.get('seg_0')).toBe('Bản dịch mới.');
  });

  it('clears rows when dictation disables translation for a hidden sentence', async () => {
    await render(
      baseProps({
        settings: {
          ...baseProps().settings,
          translationSource: 'youtube',
        } as never,
      }),
    );
    await until(() => latest?.phase === 'ready');
    expect(latest!.bySegmentId.size).toBeGreaterThan(0);

    await render(
      baseProps({
        mode: 'dictation',
        enabled: false,
        activeSegmentId: 'seg_1000',
        settings: {
          ...baseProps().settings,
          translationSource: 'youtube',
        } as never,
      }),
    );
    await flush();
    expect(latest?.phase).toBe('off');
    expect(latest?.bySegmentId.size).toBe(0);
    expect(latest?.pending.size).toBe(0);
  });

  it('never replaces an AI line with a YouTube one', async () => {
    const many: Segment[] = Array.from({ length: 6 }, (_, index) => ({
      id: `seg_${index * 1_000}`,
      startMs: index * 1_000,
      endMs: (index + 1) * 1_000,
      text: `Sentence number ${index}.`,
    }));
    mocks.loadViTrack.mockResolvedValue({
      ok: true,
      record: {
        segments: many.map((item, index) => ({
          ...item,
          text: `Dòng YouTube ${index}.`,
        })),
        translated: true,
      },
    });
    const props = (activeSegmentId: string) =>
      baseProps({ settings: preferAi(), enSegments: many, activeSegmentId });
    await render(props('seg_0'));
    await until(() => latest?.source === 'ai' && latest.phase === 'ready');
    const ai = latest!.bySegmentId.get('seg_0');

    // The provider fails for the next window.
    mocks.nativeFetch.mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({}),
    });
    await render(props('seg_5000'));
    await until(() => latest?.source === 'youtube-fallback');

    expect(latest?.bySegmentId.get('seg_0')).toBe(ai);
    expect(latest?.bySegmentId.get('seg_5000')).toBe('Dòng YouTube 5.');
  });
});
