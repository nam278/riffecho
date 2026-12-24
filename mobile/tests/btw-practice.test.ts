// @vitest-environment happy-dom
/**
 * "Tạo context luyện nói" in the app: the chat hook as the Player and Home use
 * it, with the sheet on top, and only the props those screens already pass.
 */
import { createElement, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ nativeFetch: vi.fn() }));
vi.mock('@/platform/native-http', () => ({ nativeFetch: mocks.nativeFetch }));

import { PRACTICE_LABEL } from '@riff/lib/btw-practice';

import { BtwSheet } from '@/screens/BtwSheet';
import { resetAiCatalogCache } from '@/state/ai-config';
import { useBtwChat, type BtwChatInput } from '@/state/use-btw-chat';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const ID = 'dQw4w9WgXcQ';
const LINK = `https://www.youtube.com/watch?v=${ID}`;
const segment = { id: 'a', startMs: 0, endMs: 4000, text: 'We went out.' };
const player: BtwChatInput = {
  videoId: ID,
  storage: { getAiKey: async () => 'test-key' },
  aiSettings: {
    aiProvider: 'gemini',
    aiModel: '',
    aiEffort: '',
    aiManualBaseUrl: '',
  },
  title: 'A long weekend',
  channel: 'Riff',
  activeSegment: segment,
  segments: [segment],
  systemPrompt: 'CUSTOM PROMPT',
};
const home: BtwChatInput = {
  ...player,
  videoId: '',
  title: null,
  channel: null,
  activeSegment: null,
  segments: null,
};

let root: Root | null = null;
const bodies: { messages: { content: string }[] }[] = [];
const replies: Response[] = [];

const answer = (content: string, finish = 'stop') =>
  new Response(
    JSON.stringify({
      choices: [{ message: { content }, finish_reason: finish }],
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );

beforeEach(() => {
  bodies.length = 0;
  replies.length = 0;
  resetAiCatalogCache();
  mocks.nativeFetch.mockReset();
  mocks.nativeFetch.mockImplementation(
    async (_url: string, init?: { body?: string }) => {
      bodies.push(JSON.parse(init?.body ?? '{}'));
      return replies.shift() ?? answer('Dear partner.');
    },
  );
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

function Screen({ input }: { input: BtwChatInput }) {
  const btw = useBtwChat(input);
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return createElement(BtwSheet, {
    canRiff: btw.canRiff,
    canVideo: btw.canVideo,
    conversation: btw.conversation,
    onClose: () => setOpen(false),
    onContextChange: btw.setContext,
    onDraftChange: btw.setDraft,
    onNewChat: btw.newChat,
    onSend: btw.send,
    onStop: btw.stop,
    providerLabel: 'Gemini',
    showContext: input.videoId !== '',
    triggerRef: { current: null },
  });
}

const flush = async () => {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
};

async function render(input: BtwChatInput) {
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () => root!.render(createElement(Screen, { input })));
  await flush();
}

const byText = (label: string) =>
  Array.from(document.querySelectorAll('button')).find(
    (button) => button.textContent?.trim() === label,
  );
const press = async (label: string) => {
  await act(async () => byText(label)!.click());
  await flush();
};
const text = (call: number) =>
  bodies[call]!.messages.map((message) => message.content).join('\n');
const bubbles = () =>
  Array.from(
    document.querySelectorAll('[role="region"] .whitespace-pre-wrap'),
    (node) => node.textContent,
  );

describe('practice context in the Player chat', () => {
  it('sends one request about the video from one tap', async () => {
    await render(player);
    expect(bodies).toHaveLength(0);
    expect(byText(PRACTICE_LABEL)!.className).toContain('min-h-11');
    expect(document.body.textContent).toContain(
      'Gửi tiêu đề, kênh, link và trích transcript tới Gemini',
    );

    await press(PRACTICE_LABEL);

    expect(bodies).toHaveLength(1);
    expect(text(0)).toContain(LINK);
    expect(text(0)).toContain('We went out.');
    expect(text(0)).not.toContain('CUSTOM PROMPT');
    expect(bubbles()).toEqual([
      PRACTICE_LABEL,
      `Dear partner.\n\nVideo: "A long weekend" - ${LINK}`,
    ]);
    expect(document.body.textContent).toContain('Ngữ cảnh: Cả video');
    expect(byText(PRACTICE_LABEL)).toBeDefined();
  });

  it('says when the provider cut the answer', async () => {
    replies.push(answer(`Half ${LINK}`, 'length'));
    await render(player);
    await press(PRACTICE_LABEL);

    // Beside the bubble, so neither copied nor sent on.
    expect(bubbles()[1]).not.toContain('Chưa đầy đủ');
    expect(document.body.textContent).toContain('Chưa đầy đủ');
    expect(document.body.textContent).toContain(
      'riêng Tạo context luyện nói (cả khi đang chat) gửi tiêu đề, kênh, link, trích phụ đề hoặc một tình huống',
    );
  });

  it('repeats the same request on Thử lại', async () => {
    replies.push(new Response('{}', { status: 500 }));
    await render(player);
    await press(PRACTICE_LABEL);
    expect(document.querySelector('[role="alert"]')).not.toBeNull();

    await press('Thử lại');

    expect(bodies).toHaveLength(2);
    expect(bodies[1]!.messages).toEqual(bodies[0]!.messages);
    expect(bubbles()).toHaveLength(2);
  });
});

describe('practice context in the Home quick chat', () => {
  it('sends a random situation and names it in the bubble', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    await render(home);
    expect(document.body.textContent).toContain(
      'Gửi một tình huống ngẫu nhiên tới Gemini',
    );

    await press(PRACTICE_LABEL);

    expect(bodies).toHaveLength(1);
    expect(text(0)).not.toMatch(/video|youtube|transcript/i);
    expect(text(0)).toContain('Situation: ');
    expect(bubbles()).toEqual([
      expect.stringMatching(new RegExp(`^${PRACTICE_LABEL}: .+`)),
      'Dear partner.',
    ]);
    vi.restoreAllMocks();
  });
});
