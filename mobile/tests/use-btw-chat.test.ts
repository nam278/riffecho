// @vitest-environment happy-dom
/**
 * `/btw` chat hook invariants (#184): the riff context block built at
 * the first answer stays frozen across later turns even when the
 * active segment moves on; New chat unlocks and re-pins; failures
 * roll the draft back; Stop aborts the in-flight request. All calls
 * go through the mocked native HTTP bridge — nothing touches storage
 * beyond the key read.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Segment } from '@riff/lib/messages';

const mocks = vi.hoisted(() => ({ nativeFetch: vi.fn() }));

vi.mock('@/platform/native-http', () => ({
  nativeFetch: mocks.nativeFetch,
}));

import {
  useBtwChat,
  type BtwChat,
  type BtwChatInput,
} from '@/state/use-btw-chat';
import { resetAiCatalogCache } from '@/state/ai-config';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const segA: Segment = {
  id: 'a',
  startMs: 0,
  endMs: 4_000,
  text: 'The cat sits.',
};
const segB: Segment = {
  id: 'b',
  startMs: 4_000,
  endMs: 8_000,
  text: 'A dog runs fast.',
};

const storage = { getAiKey: vi.fn(async () => 'test-key') };

let root: Root | null = null;
let latest: BtwChat | null = null;
const requestBodies: string[] = [];

function Probe(props: BtwChatInput) {
  latest = useBtwChat(props);
  return null;
}

function baseProps(overrides: Partial<BtwChatInput> = {}): BtwChatInput {
  return {
    videoId: 'video-1',
    storage,
    aiSettings: {
      aiProvider: 'gemini',
      aiModel: '',
      aiEffort: '',
      aiManualBaseUrl: '',
    },
    title: 'Video hay',
    channel: 'Kênh A',
    activeSegment: segA,
    segments: [segA, segB],
    systemPrompt: '',
    ...overrides,
  };
}

async function render(props: BtwChatInput) {
  if (root === null) {
    root = createRoot(document.createElement('div'));
  }
  await act(async () => {
    root?.render(createElement(Probe, props));
  });
}

async function step(fn: () => void) {
  await act(async () => {
    fn();
  });
  await flush(1);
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

function chatOk(content = 'Câu trả lời mẫu.') {
  return new Response(
    JSON.stringify({ choices: [{ message: { content } }] }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  latest = null;
  requestBodies.length = 0;
  resetAiCatalogCache();
  storage.getAiKey.mockResolvedValue('test-key');
  mocks.nativeFetch.mockImplementation(
    async (_url: string, init?: { body?: string }) => {
      requestBodies.push(init?.body ?? '');
      return chatOk();
    },
  );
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

describe('useBtwChat', () => {
  it('locks the frozen riff context after the first answer', async () => {
    await render(baseProps());
    await step(() => latest?.openWith(''));
    await step(() => latest?.setContext('riff'));
    await step(() => latest?.setDraft('Câu này nghĩa là gì?'));
    await step(() => latest?.send());
    await until(() => latest?.conversation.status === 'idle' && latest.conversation.locked);

    expect(requestBodies).toHaveLength(1);
    expect(requestBodies[0]).toContain('The cat sits.');
    expect(latest?.conversation.messages).toHaveLength(2);

    // Playback moves on: the locked context must not change.
    await render(baseProps({ activeSegment: segB }));
    await step(() => latest?.setDraft('Hỏi tiếp'));
    await step(() => latest?.send());
    await until(() => latest?.conversation.messages.length === 4);

    expect(requestBodies).toHaveLength(2);
    expect(requestBodies[1]).toContain('The cat sits.');
    expect(requestBodies[1]).not.toContain('A dog runs fast.');
    // History rides along on the second turn.
    expect(requestBodies[1]).toContain('Câu này nghĩa là gì?');
    expect(requestBodies[1]).toContain('Câu trả lời mẫu.');
  });

  it('New chat unlocks, resets and re-pins the current sentence', async () => {
    await render(baseProps());
    await step(() => latest?.openWith(''));
    await step(() => latest?.setContext('riff'));
    await step(() => latest?.setDraft('Q1'));
    await step(() => latest?.send());
    await until(() => latest?.conversation.locked === true);

    await render(baseProps({ activeSegment: segB }));
    await step(() => latest?.newChat());
    expect(latest?.conversation.locked).toBe(false);
    expect(latest?.conversation.messages).toEqual([]);
    expect(latest?.conversation.pinnedSegment?.id).toBe('b');

    await step(() => latest?.setContext('riff'));
    await step(() => latest?.setDraft('Q2'));
    await step(() => latest?.send());
    await until(() => latest?.conversation.messages.length === 2);
    const lastBody = requestBodies[requestBodies.length - 1] ?? '';
    expect(lastBody).toContain('A dog runs fast.');
    expect(lastBody).not.toContain('The cat sits.');
  });

  it('a failed request rolls the question back into the draft', async () => {
    mocks.nativeFetch.mockImplementation(async () =>
      new Response(JSON.stringify({ error: { message: 'boom' } }), {
        status: 500,
        headers: { 'content-type': 'application/json' },
      }),
    );
    await render(baseProps());
    await step(() => latest?.openWith(''));
    await step(() => latest?.setDraft('Hỏi khi lỗi'));
    await step(() => latest?.send());
    await until(() => latest?.conversation.status === 'error');

    expect(latest?.conversation.failure).not.toBeNull();
    expect(latest?.conversation.draft).toBe('Hỏi khi lỗi');
    expect(latest?.conversation.messages).toEqual([]);
    expect(latest?.conversation.locked).toBe(false);
  });

  it('Stop aborts the in-flight request and restores the draft', async () => {
    mocks.nativeFetch.mockImplementation(
      (_url: string, init?: { signal?: AbortSignal }) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    );
    await render(baseProps());
    await step(() => latest?.openWith(''));
    await step(() => latest?.setDraft('Hỏi chậm'));
    await step(() => latest?.send());
    await until(() => latest?.conversation.status === 'loading');

    await step(() => latest?.stop());
    await flush();
    expect(latest?.conversation.status).toBe('idle');
    expect(latest?.conversation.draft).toBe('Hỏi chậm');
    expect(latest?.conversation.messages).toEqual([]);
  });

  it('unmount (leaving the Player) aborts the in-flight request', async () => {
    let capturedSignal: AbortSignal | undefined;
    mocks.nativeFetch.mockImplementation(
      (_url: string, init?: { signal?: AbortSignal }) => {
        capturedSignal = init?.signal;
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      },
    );
    await render(baseProps());
    await step(() => latest?.openWith(''));
    await step(() => latest?.setDraft('Hỏi đang chạy'));
    await step(() => latest?.send());
    await until(() => latest?.conversation.status === 'loading');
    expect(capturedSignal?.aborted).toBe(false);

    const current = root;
    root = null;
    await act(async () => {
      current?.unmount();
    });
    expect(capturedSignal?.aborted).toBe(true);
  });

  it('a change of video aborts the in-flight request and frees the chat', async () => {
    let capturedSignal: AbortSignal | undefined;
    mocks.nativeFetch.mockImplementationOnce(
      (_url: string, init?: { signal?: AbortSignal }) => {
        capturedSignal = init?.signal;
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      },
    );
    await render(baseProps());
    await step(() => latest?.openWith(''));
    await step(() => latest?.setDraft('Hỏi video A'));
    await step(() => latest?.send());
    await until(() => capturedSignal !== undefined);

    // The Player takes the next video in place: nothing unmounts.
    await render(baseProps({ videoId: 'video-2' }));
    expect(capturedSignal?.aborted).toBe(true);

    await step(() => latest?.openWith(''));
    await step(() => latest?.setDraft('Hỏi video B'));
    await step(() => latest?.send());
    await until(() => latest?.conversation.locked === true);
    expect(latest?.conversation.messages.map((m) => m.content)).toEqual([
      'Hỏi video B',
      'Câu trả lời mẫu.',
    ]);

    // The question of the first video waits in its composer.
    await render(baseProps());
    expect(latest?.conversation.status).toBe('idle');
    expect(latest?.conversation.draft).toBe('Hỏi video A');
    expect(latest?.conversation.messages).toEqual([]);
  });

  it('strips a /btw prefix typed in the composer', async () => {
    await render(baseProps());
    await step(() => latest?.openWith(''));
    await step(() => latest?.setDraft('/btw hỏi nhanh'));
    await step(() => latest?.send());
    await until(() => latest?.conversation.messages.length === 2);
    expect(requestBodies[0]).toContain('hỏi nhanh');
    expect(requestBodies[0]).not.toContain('/btw hỏi nhanh');
  });
});
