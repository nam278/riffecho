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
