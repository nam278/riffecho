// @vitest-environment happy-dom
/**
 * LookupSheet no-gloss copy (#183 review): definitions without a
 * Vietnamese gloss show only the gloss hint — never a false
 * "Không tìm thấy trong từ điển." above visible definitions. The
 * not-found line appears only when the dictionary itself is empty.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { LookupResult } from '@riff/lib/lookup';

const speech = vi.hoisted(() => ({
  speakOnDevice: vi.fn(
    async (_text: string, _onEnd?: () => void): Promise<void> => undefined,
  ),
  stopOnDeviceSpeech: vi.fn(),
}));

vi.mock('@/platform/speech-synthesis', () => speech);
vi.mock('@/platform/tts-playback', () => ({
  unlockAudioContext: vi.fn(() => null),
  playBase64Audio: vi.fn(async () => ({ stop: vi.fn() })),
}));
vi.mock('@/platform/native-http', () => ({
  nativeFetch: vi.fn(async () => {
    throw new Error('no network in test');
  }),
}));

import { LookupSheet } from '@/screens/LookupSheet';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const roots: Root[] = [];

function resultWith(definitions: LookupResult['definitions']): LookupResult {
  return {
    text: 'hello',
    translation: null,
    phonetic: '/həˈləʊ/',
    definitions,
    glossSource: 'none',
    glossHint: null,
    aiFallback: false,
  };
}

async function renderSheet(result: LookupResult): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(LookupSheet, {
        storage: { getAiKey: async () => null } as never,
        initialText: 'hello',
        onClose: () => undefined,
        triggerRef: { current: null },
        lookup: vi.fn(async () => result),
        onBtwCommand: null,
        ttsSettings: {
          aiTtsEnabled: false,
          aiTtsVoice: 'Kore',
          aiTtsModel: 'gemini-3.8-flash-lite-tts',
          kittenTtsVoice: 'Eleanor',
        },
      }),
    );
  });
  for (let i = 0; i < 40 && !container.textContent?.includes('dictionaryapi.dev'); i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
  return container;
}

afterEach(async () => {
  while (roots.length > 0) {
    const root = roots.pop() as Root;
    await act(async () => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
  speech.speakOnDevice.mockReset();
  speech.speakOnDevice.mockImplementation(
    async (_text: string, _onEnd?: () => void): Promise<void> => undefined,
  );
  speech.stopOnDeviceSpeech.mockReset();
});

describe('LookupSheet no-gloss copy', () => {
  it('definitions without gloss: hint only, no false not-found line', async () => {
    const container = await renderSheet(
      resultWith([
        { partOfSpeech: 'noun', definition: 'A greeting.', example: null },
      ]),
    );
    const text = container.textContent ?? '';
    expect(text).toContain('A greeting.');
    expect(text).toContain('Không có nghĩa tiếng Việt cho lựa chọn này.');
    expect(text).not.toContain('Không tìm thấy trong từ điển');
  });

  it('empty dictionary for a single word keeps the not-found line', async () => {
    const container = await renderSheet(resultWith([]));
    const text = container.textContent ?? '';
    expect(text).toContain('Không tìm thấy trong từ điển.');
  });
});

async function renderSheetCustom(props: {
  initialText: string;
  lookup: ReturnType<typeof vi.fn>;
  onBtwCommand: ((question: string) => void) | null;
  onClose?: () => void;
}): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(LookupSheet, {
        storage: { getAiKey: async () => null } as never,
        initialText: props.initialText,
        onClose: props.onClose ?? (() => undefined),
        triggerRef: { current: null },
        lookup: props.lookup as (text: string) => Promise<LookupResult>,
        onBtwCommand: props.onBtwCommand,
        ttsSettings: {
          aiTtsEnabled: false,
          aiTtsVoice: 'Kore',
          aiTtsModel: 'gemini-3.8-flash-lite-tts',
          kittenTtsVoice: 'Eleanor',
        },
      }),
    );
  });
  for (let i = 0; i < 10; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
  return container;
}

describe('LookupSheet /btw hand-off (#184 review)', () => {
  it('a prefilled /btw command seeds the chat and never fires a lookup', async () => {
    const lookup = vi.fn(async () => resultWith([]));
    const onBtwCommand = vi.fn();
    await renderSheetCustom({
      initialText: '/btw dịch câu này',
      lookup,
      onBtwCommand,
    });
    expect(onBtwCommand).toHaveBeenCalledTimes(1);
    expect(onBtwCommand).toHaveBeenCalledWith('dịch câu này');
    expect(lookup).not.toHaveBeenCalled();
  });

  it('a locked prefilled /btw shows the hint and fires no lookup', async () => {
    const lookup = vi.fn(async () => resultWith([]));
    const container = await renderSheetCustom({
      initialText: '/btw hỏi gì đó',
      lookup,
      onBtwCommand: null,
    });
    expect(lookup).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Chưa mở được /btw');
  });

  it('typing /btw in the sheet and submitting seeds the chat', async () => {
    const lookup = vi.fn(async () => resultWith([]));
    const onBtwCommand = vi.fn();
    const container = await renderSheetCustom({
      initialText: '',
      lookup,
      onBtwCommand,
    });
    const input = container.querySelector('input');
    expect(input).not.toBeNull();
    const setter = Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(input as HTMLInputElement),
      'value',
    )?.set;
    await act(async () => {
      setter?.call(input, '/btw hỏi tiếp');
      input?.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      container
        .querySelector('form')
        ?.dispatchEvent(
          new Event('submit', { bubbles: true, cancelable: true }),
        );
    });
    expect(onBtwCommand).toHaveBeenCalledWith('hỏi tiếp');
    expect(lookup).not.toHaveBeenCalled();
  });
});

describe('LookupSheet instant feedback + nested lookup', () => {
  async function waitForText(
    container: HTMLElement,
    text: string,
  ): Promise<void> {
    for (
      let i = 0;
      i < 40 && !(container.textContent ?? '').includes(text);
      i += 1
    ) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 5));
      });
    }
  }

  function findButton(
    container: HTMLElement,
    label: string,
  ): HTMLElement | null {
    return container.querySelector<HTMLElement>(
      `button[aria-label="${label}"]`,
    );
  }

  it('shows the loading row immediately for a prefilled query', async () => {
    const lookup = vi.fn(
      () => new Promise<LookupResult>(() => undefined),
    );
    const container = await renderSheetCustom({
      initialText: 'hello',
      lookup,
      onBtwCommand: null,
    });
    expect(lookup).toHaveBeenCalledWith('hello', expect.any(Function));
    expect(container.textContent).toContain('Đang tra “hello”');
  });

  it('shows dictionary definitions while the gloss is still pending', async () => {
    const partial = resultWith([
      { partOfSpeech: 'noun', definition: 'A greeting.', example: null },
    ]);
    const lookup = vi.fn(
      (
        _text: string,
        onDictionaryReady?: (partial: LookupResult) => void,
      ) => {
        onDictionaryReady?.(partial);
        return new Promise<LookupResult>(() => undefined);
      },
    );
    const container = await renderSheetCustom({
      initialText: 'hello',
      lookup,
      onBtwCommand: null,
    });
    expect(container.textContent).toContain('A greeting.');
    expect(container.textContent).not.toContain('Đang tra');
  });

  it('tapping a definition word looks it up nested; back restores without refetch', async () => {
    const lookup = vi.fn(async (text: string) => ({
      ...resultWith([
        {
          partOfSpeech: 'noun',
          definition:
            text === 'greeting' ? 'A salutation.' : 'A greeting.',
          example: text === 'greeting' ? null : 'Say hello warmly.',
        },
      ]),
      text,
    }));
    const container = await renderSheetCustom({
      initialText: 'hello',
      lookup,
      onBtwCommand: null,
    });
    await waitForText(container, 'A greeting.');
    expect(container.textContent).toContain('A greeting.');

    const nestedButton = findButton(container, 'Tra tiếp từ greeting');
    expect(nestedButton).not.toBeNull();
    await act(async () => {
      nestedButton?.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true }),
      );
    });
    await waitForText(container, 'A salutation.');
    expect(container.textContent).toContain('A salutation.');
    expect(container.textContent).toContain('hello › greeting');
    expect(findButton(container, 'Quay lại tra từ trước')).not.toBeNull();

    const backButton = findButton(container, 'Quay lại tra từ trước');
    await act(async () => {
      backButton?.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true }),
      );
    });
    await waitForText(container, 'A greeting.');
    expect(container.textContent).toContain('A greeting.');
    const helloCalls = lookup.mock.calls.filter(
      (call) => call[0] === 'hello',
    );
    expect(helloCalls).toHaveLength(1);
  });
});

describe('LookupSheet pending partial frame (review fix)', () => {
  async function waitForText(
    container: HTMLElement,
    text: string,
  ): Promise<void> {
    for (
      let i = 0;
      i < 40 && !(container.textContent ?? '').includes(text);
      i += 1
    ) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 5));
      });
    }
  }

  it('backing into a pending partial re-runs it instead of restoring it stuck', async () => {
    let helloCalls = 0;
    const partialHello = resultWith([
      { partOfSpeech: 'noun', definition: 'A greeting.', example: null },
    ]);
    const lookup = vi.fn(
      (
        text: string,
        onDictionaryReady?: (partial: LookupResult) => void,
      ): Promise<LookupResult> => {
        if (text === 'hello') {
          helloCalls += 1;
          if (helloCalls === 1) {
            onDictionaryReady?.(partialHello);
            return new Promise<LookupResult>(() => undefined);
          }
          return Promise.resolve({
            ...resultWith([
              {
                partOfSpeech: 'noun',
                definition: 'A greeting.',
                example: null,
              },
            ]),
            text: 'hello',
            translation: 'xin chào',
            glossSource: 'ai' as const,
          });
        }
        return Promise.resolve({
          ...resultWith([
            {
              partOfSpeech: 'noun',
              definition: 'A salutation.',
              example: null,
            },
          ]),
          text,
        });
      },
    );
    const container = await renderSheetCustom({
      initialText: 'hello',
      lookup,
      onBtwCommand: null,
    });
    await waitForText(container, 'A greeting.');
    // While the gloss is pending the sheet must not claim there is none.
    expect(container.textContent).not.toContain(
      'Không có nghĩa tiếng Việt cho lựa chọn này.',
    );
    expect(container.textContent).toContain('đang tra…');

    const nestedButton = container.querySelector<HTMLElement>(
      'button[aria-label="Tra tiếp từ greeting"]',
    );
    expect(nestedButton).not.toBeNull();
    await act(async () => {
      nestedButton?.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true }),
      );
    });
    await waitForText(container, 'A salutation.');

    const backButton = container.querySelector<HTMLElement>(
      'button[aria-label="Quay lại tra từ trước"]',
    );
    await act(async () => {
      backButton?.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true }),
      );
    });
    await waitForText(container, 'xin chào');
    expect(container.textContent).toContain('xin chào');
    expect(helloCalls).toBe(2);
  });
});

describe('LookupSheet enter/exit motion', () => {
  const originalMatchMedia = window.matchMedia;

  function stubMotionPreference(matches: boolean): void {
    window.matchMedia = ((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;
  }

  function backdropAndPanel(container: HTMLElement): {
    backdrop: HTMLElement | null;
    panel: HTMLElement | null;
  } {
    const backdrop = container.querySelector<HTMLElement>(
      'button[aria-hidden="true"]',
    );
    return { backdrop, panel: backdrop?.nextElementSibling as HTMLElement | null };
  }

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it('mounts with a slide-up/fade enter animation on panel and backdrop', async () => {
    const container = await renderSheetCustom({
      initialText: 'hello',
      lookup: vi.fn(async () => resultWith([])),
      onBtwCommand: null,
    });
    const { backdrop, panel } = backdropAndPanel(container);
    // Compositor-only motion classes (transform/opacity keyframes in
    // styles.css) — never the tw-animate enter keyframe, whose
    // filter/scale animation would repaint the panel every frame.
    expect(panel?.className).toContain('lookup-sheet-in');
    expect(panel?.className).not.toContain('animate-in');
    expect(backdrop?.className).toContain('lookup-backdrop-in');
  });

  it('close plays the exit animation first, then calls onClose exactly once', async () => {
    stubMotionPreference(false);
    const onClose = vi.fn();
    const container = await renderSheetCustom({
      initialText: 'hello',
      lookup: vi.fn(async () => resultWith([])),
      onBtwCommand: null,
      onClose,
    });
    const closeButton = container.querySelector<HTMLElement>(
      'button[aria-label="Đóng"]',
    );
    expect(closeButton).not.toBeNull();
    await act(async () => {
      closeButton?.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true }),
      );
    });
    // Still closing: parent not told yet, panel carries the exit classes.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(backdropAndPanel(container).panel?.className).toContain(
      'lookup-sheet-out',
    );
    expect(backdropAndPanel(container).backdrop?.className).toContain(
      'lookup-backdrop-out',
    );
    // Panel controls must not fire lookups/speech during the exit.
    expect(backdropAndPanel(container).panel?.className).toContain(
      'pointer-events-none',
    );
    // A second press during the exit must not double-close.
    await act(async () => {
      closeButton?.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true }),
      );
    });
    for (let i = 0; i < 40 && onClose.mock.calls.length === 0; i += 1) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
    }
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('reduced-motion closes immediately without the exit delay', async () => {
    stubMotionPreference(true);
    const onClose = vi.fn();
    const container = await renderSheetCustom({
      initialText: 'hello',
      lookup: vi.fn(async () => resultWith([])),
      onBtwCommand: null,
      onClose,
    });
    const closeButton = container.querySelector<HTMLElement>(
      'button[aria-label="Đóng"]',
    );
    await act(async () => {
      closeButton?.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true }),
      );
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('lookup speaker feedback', () => {
  it('spins while the voice prepares and pulses while it plays until the utterance ends', async () => {
    let finishSpeech: (() => void) | undefined;
    let resolveSpeak: (() => void) | undefined;
    speech.speakOnDevice.mockImplementationOnce(
      (_text: string, onEnd?: () => void) =>
        new Promise<void>((resolve) => {
          finishSpeech = onEnd;
          resolveSpeak = resolve;
        }),
    );
    const container = await renderSheet(
      resultWith([
        { partOfSpeech: 'noun', definition: 'A greeting.', example: null },
      ]),
    );
    const speaker = () =>
      container.querySelector<HTMLButtonElement>(
        'button[aria-label="Nghe phát âm hello"]',
      );
    expect(speaker()).not.toBeNull();
    await act(async () => {
      speaker()?.click();
    });
    for (let i = 0; i < 40 && resolveSpeak === undefined; i += 1) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 5));
      });
    }
    expect(resolveSpeak).toBeDefined();
    expect(speaker()?.getAttribute('aria-busy')).toBe('true');
    expect(speaker()?.disabled).toBe(true);
    expect(speaker()?.querySelector('svg.animate-spin')).not.toBeNull();

    await act(async () => {
      resolveSpeak?.();
    });
    for (
      let i = 0;
      i < 40 && speaker()?.getAttribute('data-speaking') !== 'true';
      i += 1
    ) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 5));
      });
    }
    expect(speaker()?.getAttribute('aria-busy')).toBe('false');
    expect(speaker()?.disabled).toBe(false);
    expect(speaker()?.getAttribute('data-speaking')).toBe('true');
    expect(speaker()?.querySelector('svg.animate-pulse')).not.toBeNull();

    await act(async () => {
      finishSpeech?.();
    });
    expect(speaker()?.hasAttribute('data-speaking')).toBe(false);
    expect(speaker()?.querySelector('svg.animate-pulse')).toBeNull();
  });
});
