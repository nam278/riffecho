// @vitest-environment happy-dom
/**
 * ArticleExplainSheet offer contract (#236 review): the secondary
 * "Tra từ cụm này" action exists only when the host can actually
 * open lookup. With lookup disabled the Player passes no `onLookup`,
 * so the button hides and the sheet can never dead-end (closing the
 * sheet with lookupOpen stuck true left the video paused and the
 * selection/tap effects unsubscribed).
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

const speakOnDevice = vi.hoisted(() =>
  vi.fn(
    async (_text: string, _onEnd?: () => void): Promise<void> => undefined,
  ),
);
const stopOnDeviceSpeech = vi.hoisted(() => vi.fn());

vi.mock('@/platform/kitten-tts', () => ({
  mobileLocalTts: {
    synthesize: vi.fn(async () => ({ ok: false, reason: 'unavailable' })),
  },
}));
vi.mock('@/platform/native-http', () => ({
  nativeFetch: vi.fn(async () => {
    throw new Error('no network in test');
  }),
}));
vi.mock('@/platform/speech-synthesis', () => ({
  speakOnDevice,
  stopOnDeviceSpeech,
}));
vi.mock('@/platform/tts-playback', () => ({
  unlockAudioContext: () => null,
  playBase64Audio: vi.fn(async () => {
    throw new Error('no audio in test');
  }),
}));

import { ArticleExplainSheet } from '@/screens/ArticleExplainSheet';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const SENTENCE = 'Climate talks resume today in the capital.';
const storage = { getAiKey: vi.fn(async () => null) };
const ttsSettings = {
  aiTtsEnabled: false,
  aiTtsVoice: 'Kore',
  aiTtsModel: 'gemini-3.8-flash-lite-tts',
  kittenTtsVoice: 'Eleanor',
};

const roots: Root[] = [];

async function renderSheet(overrides: {
  onLookup?: (sentence: string) => void;
  onExplain?: (
    signal?: AbortSignal,
  ) => Promise<{ status: 'done'; text: string }>;
}): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(ArticleExplainSheet, {
        sentence: SENTENCE,
        onClose: () => undefined,
        onExplain:
          overrides.onExplain ??
          (async () => ({
            status: 'done',
            text: 'Nghĩa: đàm phán khí hậu tiếp tục hôm nay ở thủ đô.',
          })),
        storage,
        ttsSettings,
        ...(overrides.onLookup !== undefined
          ? { onLookup: overrides.onLookup }
          : {}),
        triggerRef: { current: null },
      }),
    );
  });
  return container;
}

function buttonByText(
  container: HTMLElement,
  text: string,
): HTMLButtonElement | undefined {
  return [...container.querySelectorAll<HTMLButtonElement>('button')].find(
    (button) => button.textContent?.includes(text),
  );
}

afterEach(async () => {
  while (roots.length > 0) {
    const root = roots.pop() as Root;
    await act(async () => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  speakOnDevice.mockReset();
  speakOnDevice.mockImplementation(
    async (_text: string, _onEnd?: () => void): Promise<void> => undefined,
  );
  stopOnDeviceSpeech.mockReset();
});

describe('ArticleExplainSheet offer actions', () => {
  it('shows "Tra từ cụm này" and calls the host handler', async () => {
    const onLookup = vi.fn();
    const container = await renderSheet({ onLookup });

    const lookupButton = buttonByText(container, 'Tra từ cụm này');
    expect(lookupButton).toBeDefined();
    await act(async () => {
      lookupButton?.click();
    });
    expect(onLookup).toHaveBeenCalledWith(SENTENCE);
  });

  it('hides "Tra từ cụm này" when lookup is unavailable on this surface', async () => {
    const container = await renderSheet({});

    expect(buttonByText(container, 'Tra từ cụm này')).toBeUndefined();
    const explain = buttonByText(container, 'Giải thích câu này');
    expect(explain).toBeDefined();
    expect(explain?.parentElement?.className).toContain('grid-cols-1');
    expect(explain?.className).toContain('w-full');
  });

  it('puts "Giải thích câu này" and "Tra từ cụm này" on one balanced row', async () => {
    const container = await renderSheet({ onLookup: () => undefined });

    const explain = buttonByText(container, 'Giải thích câu này');
    const lookup = buttonByText(container, 'Tra từ cụm này');
    expect(explain).toBeDefined();
    expect(lookup).toBeDefined();
    const row = explain?.parentElement;
    expect(row).toBe(lookup?.parentElement);
    expect(row?.className).toContain('grid-cols-2');
    expect(explain?.className).toContain('w-full');
    expect(lookup?.className).toContain('w-full');
  });

  it('puts the speaker on the sentence row, top-aligned, and reads on tap', async () => {
    const container = await renderSheet({});
    const speaker = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Nghe phát âm câu đã chọn"]',
    );
    expect(speaker).not.toBeNull();
    expect(speaker?.closest('[data-sheet-header]')).toBeNull();
    const sentenceBox = [...container.querySelectorAll('p')].find(
      (node) => node.textContent === SENTENCE,
    );
    expect(sentenceBox).not.toBeUndefined();
    const row = sentenceBox?.parentElement;
    expect(row?.contains(speaker)).toBe(true);
    expect(row?.className).toContain('items-start');
    expect(speaker?.className).toContain('shrink-0');
    expect(sentenceBox?.className).toContain('flex-1');

    await act(async () => {
      speaker?.click();
    });
    for (let i = 0; i < 20 && speakOnDevice.mock.calls.length === 0; i += 1) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 5));
      });
    }
    expect(speakOnDevice).toHaveBeenCalledWith(SENTENCE, expect.any(Function));
  });

  it('shows a loading spinner then a playing pulse on the speaker until the sentence ends', async () => {
    let finishSpeech: (() => void) | undefined;
    let resolveSpeak: (() => void) | undefined;
    speakOnDevice.mockImplementationOnce(
      (_text: string, onEnd?: () => void) =>
        new Promise<void>((resolve) => {
          finishSpeech = onEnd;
          resolveSpeak = resolve;
        }),
    );
    const container = await renderSheet({});
    const speaker = () =>
      container.querySelector<HTMLButtonElement>(
        'button[aria-label="Nghe phát âm câu đã chọn"]',
      );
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

  it('fires exactly one explanation request per tap', async () => {
    const onExplain = vi.fn(async () => ({
      status: 'done' as const,
      text: 'Nghĩa: đàm phán khí hậu tiếp tục hôm nay ở thủ đô.',
    }));
    const container = await renderSheet({ onExplain });

    const explainButton = buttonByText(container, 'Giải thích câu này');
    expect(explainButton).toBeDefined();
    await act(async () => {
      explainButton?.click();
    });
    for (let i = 0; i < 20; i += 1) {
      if (container.textContent?.includes('Nghĩa: đàm phán')) break;
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 5));
      });
    }

    expect(onExplain).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('Nghĩa: đàm phán');
  });
});
