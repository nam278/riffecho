// @vitest-environment happy-dom
/**
 * "Tạo context luyện nói" in the panel chat and the popup chat, and whether
 * those chats take a question from the lookup row.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useBtwChat, type BtwChatInput } from '@/features/ai/hooks/useBtwChat';
import { usePopupBtwChat } from '@/features/ai/hooks/usePopupBtwChat';
import type { AiConfig } from '@/features/ai/hooks/useAiConfig';
import { AiError, type AiCompleteInput } from '@/lib/ai';
import { PRACTICE_LABEL } from '@/lib/btw-practice';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const mocks = vi.hoisted(() => ({ complete: vi.fn() }));
vi.mock('@/lib/ai', async (original) => ({
  ...(await original<typeof import('@/lib/ai')>()),
  complete: mocks.complete,
}));

const ID = 'dQw4w9WgXcQ';
const LINK = `https://www.youtube.com/watch?v=${ID}`;
const ai = {
  sessionId: 's',
  providerLabel: 'Gemini',
  revision: 0,
  getRequestConfig: async () => ({
    provider: {},
    model: { id: 'm' },
    effort: '',
    apiKey: 'k',
  }),
  probeConfigured: async () => true,
} as unknown as AiConfig;

const input: BtwChatInput = {
  videoId: ID,
  ai,
  title: 'A long weekend',
  channel: 'Riff',
  activeSegment: { id: 'a', startMs: 0, endMs: 1, text: 'We went out.' },
  segments: [{ id: 'a', startMs: 0, endMs: 1, text: 'We went out.' }],
  systemPrompt: 'CUSTOM PROMPT',
};

let root: Root | null = null;
const answers: (string | Error)[] = [];

beforeEach(() => {
  answers.length = 0;
  mocks.complete.mockReset();
  mocks.complete.mockImplementation(async () => {
    const next = answers.shift() ?? `Partner, open ${LINK} first.`;
    if (next instanceof Error) throw next;
    return { text: next, model: 'm', usage: null };
  });
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
});

async function hook<T>(use: () => T): Promise<{ now: T }> {
  const result = {} as { now: T };
  root = createRoot(document.createElement('div'));
  function Probe() {
    result.now = use();
    return null;
  }
  await act(async () => root!.render(createElement(Probe)));
  return result;
}

const step = (fn: () => void) =>
  act(async () => {
    fn();
    await new Promise((resolve) => setTimeout(resolve, 5));
  });

const request = (call: number) =>
  (mocks.complete.mock.calls[call]![1] as AiCompleteInput).messages;
const text = (call: number) =>
  request(call)
    .map((message) => message.content)
    .join('\n');
const contents = (messages: { content: string }[]) =>
  messages.map((message) => message.content);

describe.each([
  ['panel', () => useBtwChat(input)],
  ['popup', () => usePopupBtwChat({ ai })],
] as const)('%s chat', (kind, use) => {
  const video = kind === 'panel';

  it('sends nothing until the button, then exactly one request', async () => {
    const chat = await hook(use);
    expect(mocks.complete).not.toHaveBeenCalled();
    expect(chat.now.practice.video).toBe(video);

    await step(() => chat.now.practice.start());

    expect(mocks.complete).toHaveBeenCalledTimes(1);
    expect(request(0)).toHaveLength(2);
    expect(text(0)).not.toContain('CUSTOM PROMPT');
    expect(text(0).includes(LINK)).toBe(video);
    expect(text(0).includes('We went out.')).toBe(video);
    const [asked, answered] = contents(chat.now.conversation.messages);
    expect(asked!.startsWith(PRACTICE_LABEL)).toBe(true);
    expect(asked!.length).toBeLessThan(90);
    expect(answered).toContain('Partner');
    expect(chat.now.conversation.locked).toBe(true);
    expect(chat.now.conversation.context).toBe(video ? 'video' : 'none');
  });

  it('takes a follow-up with the short note in the history', async () => {
    const chat = await hook(use);
    await step(() => chat.now.practice.start());
    await step(() => chat.now.setDraft('ngắn hơn'));
    await step(() => chat.now.send());

    const follow = request(1);
    expect(follow.at(-1)).toEqual({ role: 'user', content: 'ngắn hơn' });
    expect(follow.at(-3)!.content).toContain('paste into another AI chat app');
    expect(follow.at(-2)!.content).toContain('Partner');
    expect(text(1)).not.toContain(PRACTICE_LABEL);
    expect(text(1).includes('CUSTOM PROMPT')).toBe(video);
    expect(text(1).includes('We went out.')).toBe(video);
  });

  it('keeps the draft, and repeats the same request on retry', async () => {
    answers.push(new AiError('server'));
    const chat = await hook(use);
    await step(() => chat.now.setDraft('half typed'));
    await step(() => chat.now.practice.start());

    expect(chat.now.conversation.status).toBe('error');
    expect(chat.now.conversation.failure).toBe('server');
    expect(chat.now.conversation.draft).toBe('half typed');
    expect(chat.now.conversation.messages).toEqual([]);
    const failed = chat.now.conversation.failedPractice!;
    expect(failed).not.toBeNull();

    await step(() => chat.now.practice.start(failed));
    expect(request(1)).toEqual(request(0));
    expect(chat.now.conversation.failedPractice).toBeNull();
    expect(chat.now.conversation.draft).toBe('half typed');
  });

  it('forgets the failed request once the learner types', async () => {
    answers.push(new AiError('server'));
    const chat = await hook(use);
    await step(() => chat.now.practice.start());
    await step(() => chat.now.setDraft('something else'));

    expect(chat.now.conversation.failedPractice).toBeNull();
  });

  it('can be stopped, leaving the chat as it was', async () => {
    mocks.complete.mockImplementationOnce(() => new Promise(() => {}));
    const chat = await hook(use);
    await step(() => chat.now.setDraft('half typed'));
    await step(() => chat.now.practice.start());
    await step(() => chat.now.practice.start());
    expect(mocks.complete).toHaveBeenCalledTimes(1);

    await step(() => chat.now.stop());
    expect(chat.now.conversation).toMatchObject({
      status: 'idle',
      draft: 'half typed',
      messages: [],
      locked: false,
    });
  });
});

describe('panel chat only', () => {
  it('adds the link when the answer lacks it', async () => {
    answers.push('Hello partner.');
    const chat = await hook(() => useBtwChat(input));
    await step(() => chat.now.practice.start());

    expect(chat.now.conversation.messages[1]!.content).toBe(
      `Hello partner.\n\nVideo: "A long weekend" - ${LINK}`,
    );
  });

  it.each([
    ['panel', () => useBtwChat(input)],
    ['popup', () => usePopupBtwChat({ ai })],
  ])(
    '%s chat marks a cut answer, the first and a later one, and no text',
    async (_name, use) => {
      const cut = (answer: string) =>
        mocks.complete.mockResolvedValueOnce({
          text: answer,
          model: 'm',
          usage: null,
          truncated: true,
        });
      const chat = await hook(use);
      cut(`Half of ${LINK} it`);
      await step(() => chat.now.practice.start());
      cut('And half of');
      await step(() => chat.now.setDraft('ngắn hơn'));
      await step(() => chat.now.send());
      await step(() => chat.now.setDraft('tiếp'));
      await step(() => chat.now.send());

      const messages = chat.now.conversation.messages;
      expect(messages.map((message) => message.cut === true)).toEqual([
        false, true, false, true, false, false,
      ]);
      expect(messages[1]!.content).toBe(`Half of ${LINK} it`);
      expect(messages[3]!.content).toBe('And half of');
      expect(text(2)).not.toContain('Chưa đầy đủ');
    },
  );

  it('leaves a locked chat with its lock', async () => {
    const chat = await hook(() => useBtwChat(input));
    await step(() => chat.now.openWith(''));
    await step(() => chat.now.setContext('riff'));
    await step(() => chat.now.setDraft('câu này?'));
    await step(() => chat.now.send());
    const block = chat.now.conversation.contextBlock;

    await step(() => chat.now.practice.start());

    expect(chat.now.conversation.context).toBe('riff');
    expect(chat.now.conversation.contextBlock).toBe(block);
    expect(request(1)).toHaveLength(2);
    expect(chat.now.conversation.messages).toHaveLength(4);
  });

  it('talks about a video that has no transcript', async () => {
    const chat = await hook(() => useBtwChat({ ...input, segments: null }));
    await step(() => chat.now.practice.start());

    expect(text(0)).toContain(LINK);
    expect(text(0)).toContain('content of the video is unknown');
  });
});

describe.each([
  ['panel', () => useBtwChat(input)],
  ['popup', () => usePopupBtwChat({ ai })],
] as const)('%s chat opened with a question', (_kind, use) => {
  it('refuses it while an answer is loading, and takes it after', async () => {
    let answer = () => {};
    mocks.complete.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answer = () => resolve({ text: 'Hi', model: 'm', usage: null });
        }),
    );
    const chat = await hook(use);
    let took: boolean | undefined;
    const ask = (question: string) =>
      step(() => {
        took = chat.now.openWith(question);
      });

    await ask('first');
    expect(took).toBe(true);
    await step(() => chat.now.send());
    await step(() => chat.now.setOpen(false));

    await ask('second');
    expect(took).toBe(false);
    expect(chat.now.open).toBe(true);
    expect(chat.now.conversation.draft).toBe('');

    await step(() => answer());
    await ask('second');
    expect(took).toBe(true);
    expect(chat.now.conversation.draft).toBe('second');
  });
});
