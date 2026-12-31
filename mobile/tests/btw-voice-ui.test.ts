// @vitest-environment happy-dom
/** Voice input in the mobile Hỏi AI sheet. */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BtwSheet } from '@/screens/BtwSheet';
import type { BtwVoiceView } from '@riff/lib/btw-voice';

import { parts } from './support-sheet';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let root: Root | null = null;

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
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
    'Khi nói, âm thanh chỉ ở trên máy để hệ thống nhận dạng giọng nói; RiffEcho không lưu âm thanh hay bản chép.',
  start: vi.fn(),
  stop: vi.fn(),
  cancel: vi.fn(),
  ...patch,
});

async function render(options: {
  voice?: BtwVoiceView;
  locked?: boolean;
  draft?: string;
  failure?: 'empty' | null;
  onClose?: () => void;
  onNewChat?: () => void;
  onSend?: () => void;
} = {}) {
  const noop = () => {};
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () =>
    root!.render(
      createElement(BtwSheet, {
        conversation: {
          messages:
            options.locked === false
              ? []
              : [
                  { id: 1, role: 'user', content: 'a question' },
                  { id: 2, role: 'assistant', content: 'an answer' },
                ],
          status: options.failure ? 'error' : 'idle',
          failure: options.failure ?? null,
          failedPractice: null,
          draft: options.draft ?? '',
          context: 'none',
          locked: options.locked ?? true,
          practice: { video: true, start: noop },
        } as never,
        canRiff: true,
        canVideo: true,
        providerLabel: 'Gemini',
        triggerRef: { current: null },
        onClose: options.onClose ?? noop,
        onDraftChange: noop,
        onContextChange: noop,
        onSend: options.onSend ?? noop,
        onStop: noop,
        onNewChat: options.onNewChat ?? noop,
        voice: options.voice,
      }),
    ),
  );
}

const byLabel = (label: string) =>
  document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
const byText = (label: string) =>
  Array.from(document.querySelectorAll('button')).find(
    (button) => button.textContent?.trim() === label,
  )!;

describe('BtwSheet voice input', () => {
  it('starts speaking from the mic button and shows hint + disclosure', async () => {
    const start = vi.fn();
    const voice = voiceView({
      start,
      hint: 'Model TinyASR chưa tải — tải trong Cài đặt → Luyện tập.',
    });
    await render({ voice, locked: false });

    const mic = byLabel('Nói câu hỏi')!;
    expect(mic.className).toContain('min-h-11');
    expect(mic.className).toContain('min-w-11');
    expect(mic.getAttribute('aria-pressed')).toBe('false');
    expect(document.body.textContent).toContain(voice.hint!);
    expect(document.body.textContent).toContain(voice.disclosure!);
    await act(async () => mic.click());
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('stops speaking and blocks sending, context and practice while active', async () => {
    const stop = vi.fn();
    const onSend = vi.fn();
    const voice = voiceView({
      active: true,
      stop,
      transcript: 'why is',
      statusLine: 'Đang nghe — bấm Dừng khi nói xong.',
    });
    await render({ voice, locked: false, draft: 'why is', onSend });

    expect(byLabel('Dừng nói')!.getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('textarea')!.readOnly).toBe(true);
    expect(byLabel('Gửi câu hỏi')!.disabled).toBe(true);
    expect(byText('Tạo context luyện nói').disabled).toBe(true);
    expect(document.body.textContent).toContain(
      'Đang nghe — bấm Dừng khi nói xong.',
    );
    for (const label of ['Không', 'Câu này', 'Cả video']) {
      expect((byText(label) as HTMLButtonElement).disabled).toBe(true);
    }
    await act(async () => {
      document.querySelector('textarea')!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
      );
    });
    expect(onSend).not.toHaveBeenCalled();
    await act(async () => byLabel('Dừng nói')!.click());
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('cancels voice on New chat and on sheet close', async () => {
    const cancel = vi.fn();
    const onNewChat = vi.fn();
    const onClose = vi.fn();
    await render({ voice: voiceView({ cancel }), onNewChat, onClose });

    await act(async () => byLabel('Cuộc trò chuyện mới')!.click());
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(onNewChat).toHaveBeenCalledTimes(1);

    await act(async () => {
      parts().close.click();
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(cancel).toHaveBeenCalledTimes(2);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows errors instead of the idle hint and disables Retry while listening', async () => {
    await render({
      voice: voiceView({
        active: true,
        error: 'Cần quyền micro để nói — cho phép micro trong cài đặt thiết bị rồi thử lại.',
        hint: 'Model TinyASR chưa tải — tải trong Cài đặt → Luyện tập.',
      }),
      locked: false,
      failure: 'empty',
    });

    expect(
      Array.from(document.querySelectorAll('[role="alert"]')).some((node) =>
        node.textContent?.includes('Cần quyền micro'),
      ),
    ).toBe(true);
    expect(document.body.textContent).not.toContain('Model TinyASR chưa tải');
    expect(byText('Thử lại').disabled).toBe(true);
  });

  it('disables the mic when the engine cannot be used', async () => {
    await render({
      voice: voiceView({
        supported: false,
        hint: 'Thiết bị này chưa hỗ trợ nói trên máy cho /btw.',
      }),
      locked: false,
    });

    expect(byLabel('Nói câu hỏi')!.disabled).toBe(true);
    expect(document.body.textContent).toContain('chưa hỗ trợ nói trên máy');
  });
});
