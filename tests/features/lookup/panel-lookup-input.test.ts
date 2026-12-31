// @vitest-environment happy-dom
/**
 * The lookup row: Tra từ and the **Hỏi AI** button (owner 2026-12-25), so the
 * chat no longer needs `/btw` typed by hand.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PanelLookupInput } from '@/features/lookup/components/PanelLookupInput';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;

async function render({ lookupEnabled = true, btwEnabled = true } = {}) {
  const onSubmit = vi.fn();
  // True: the chat took the question (it is not waiting for an answer).
  const onBtw = vi.fn((_question: string) => true);
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () =>
    root?.render(
      createElement(PanelLookupInput, {
        lookupEnabled,
        btwEnabled,
        onSubmit,
        onBtw,
      }),
    ),
  );
  return { onSubmit, onBtw };
}

afterEach(async () => {
  await act(async () => root?.unmount());
  document.body.innerHTML = '';
});

const input = () => document.querySelector('input')!;

const button = (name: string) =>
  document.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`);

const buttonNames = () =>
  [...document.querySelectorAll('button')].map((node) =>
    node.getAttribute('aria-label'),
  );

async function type(value: string) {
  const setValue = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )!.set!;
  await act(async () => {
    setValue.call(input(), value);
    input().dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function click(name: string) {
  await act(async () => button(name)!.click());
}

/**
 * happy-dom has no implicit submission, so this is the HTML rule for a form
 * with one text field: Enter clicks the first submit button (a disabled one
 * swallows it); with no submit button the form submits.
 */
async function pressEnter() {
  const form = input().form!;
  const submitter = form.querySelector<HTMLButtonElement>(
    'button[type="submit"]',
  );
  await act(async () => {
    if (submitter) {
      submitter.click();
    } else {
      form.requestSubmit();
    }
  });
}

describe('lookup and /btw both on', () => {
  it('shows input, Tra từ and Hỏi AI', async () => {
    await render();

    expect(buttonNames()).toEqual(['Tra từ', 'Hỏi AI']);
    expect(button('Hỏi AI')!.title).toBe('Hỏi AI');
    expect(input().placeholder).toBe('Tra từ, cụm hoặc câu ngắn…');
    expect(input().getAttribute('aria-label')).toBe('Tra từ hoặc hỏi AI');
    // Room for a long question without typing /btw first.
    expect(input().maxLength).toBe(2005);
  });

  it('Hỏi AI opens the chat with the typed text and clears the box', async () => {
    const { onBtw, onSubmit } = await render();
    await type('  break a leg  ');
    await click('Hỏi AI');

    expect(onBtw.mock.calls).toEqual([['break a leg']]);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(input().value).toBe('');
  });

  it('Hỏi AI on an empty box opens the chat with no question', async () => {
    const { onBtw } = await render();
    await click('Hỏi AI');

    expect(onBtw.mock.calls).toEqual([['']]);
  });

  it('Enter on plain text still looks it up', async () => {
    const { onBtw, onSubmit } = await render();
    await type('break a leg');
    await pressEnter();

    expect(onSubmit.mock.calls.map(([text]) => text)).toEqual(['break a leg']);
    expect(onBtw).not.toHaveBeenCalled();
  });

  it('hands the lookup a live rect resolver tied to the input form', async () => {
    const { onSubmit } = await render();
    const form = input().form!;
    let top = 40;
    vi.spyOn(form, 'getBoundingClientRect').mockImplementation(
      () =>
        ({
          left: 12,
          top,
          right: 300,
          bottom: top + 32,
          width: 288,
          height: 32,
          x: 12,
          y: top,
          toJSON: () => ({}),
        }) as DOMRect,
    );
    await type('break a leg');
    await pressEnter();

    const anchor = onSubmit.mock.calls[0]?.[1] as {
      left: number;
      top: number;
      getRect?: () => unknown;
    };
    expect(anchor).toMatchObject({ left: 12, top: 40 });
    expect(typeof anchor.getRect).toBe('function');
    expect(anchor.getRect?.()).toEqual({
      left: 12,
      top: 40,
      right: 300,
      bottom: 72,
    });

    top = 180;
    expect(anchor.getRect?.()).toEqual({
      left: 12,
      top: 180,
      right: 300,
      bottom: 212,
    });
  });
});

describe('a typed /btw command', () => {
  it('leaves Hỏi AI as the only button', async () => {
    await render();
    await type('/btw what is a leg');

    expect(buttonNames()).toEqual(['Hỏi AI']);
  });

  it('still opens the chat on Enter', async () => {
    const { onBtw, onSubmit } = await render();
    await type('/btw what is a leg');
    await pressEnter();

    expect(onBtw.mock.calls).toEqual([['what is a leg']]);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(input().value).toBe('');
  });

  it('loses the /btw prefix when Hỏi AI is clicked', async () => {
    const { onBtw } = await render();
    await type('/BTW what is a leg');
    await click('Hỏi AI');

    expect(onBtw.mock.calls).toEqual([['what is a leg']]);
  });

  it('keeps Hỏi AI, and its focus, while Tra từ comes and goes', async () => {
    await render();
    const ask = button('Hỏi AI')!;
    ask.focus();

    await type('/btw hi');
    expect(button('Hỏi AI')).toBe(ask);
    expect(document.activeElement).toBe(ask);

    await type('hi');
    expect(buttonNames()).toEqual(['Tra từ', 'Hỏi AI']);
    expect(button('Hỏi AI')).toBe(ask);
    expect(document.activeElement).toBe(ask);
  });
});

describe('a chat still waiting for an answer', () => {
  it('leaves the question in the box, by button and by Enter', async () => {
    const { onBtw } = await render();
    onBtw.mockReturnValue(false);

    await type('break a leg');
    await click('Hỏi AI');
    expect(input().value).toBe('break a leg');

    await type('/btw what is a leg');
    await pressEnter();
    expect(input().value).toBe('/btw what is a leg');
    expect(onBtw).toHaveBeenCalledTimes(2);
  });
});

describe('/btw on, lookup off', () => {
  const chatOnly = { lookupEnabled: false, btwEnabled: true };

  it('is a chat box with only Hỏi AI', async () => {
    await render(chatOnly);

    expect(buttonNames()).toEqual(['Hỏi AI']);
    expect(input().placeholder).toBe('Hỏi AI…');
    expect(input().getAttribute('aria-label')).toBe('Hỏi AI');
    expect(input().maxLength).toBe(2005);
  });

  it('opens the chat with plain text on Enter, no /btw needed', async () => {
    const { onBtw, onSubmit } = await render(chatOnly);
    await type('how do I say this');
    await pressEnter();

    expect(onBtw.mock.calls).toEqual([['how do I say this']]);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(input().value).toBe('');
  });

  it('does nothing on Enter in an empty box', async () => {
    const { onBtw } = await render(chatOnly);
    await pressEnter();

    expect(onBtw).not.toHaveBeenCalled();
  });
});

describe('/btw off', () => {
  it('has Tra từ alone and treats /btw as a lookup', async () => {
    const { onBtw, onSubmit } = await render({ btwEnabled: false });

    expect(buttonNames()).toEqual(['Tra từ']);
    expect(input().placeholder).toBe('Tra từ, cụm hoặc câu ngắn…');
    expect(input().getAttribute('aria-label')).toBe('Tra từ');
    expect(input().maxLength).toBe(500);

    await type('/btw hi');
    expect(buttonNames()).toEqual(['Tra từ']);
    await pressEnter();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onBtw).not.toHaveBeenCalled();
  });
});
