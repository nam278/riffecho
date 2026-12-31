// @vitest-environment happy-dom
/** The extension chat: side panel, in-page panel and toolbar popup. */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  BtwDialog,
  type BtwDialogProps,
} from '@/features/ai/components/BtwDialog';
import type { BtwConversation } from '@/features/ai/hooks/useBtwChat';
import type { BtwVoiceView } from '@/lib/btw-voice';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

export const chat = (
  patch: Partial<BtwConversation> = {},
): BtwConversation => ({
  messages: [
    { id: 1, role: 'user', content: 'a question' },
    { id: 2, role: 'assistant', content: 'an answer\nsecond line' },
  ],
  context: 'none',
  contextBlock: null,
  systemPrompt: null,
  pinnedSegment: null,
  locked: true,
  draft: '',
  status: 'idle',
  failure: null,
  failedPractice: null,
  ...patch,
});

async function render(patch: Partial<BtwDialogProps> = {}) {
  root = createRoot(document.body.appendChild(document.createElement('div')));
  const noop = () => {};
  await act(async () =>
    root!.render(
      createElement(BtwDialog, {
        open: true,
        onOpenChange: noop,
        conversation: chat(),
        canRiff: false,
        canVideo: false,
        providerLabel: 'Gemini',
        onDraftChange: noop,
        onContextChange: noop,
        onSend: noop,
        onStop: noop,
        onNewChat: noop,
        practice: { video: true, start: noop },
        ...patch,
      }),
    ),
  );
}

const copyNames = () =>
  Array.from(
    document.querySelectorAll('button[aria-label^="Chép"]'),
    (button) => button.getAttribute('aria-label'),
  );

describe('BtwDialog copy buttons', () => {
  it.each([
    ['the panel chat', {}],
    ['the toolbar popup chat', { showContext: false }],
  ])('has one under every message of %s', async (_name, patch) => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    await render(patch);

    expect(copyNames()).toEqual(['Chép câu hỏi', 'Chép câu trả lời']);
    await act(async () =>
      document
        .querySelector<HTMLElement>('button[aria-label="Chép câu trả lời"]')!
        .click(),
    );
    expect(writeText).toHaveBeenCalledWith('an answer\nsecond line');
    // Apart from the answer's own live text.
    expect(
      document.querySelector('[aria-live="polite"]')?.textContent,
    ).toBe('an answer\nsecond line');
  });

  it('has none on the waiting row', async () => {
    await render({
      conversation: chat({
        messages: [{ id: 1, role: 'user', content: 'a question' }],
        status: 'loading',
      }),
    });

    expect(document.body.textContent).toContain('Đang trả lời…');
    expect(copyNames()).toEqual(['Chép câu hỏi']);
  });

  it('has none on the error block', async () => {
    await render({
      conversation: chat({ messages: [], status: 'error', failure: 'empty' }),
    });

    expect(document.querySelector('[role="alert"]')).not.toBeNull();
    expect(copyNames()).toEqual([]);
  });
});

describe('BtwDialog composer', () => {
  it('sends on Enter, but not while Enter is still held from opening it', async () => {
    const onSend = vi.fn();
    await render({
      conversation: chat({ messages: [], locked: false, draft: 'why' }),
      onSend,
    });
    const enter = (repeat: boolean) =>
      act(async () => {
        document.querySelector('textarea')!.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Enter',
            repeat,
            bubbles: true,
            cancelable: true,
          }),
        );
      });

    await enter(true);
    expect(onSend).not.toHaveBeenCalled();
    await enter(false);
    expect(onSend).toHaveBeenCalledTimes(1);
  });
});

const PRACTICE = 'Tạo context luyện nói';
const byText = (label: string) =>
  Array.from(document.querySelectorAll('button')).filter(
    (button) => button.textContent?.trim() === label,
  );
const press = (label: string) =>
  act(async () => byText(label)[0]!.click());
const empty = () => chat({ messages: [], locked: false });

describe('BtwDialog practice context', () => {
  it('offers it in an empty chat and says what goes to whom', async () => {
    const start = vi.fn();
    await render({
      conversation: empty(),
      practice: { video: true, start },
    });

    const log = document.querySelector('[role="region"]')!;
    expect(log.textContent).toContain(
      'Gửi tiêu đề, kênh, link và trích transcript tới Gemini',
    );
    expect(log.textContent).toContain('ChatGPT, Gemini, Claude');
    expect(start).not.toHaveBeenCalled();
    await press(PRACTICE);
    expect(start.mock.calls).toEqual([[]]);
  });

  it('speaks of a situation in a chat without a video', async () => {
    await render({
      conversation: empty(),
      showContext: false,
      practice: { video: false, start: () => {} },
    });

    expect(document.body.textContent).toContain(
      'Gửi một tình huống ngẫu nhiên tới Gemini',
    );
    expect(document.body.textContent).not.toContain('trích transcript');
  });

  it('keeps one button at the end of a running chat, none while waiting', async () => {
    await render();
    const log = document.querySelector('[role="region"]')!;
    expect(byText(PRACTICE)).toHaveLength(1);
    expect(log.lastElementChild?.contains(byText(PRACTICE)[0]!)).toBe(true);
    expect(log.textContent).not.toContain('trích transcript');
    await act(async () => root?.unmount());
    document.body.innerHTML = '';

    await render({ conversation: chat({ status: 'loading' }) });
    expect(byText(PRACTICE)).toHaveLength(0);
  });

  it('retries a failed practice request as itself', async () => {
    const start = vi.fn();
    const onSend = vi.fn();
    const failed = { situation: null };
    await render({
      conversation: chat({
        status: 'error',
        failure: 'server',
        failedPractice: failed,
        draft: 'half typed',
      }),
      onSend,
      practice: { video: true, start },
    });

    await press('Thử lại');
    expect(start).toHaveBeenCalledWith(failed);
    expect(onSend).not.toHaveBeenCalled();
  });

  it('retries a failed question by sending it again', async () => {
    const start = vi.fn();
    const onSend = vi.fn();
    await render({
      conversation: chat({ status: 'error', failure: 'server', draft: 'why' }),
      onSend,
      practice: { video: true, start },
    });

    await press('Thử lại');
    expect(onSend).toHaveBeenCalled();
    expect(start).not.toHaveBeenCalled();
  });
});

