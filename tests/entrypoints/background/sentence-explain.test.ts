/**
 * Background sentence explanation seam (#236): the page-wide overlay
 * and the page subtitle strip cannot read the key, so the background
 * forwards exactly the selected sentence to the shared one-shot
 * transport and maps its outcome to the runtime response. The probe
 * behind the offer is key-presence only — no catalog fetch.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_SETTINGS, type Index, type Settings } from '@/lib/storage';

const transport = vi.hoisted(() => ({ request: vi.fn() }));
const storageState = vi.hoisted(() => ({
  index: null as Index | null,
  key: 'gemini-key' as string | null,
}));

vi.mock('@/features/lookup/sentence-explain', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/lookup/sentence-explain')>()),
  requestSentenceExplanation: transport.request,
}));

vi.mock('@/lib/storage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/storage')>()),
  getRiffStorage: () => ({
    getIndex: async () => storageState.index,
    getAiKey: async () => storageState.key,
  }),
}));

import {
  probeBackgroundAiConfigured,
} from '@/entrypoints/background/ai-request-config';
import { explainSentenceWithAi } from '@/entrypoints/background/sentence-explain';

const SENTENCE = 'Climate talks resume today in the capital.';

function settings(overrides: Partial<Settings> = {}): Settings {
  return { ...DEFAULT_SETTINGS, aiProvider: 'gemini', ...overrides };
}

function installIndex(value: Settings): void {
  storageState.index = { version: 1, videoIds: [], settings: value };
}

describe('background sentence explanation', () => {
  beforeEach(() => {
    storageState.key = 'gemini-key';
    installIndex(settings());
    transport.request.mockReset();
  });

  it('forwards exactly the selected sentence to the shared transport', async () => {
    transport.request.mockResolvedValue({ status: 'done', text: 'Nghĩa…' });

    await expect(explainSentenceWithAi(SENTENCE)).resolves.toEqual({
      status: 'done',
      text: 'Nghĩa…',
    });
    expect(transport.request).toHaveBeenCalledTimes(1);
    const input = transport.request.mock.calls[0]?.[0];
    expect(input.text).toBe(SENTENCE);
    expect(Object.keys(input).sort()).toEqual(['ai', 'text']);
    expect(input.ai.sessionId).toEqual(expect.any(String));
    expect(input.ai.providerLabel).toBeTruthy();
  });

  it('maps a thrown transport to the failure copy instead of hanging the message', async () => {
    transport.request.mockRejectedValue(new Error('storage down'));

    const outcome = await explainSentenceWithAi(SENTENCE);
    expect(outcome.status).toBe('failed');
    if (outcome.status === 'failed') {
      expect(outcome.reason.length).toBeGreaterThan(0);
    }
  });
});

describe('background AI configured probe', () => {
  it('reads the stored key without fetching a catalog', async () => {
    installIndex(settings());
    storageState.key = 'gemini-key';
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(probeBackgroundAiConfigured()).resolves.toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();

    storageState.key = null;
    await expect(probeBackgroundAiConfigured()).resolves.toBe(false);
    vi.unstubAllGlobals();
  });

  it('accepts a manual endpoint with a Model ID and no key', async () => {
    installIndex(
      settings({
        aiProvider: 'manual',
        aiManualBaseUrl: 'https://api.example.com/v1',
        aiModel: 'local-model',
      }),
    );
    storageState.key = null;

    await expect(probeBackgroundAiConfigured()).resolves.toBe(true);
  });
});
