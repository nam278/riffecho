// @vitest-environment happy-dom
/** A chat message and its copy button (Hỏi AI, both apps). */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ChatBubble } from '@/components/ChatBubble';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const ANSWER = 'Dòng một.\n\n- "hang out": đi chơi\n  thụt lề  ';

let root: Root | null = null;
let writeText: ReturnType<typeof vi.fn>;
let execCommand: ReturnType<typeof vi.fn>;
/** What a `copy` command would have taken: the focused textarea. */
let taken: { text: string; parent: Element | null } | null;

function setClipboard(value: unknown) {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value });
}

beforeEach(() => {
  vi.useFakeTimers();
  writeText = vi.fn(async () => undefined);
  setClipboard({ writeText });
  taken = null;
  execCommand = vi.fn(() => {
    const area = document.activeElement;
    if (area instanceof HTMLTextAreaElement) {
      const text = area.value.slice(area.selectionStart, area.selectionEnd);
      taken = { text, parent: area.parentElement };
    }
    return true;
  });
  Object.defineProperty(document, 'execCommand', {
    configurable: true,
    value: execCommand,
  });
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  vi.useRealTimers();
});

async function render(
  ...messages: {
    role: 'user' | 'assistant';
    content: string;
    cut?: boolean;
  }[]
) {
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () =>
    root!.render(
      createElement(
        'div',
        null,
        messages.map((message, index) =>
          createElement(ChatBubble, { key: index, ...message }),
        ),
      ),
    ),
  );
}

const button = (name: string) =>
  document.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
const statuses = () =>
  Array.from(document.querySelectorAll('[role="status"]'), (node) =>
    node.textContent ?? '',
  );
const tap = (element: HTMLElement) =>
  act(async () => {
    element.focus();
    element.click();
    await vi.advanceTimersByTimeAsync(0);
  });
const later = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

describe('ChatBubble', () => {
  it('says a cut answer is cut, outside the bubble and the copy', async () => {
    await render(
      { role: 'assistant', content: 'Half of it', cut: true },
      { role: 'assistant', content: 'Whole.' },
    );
    const note = Array.from(document.querySelectorAll('p')).filter((node) =>
      node.textContent?.startsWith('Chưa đầy đủ'),
    );
    expect(note).toHaveLength(1);
    const bubble = document.querySelector('.whitespace-pre-wrap')!;
    expect(bubble.textContent).not.toContain('Chưa đầy đủ');

    await tap(button('Chép câu trả lời'));
    expect(writeText).toHaveBeenCalledWith('Half of it');
  });

  it('copies the answer exactly as received and names whose it is', async () => {
    await render(
      { role: 'user', content: 'Câu hỏi\ncủa tôi' },
      { role: 'assistant', content: ANSWER },
    );

    await tap(button('Chép câu trả lời'));
    expect(writeText).toHaveBeenLastCalledWith(ANSWER);
    await tap(button('Chép câu hỏi'));
    expect(writeText).toHaveBeenLastCalledWith('Câu hỏi\ncủa tôi');
    expect(execCommand).not.toHaveBeenCalled();
  });

  it('says Đã chép for 1.5 s, announced once, with focus on the button', async () => {
    await render({ role: 'assistant', content: ANSWER });
    const copy = button('Chép câu trả lời');
    expect(copy.querySelector('.lucide-copy')).not.toBeNull();
    expect(statuses()).toEqual(['']);

    await tap(copy);
    expect(copy.textContent).toBe('Đã chép');
    expect(copy.querySelector('.lucide-check')).not.toBeNull();
    expect(statuses()).toEqual(['Đã chép']);
    expect(document.activeElement).toBe(copy);

    await later(1400);
    expect(copy.textContent).toBe('Đã chép');
    await later(200);
    expect(copy.textContent).toBe('');
    expect(copy.querySelector('.lucide-copy')).not.toBeNull();
    expect(statuses()).toEqual(['']);
  });

  it('falls back to a selected textarea beside the button when refused', async () => {
    writeText.mockRejectedValue(new Error('NotAllowedError'));
    await render({ role: 'assistant', content: ANSWER });
    const bubble = document.querySelector('.whitespace-pre-wrap')!;
    const range = document.createRange();
    range.selectNodeContents(bubble);
    document.getSelection()!.removeAllRanges();
    document.getSelection()!.addRange(range);

    const copy = button('Chép câu trả lời');
    await tap(copy);

    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(taken?.text).toBe(ANSWER);
    // Inside the message, so a dialog's focus trap lets it take focus.
    expect(taken?.parent?.contains(copy)).toBe(true);
    expect(document.querySelector('textarea')).toBeNull();
    expect(document.activeElement).toBe(copy);
    expect(document.getSelection()!.toString()).toBe(bubble.textContent);
    expect(copy.textContent).toBe('Đã chép');
  });

  it('falls back when there is no clipboard API', async () => {
    setClipboard(undefined);
    await render({ role: 'user', content: 'hỏi' });

    await tap(button('Chép câu hỏi'));
    expect(taken?.text).toBe('hỏi');
    expect(statuses()).toEqual(['Đã chép']);
  });

  it.each([
    ['refuses', () => false],
    [
      'throws',
      () => {
        throw new Error('no');
      },
    ],
  ])('says so when the copy command %s too', async (_name, command) => {
    writeText.mockRejectedValue(new Error('NotAllowedError'));
    execCommand.mockImplementation(command);
    await render({ role: 'assistant', content: ANSWER });
    const copy = button('Chép câu trả lời');

    await tap(copy);
    expect(copy.textContent).toBe('Không chép được');
    expect(statuses()).toEqual(['Không chép được']);
    expect(document.querySelector('textarea')).toBeNull();
    await later(1600);
    expect(copy.textContent).toBe('');
  });

  it('shows the state on the last message copied only', async () => {
    await render(
      { role: 'user', content: 'one' },
      { role: 'assistant', content: 'two' },
    );
    await tap(button('Chép câu hỏi'));
    await later(1000);
    await tap(button('Chép câu trả lời'));
    expect(button('Chép câu hỏi').textContent).toBe('');
    expect(button('Chép câu trả lời').textContent).toBe('Đã chép');

    // Again on the same one: the time starts over.
    await later(1000);
    await tap(button('Chép câu trả lời'));
    await later(1000);
    expect(button('Chép câu trả lời').textContent).toBe('Đã chép');
  });

  it('ignores an earlier copy that finishes after a later one', async () => {
    let finish = () => {};
    writeText.mockImplementationOnce(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );
    await render(
      { role: 'user', content: 'slow' },
      { role: 'assistant', content: 'fast' },
    );
    await tap(button('Chép câu hỏi'));
    await tap(button('Chép câu trả lời'));
    await act(async () => finish());

    expect(button('Chép câu hỏi').textContent).toBe('');
    expect(button('Chép câu trả lời').textContent).toBe('Đã chép');
  });

  it('leaves no timer behind when the chat is cleared', async () => {
    await render({ role: 'assistant', content: 'two' });
    await tap(button('Chép câu trả lời'));
    await act(async () => root?.unmount());
    root = null;

    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps its hidden status inside itself', async () => {
    await render({ role: 'assistant', content: 'two' });
    const status = document.querySelector('[role="status"]')!;

    // Unpositioned, it lands outside a scrolling chat and stretches the dialog.
    expect(status.parentElement!.className.split(' ')).toContain('relative');
  });

  it('keeps the wording of a message as text', async () => {
    await render({ role: 'assistant', content: ANSWER });

    expect(document.querySelector('.whitespace-pre-wrap')?.textContent).toBe(
      ANSWER,
    );
  });
});
