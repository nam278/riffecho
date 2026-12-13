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

vi.mock('@/platform/speech-synthesis', () => ({
  speakOnDevice: vi.fn(async () => undefined),
  stopOnDeviceSpeech: vi.fn(),
}));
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
          aiProvider: 'gemini',
          aiManualBaseUrl: '',
          aiTtsEnabled: false,
          aiTtsVoice: 'Kore',
          aiTtsModel: 'gemini-3.8-flash-lite-tts',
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
        onClose: () => undefined,
        triggerRef: { current: null },
        lookup: props.lookup as (text: string) => Promise<LookupResult>,
        onBtwCommand: props.onBtwCommand,
        ttsSettings: {
          aiProvider: 'gemini',
          aiManualBaseUrl: '',
          aiTtsEnabled: false,
          aiTtsVoice: 'Kore',
          aiTtsModel: 'gemini-3.8-flash-lite-tts',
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
