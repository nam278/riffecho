// @vitest-environment happy-dom
/**
 * The eight mobile sheets on the shared one (mobile spec §6.8, owner
 * request 2026-12-24): each drags shut from its fixed header through the
 * close path it already had.
 */
import { createElement, useState, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createDefaultDictationGamePlay,
  createDefaultDictationGameProfile,
} from '@riff/lib/dictation-game';
import type { LookupResult } from '@riff/lib/lookup';
import type { RiffStorage } from '@riff/lib/storage';

vi.mock('@/platform/share', () => ({
  shareImageBlob: vi.fn(async () => 'shared'),
  shareDictationGameCard: vi.fn(async () => 'shared'),
}));
vi.mock('@/platform/speech-synthesis', () => ({
  speakOnDevice: vi.fn(async () => undefined),
  stopOnDeviceSpeech: vi.fn(),
}));
vi.mock('@/platform/native-http', () => ({
  nativeFetch: vi.fn(async () => {
    throw new Error('no network in test');
  }),
}));

import { ArticleExplainSheet } from '@/screens/ArticleExplainSheet';
import { BtwSheet } from '@/screens/BtwSheet';
import { DrillCard, type DrillCardProps } from '@/screens/DrillCard';
import { JourneyScreen } from '@/screens/Journey';
import { LibraryScreen } from '@/screens/Library';
import { LookupSheet } from '@/screens/LookupSheet';
import { TranslationSheet } from '@/screens/TranslationSheet';
import { createRecorderMeter } from '@/state/recorder-meter';

import { dialog, drag, parts, sizeSheet } from './support-sheet';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let root: Root | null = null;

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

const wait = (ms = 20) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });

async function render(element: ReactElement): Promise<void> {
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () => root!.render(element));
  await wait();
}

/** A trigger on the page, and a host that unmounts the sheet on close. */
function hosted(
  sheet: (onClose: () => void, trigger: HTMLElement) => ReactElement,
) {
  const trigger = document.body.appendChild(document.createElement('button'));
  const onClose = vi.fn();
  function Host() {
    const [open, setOpen] = useState(true);
    return open
      ? sheet(() => {
          onClose();
          setOpen(false);
        }, trigger)
      : null;
  }
  return { element: createElement(Host), onClose, trigger };
}

const button = (text: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('button')].find(
    (node) =>
      node.getAttribute('aria-label') === text ||
      node.textContent?.trim() === text,
  ) as HTMLButtonElement;

const press = async (element: HTMLElement) => {
  await act(async () => element.click());
  await wait();
};

/** Title and Đóng stay put; only the body under them scrolls. */
function expectFixedHeader(title: string): void {
  const sheet = parts();
  expect(sheet.title?.textContent).toBe(title);
  expect(sheet.header.contains(sheet.title)).toBe(true);
  expect(sheet.header.contains(sheet.close)).toBe(true);
  expect(sheet.body.contains(sheet.title)).toBe(false);
  expect(sheet.body.className).toContain('overflow-y-auto');
  expect(sheet.panel.className).toMatch(/max-h-\[(85|92)%\]/);
}

async function dragShut(): Promise<void> {
  sizeSheet();
  await drag(parts().header, 300);
  // The way out takes a while, longer on a busy machine.
  for (let i = 0; i < 100 && document.querySelector('[role="dialog"]'); i += 1) {
    await wait();
  }
}

const lookupResult: LookupResult = {
  text: 'hello',
  translation: null,
  phonetic: null,
  definitions: [
    { partOfSpeech: 'noun', definition: 'A greeting.', example: null },
  ],
  glossSource: 'none',
  glossHint: null,
  aiFallback: false,
};

const lookup = (initialText: string) =>
  hosted((onClose, trigger) =>
    createElement(LookupSheet, {
      storage: { getAiKey: async () => null } as never,
      initialText,
      onClose,
      triggerRef: { current: trigger },
      lookup: async (text: string) => ({ ...lookupResult, text }),
      onBtwCommand: null,
      ttsSettings: {
        aiTtsEnabled: false,
        aiTtsVoice: 'Kore',
        aiTtsModel: 'gemini-3.8-flash-lite-tts',
        kittenTtsVoice: 'Eleanor',
      },
    }),
  );

