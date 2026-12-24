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