describe('BtwDialog footnote', () => {
  it('says what a video chat and its practice button send', async () => {
    await render();

    expect(document.body.textContent).toContain(
      'Gửi câu hỏi, lịch sử và ngữ cảnh đã chọn tới Gemini; Tạo context luyện nói gửi thêm tiêu đề, kênh, link, phụ đề. RiffEcho không lưu lại.',
    );
  });

  it('speaks of a situation where there is no video', async () => {
    await render({ practice: { video: false, start: () => {} } });

    expect(document.body.textContent).toContain(
      'Gửi câu hỏi và lịch sử chat tới Gemini; Tạo context luyện nói gửi thêm một tình huống. RiffEcho không lưu lại.',
    );
  });
});

const voiceView = (patch: Partial<BtwVoiceView> = {}): BtwVoiceView => ({
  ready: true,
  supported: true,
  engine: 'device',
  active: false,
  requesting: false,
  stopping: false,
  transcript: '',
  statusLine: null,
  error: null,
  hint: null,
  disclosure:
    'Khi nói, âm thanh chỉ ở trên máy để Chrome nhận dạng; RiffEcho không lưu âm thanh hay bản chép.',
  start: vi.fn(),
  stop: vi.fn(),
  cancel: vi.fn(),
  ...patch,
});

const byLabel = (label: string) =>
  document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);

describe('BtwDialog voice input', () => {
  it('adds a mic button that starts speaking and shows the disclosure', async () => {
    const start = vi.fn();
    const view = voiceView({ start, hint: 'Model TinyASR chưa tải.' });
    await render({
      conversation: empty(),
      practice: { video: true, start: () => {} },
      voice: view,
    });

    const mic = byLabel('Nói câu hỏi')!;
    expect(mic.getAttribute('aria-pressed')).toBe('false');
    expect(document.body.textContent).toContain(view.hint!);
    expect(document.body.textContent).toContain(view.disclosure!);
    await act(async () => mic.click());
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('stops speaking, locks the composer and blocks requests while listening', async () => {
    const stop = vi.fn();
    const onSend = vi.fn();
    const onNewChat = vi.fn();
    const cancel = vi.fn();
    await render({
      conversation: empty(),
      onSend,
      onNewChat,
      practice: { video: true, start: () => {} },
      voice: voiceView({
        active: true,
        stop,
        cancel,
        transcript: 'why is',
        statusLine: 'Đang nghe — bấm Dừng khi nói xong.',
      }),
    });

    const stopButton = byLabel('Dừng nói')!;
    expect(stopButton.getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('textarea')!.readOnly).toBe(true);
    expect(byLabel('Gửi câu hỏi')!.disabled).toBe(true);
    expect(byText(PRACTICE)[0]!.disabled).toBe(true);
    expect(document.body.textContent).toContain('Đang nghe — bấm Dừng khi nói xong.');
    await act(async () => stopButton.click());
    expect(stop).toHaveBeenCalledTimes(1);

    const draft = chat({ messages: [], locked: false, draft: 'why is' });
    await act(async () => root?.unmount());
    document.body.innerHTML = '';
    await render({
      conversation: draft,
      practice: { video: true, start: () => {} },
      voice: voiceView({ active: true }),
    });
    const textarea = document.querySelector('textarea')!;
    await act(async () => {
      textarea.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
      );
    });
    expect(onSend).not.toHaveBeenCalled();
  });

  it('cancels voice on New chat and when the dialog closes', async () => {
    const cancel = vi.fn();
    const onNewChat = vi.fn();
    const onOpenChange = vi.fn();
    await render({
      onNewChat,
      onOpenChange,
      voice: voiceView({ cancel }),
    });

    await act(async () =>
      byLabel('Cuộc trò chuyện mới')!.click(),
    );
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(onNewChat).toHaveBeenCalledTimes(1);

    await act(async () => {
      document
        .querySelector<HTMLElement>('[data-slot="dialog-close"]')!
        .click();
    });
    expect(cancel).toHaveBeenCalledTimes(2);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('shows a voice error and hides the idle hint', async () => {
    await render({
      conversation: empty(),
      practice: { video: true, start: () => {} },
      voice: voiceView({
        error: 'Chưa được cấp quyền micro để nói — cho phép micro rồi thử lại.',
        hint: 'Model TinyASR chưa tải — tải trong Cài đặt → Luyện tập.',
      }),
    });

    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      'Chưa được cấp quyền micro',
    );
    expect(document.body.textContent).not.toContain('Model TinyASR chưa tải');
  });

  it('disables the mic when the chosen engine is unsupported', async () => {
    await render({
      conversation: empty(),
      practice: { video: true, start: () => {} },
      voice: voiceView({
        supported: false,
        hint: 'Thiết bị này chưa hỗ trợ nói trên máy cho /btw.',
      }),
    });

    expect(byLabel('Nói câu hỏi')!.disabled).toBe(true);
    expect(document.body.textContent).toContain('chưa hỗ trợ nói trên máy');
  });
});