describe('Tra từ', () => {
  it('keeps the search row and Quay lại over the scrolling result', async () => {
    const { element, onClose, trigger } = lookup('hello');
    await render(element);
    expectFixedHeader('Tra từ');
    expect(document.activeElement).toBe(parts().close);
    await press(button('Tra tiếp từ greeting'));
    const { header, body } = parts();
    expect(header.contains(document.querySelector('form'))).toBe(true);
    expect(header.contains(button('Quay lại tra từ trước'))).toBe(true);
    expect(header.textContent).toContain('hello › greeting');
    expect(body.textContent).toContain('A greeting.');
    expect(button('Quay lại tra từ trước').className).toContain('min-h-11');
    await dragShut();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(trigger);
  });

  it('keeps the marks the opening tap’s click swallow looks for', async () => {
    await render(lookup('hello').element);
    expect(parts().backdrop.hasAttribute('data-lookup-backdrop')).toBe(true);
    expect(parts().close.hasAttribute('data-lookup-close')).toBe(true);
  });

  it('takes the focus to the field when opened empty', async () => {
    await render(lookup('').element);
    expect(document.activeElement).toBe(document.querySelector('input'));
  });
});

describe('Giải thích câu này', () => {
  it('drags shut through its close, aborting the request in flight', async () => {
    const signals: AbortSignal[] = [];
    const { element, onClose } = hosted((close, trigger) =>
      createElement(ArticleExplainSheet, {
        sentence: 'Climate talks resume today.',
        onClose: close,
        onExplain: (signal?: AbortSignal) => {
          signals.push(signal as AbortSignal);
          return new Promise<never>(() => undefined);
        },
        storage: { getAiKey: async () => null },
        triggerRef: { current: trigger },
        ttsSettings: {
          aiTtsEnabled: false,
          aiTtsVoice: 'Kore',
          aiTtsModel: 'gemini-3.8-flash-lite-tts',
          kittenTtsVoice: 'Eleanor',
        },
      }),
    );
    await render(element);
    expectFixedHeader('Giải thích câu này');
    await press(button('Giải thích câu này'));
    await dragShut();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(signals[0]?.aborted).toBe(true);
  });
});

describe('Bản dịch', () => {
  it('drags shut and returns the focus to Dịch', async () => {
    const { element, onClose, trigger } = hosted((close, opener) =>
      createElement(TranslationSheet, {
        onClose: close,
        onRetry: () => undefined,
        onClearVideoCache: async () => true,
        triggerRef: { current: opener },
        enText: 'the first sentence',
        viText: 'câu đầu tiên',
        copy: { label: 'YouTube', hint: null, canRetry: false },
        canClearCache: true,
      }),
    );
    await render(element);
    expectFixedHeader('Bản dịch');
    expect(document.activeElement).toBe(parts().close);
    expect(parts().body.textContent).toContain('the first sentence');
    await dragShut();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(trigger);
  });
});

describe('Hỏi AI', () => {
  it('keeps the composer at the bottom and only closes when dragged', async () => {
    const onStop = vi.fn();
    const onDraftChange = vi.fn();
    const { element, onClose, trigger } = hosted((close, opener) =>
      createElement(BtwSheet, {
        conversation: {
          messages: [
            { id: '1', role: 'user', content: 'a question' },
            { id: '2', role: 'assistant', content: 'an answer' },
          ],
          status: 'idle',
          failure: null,
          draft: 'half typed',
          context: 'none',
          locked: true,
          practice: { video: true, start: () => {} },
        } as never,
        canRiff: true,
        canVideo: true,
        providerLabel: 'Gemini',
        triggerRef: { current: opener },
        onClose: close,
        onDraftChange,
        onContextChange: () => undefined,
        onSend: () => undefined,
        onStop,
        onNewChat: () => undefined,
      }),
    );
    await render(element);
    expectFixedHeader('Hỏi AI');
    const { header, body, footer } = parts();
    const composer = document.querySelector('textarea') as HTMLTextAreaElement;
    expect(document.activeElement).toBe(composer);
    expect(footer?.contains(composer)).toBe(true);
    expect(footer?.textContent).toContain('Gửi câu hỏi');
    // A rule above the field: what scrolls ends at a line, not mid-sentence.
    expect(footer?.className).toContain('border-t-2');
    expect(header.contains(button('Cuộc trò chuyện mới'))).toBe(true);
    expect(body.textContent).toContain('an answer');
    await drag(composer, 300);
    await wait(260);
    expect(onClose).not.toHaveBeenCalled();
    await dragShut();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onStop).not.toHaveBeenCalled();
    expect(onDraftChange).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(trigger);
  });
});

const journey = () =>
  createElement(JourneyScreen, {
    profile: createDefaultDictationGameProfile(0),
    play: createDefaultDictationGamePlay(),
    onPrestige: async () => true,
    onResetGame: async () => true,
    onOpenLibrary: () => undefined,
    onOpenCards: () => undefined,
  });

describe('Hành trình', () => {
  it('drags the chapter sheet shut, back to its row', async () => {
    await render(journey());
    const row = document.querySelector<HTMLButtonElement>('ol > li > button')!;
    await press(row);
    expectFixedHeader(parts().title?.textContent ?? '');
    expect(parts().title?.textContent).toMatch(/^Chặng 1 · /);
    await dragShut();
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(row);
  });

  it('drags the share sheet shut, back to Chia sẻ', async () => {
    await render(journey());
    const share = button('Chia sẻ');
    await press(share);
    expectFixedHeader('Chia sẻ');
    await dragShut();
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(share);
  });
});

describe('Đọc chân kinh', () => {
  const base = createDefaultDictationGameProfile(0);
  const storage = {
    getDictationGameState: async () => ({
      profile: {
        ...base,
        journey: {
          ...base.journey,
          tribulation: 18,
          scriptures: ['chapter-1', 'chapter-2'],
        },
      },
      play: createDefaultDictationGamePlay(),
    }),
  } as unknown as RiffStorage;

  it('keeps its page buttons below, starts a page at the top, and drags shut', async () => {
    await render(
      createElement(LibraryScreen, {
        storage,
        onBack: () => undefined,
        onBackToPractice: () => undefined,
      }),
    );
    const card = document.querySelector<HTMLButtonElement>(
      'button[aria-label^="Đọc "]',
    )!;
    await press(card);
    const first = parts().title?.textContent ?? '';
    expectFixedHeader(first);
    expect(parts().panel.className).toContain('max-h-[92%]');
    expect(parts().footer?.textContent).toContain('Trang trước');
    expect(parts().footer?.textContent).toContain('Trang sau');
    parts().body.scrollTop = 80;
    await press(button('Trang sau'));
    expect(parts().title?.textContent).not.toBe(first);
    expect(parts().body.scrollTop).toBe(0);
    await dragShut();
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(card);
  });
});

describe('Cho phép dùng micro?', () => {
  const props: DrillCardProps = {
    segment: { id: 's1', startMs: 0, endMs: 4000, text: 'a short sentence' },
    currentIndex: 1,
    total: 3,
    recorderStage: 'idle',
    permission: 'prompt',
    errorKind: null,
    meter: createRecorderMeter(),
    autoStopMs: 10_000,
    hasTake: false,
    takePlaying: false,
    takePlaybackError: null,
    samplePlaying: false,
    live: {
      ready: true,
      supported: true,
      status: 'idle',
      interim: '',
      text: '',
      error: null,
      engine: 'device' as DrillCardProps['live']['engine'],
    },
    checkGate: { canCheck: false, hint: null } as DrillCardProps['checkGate'],
    checkResult: null,
    rate: 1,
    onRateChange: vi.fn(),
    onPlaySample: vi.fn(),
    onStopPlayback: vi.fn(),
    onRecord: vi.fn(),
    onStopRecord: vi.fn(),
    onToggleTakePlayback: vi.fn(),
    onRetry: vi.fn(),
    onCheck: vi.fn(),
    onPrevious: vi.fn(),
    onNext: vi.fn(),
    onSkip: vi.fn(),
  };

  it('drags shut without recording, back to Ghi âm', async () => {
    await render(createElement(DrillCard, props));
    await press(button('Ghi âm bản của bạn'));
    expectFixedHeader('Cho phép dùng micro?');
    expect(document.activeElement).toBe(button('Để sau'));
    await dragShut();
    expect(dialog()).toBeNull();
    expect(props.onRecord).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button('Ghi âm bản của bạn'));
  });
});
