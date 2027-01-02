// @vitest-environment happy-dom
/**
 * Home smart input, YouTube search (#209) and video cards (mobile spec
 * §6.2): one box opens a link or searches; results replace the recents
 * until Đóng; tapping a card runs the caption-validating open flow with its
 * progress and errors inside that card.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

/** The raw store behind videos kept without sentences. */
const area = vi.hoisted(() => new Map<string, unknown>());
vi.mock('@/platform/storage', () => ({
  mobileStorageArea: {
    get: async (key: string) =>
      area.has(key) ? { [key]: area.get(key) } : {},
    set: async (items: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(items)) area.set(key, value);
    },
    remove: vi.fn(async () => undefined),
  },
}));
vi.mock('@/platform/vi-translation', () => ({
  clearViTranslationCacheForVideo: vi.fn(async () => undefined),
}));
const nativeFetchMock = vi.fn(
  async (..._args: unknown[]): Promise<unknown> => {
    throw new Error('no network in test');
  },
);
vi.mock('@/platform/native-http', () => ({
  nativeFetch: (...args: unknown[]) => nativeFetchMock(...args),
}));
vi.mock('@/platform/speech-synthesis', () => ({
  speakOnDevice: vi.fn(async () => undefined),
  stopOnDeviceSpeech: vi.fn(),
}));
vi.mock('@/platform/tts-playback', () => ({
  unlockAudioContext: vi.fn(() => null),
  playBase64Audio: vi.fn(async () => ({ stop: vi.fn() })),
}));
const loadCaptionsMock = vi.fn(
  async (): Promise<unknown> => ({ ok: true, cached: false }),
);
vi.mock('@/platform/captions', () => ({
  loadCaptions: (...args: unknown[]) =>
    loadCaptionsMock(...(args as [])),
}));

import { createNativeFetch } from '@/platform/http';
import { HomeScreen } from '@/screens/Home';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const roots: Root[] = [];

const INPUT = 'Link YouTube hoặc từ khoá tìm kiếm';

function renderer(videoId: string, title: string) {
  return {
    videoRenderer: {
      videoId,
      title: { runs: [{ text: title }] },
      ownerText: { runs: [{ text: 'English Class' }] },
      lengthText: { simpleText: '8:38' },
      viewCountText: { simpleText: '319,708 views' },
      thumbnail: {
        thumbnails: [{ url: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg` }],
      },
    },
  };
}

const SEARCH_FIXTURE = {
  contents: {
    items: [
      renderer('abc123XYZ-_', 'Learn English Speaking'),
      renderer('def456XYZ-_', 'Second Lesson'),
    ],
  },
};

function answerSearch() {
  nativeFetchMock.mockImplementation(
    async () =>
      new Response(JSON.stringify(SEARCH_FIXTURE), { status: 200 }),
  );
}

function fakeStorage(
  videos: string[] = [],
  overrides: Record<string, unknown> = {},
  aiKey: string | null = null,
) {
  const settings = {
    lookupEnabled: true,
    translationEnabled: true,
    translationSource: 'auto',
    preferAiOverOnDevice: false,
    aiProvider: 'gemini',
    aiModel: '',
    aiEffort: '',
    aiManualBaseUrl: '',
    aiTtsEnabled: false,
    aiTtsVoice: 'Kore',
    aiTtsModel: 'gemini-3.8-flash-lite-tts',
    aiBtwEnabled: false,
    aiBtwSystemPrompt: '',
    practiceMode: 'watch',
    ...overrides,
  };
  const ids = [...videos];
  return {
    getIndex: vi.fn(async () => ({ videoIds: [...ids], settings })),
    getVideo: vi.fn(async (id: string) =>
      ids.includes(id)
        ? {
            title: `Video ${id}`,
            channel: 'Kênh A',
            thumbnailUrl: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
            transcript: {
              segments: ['s1', 's2', 's3', 's4'].map((segment) => ({
                id: segment,
              })),
            },
          }
        : null,
    ),
    getProgress: vi.fn(async (id: string) => ({
      activeSegmentId: 's2',
      lastOpenedAt: 100 - ids.indexOf(id),
    })),
    getAiKey: vi.fn(async () => aiKey),
    removeVideo: vi.fn(async (id: string) => {
      ids.splice(ids.indexOf(id), 1);
    }),
    enqueueProgress: vi.fn(),
    flush: vi.fn(async () => undefined),
  } as never;
}

async function settle(): Promise<void> {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
}

async function renderHome(
  onOpenPlayer: (id: string, mode: string) => void = () => undefined,
  videos: string[] = [],
  overrides: Record<string, unknown> = {},
  aiKey: string | null = null,
) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(HomeScreen, {
        storage: fakeStorage(videos, overrides, aiKey),
        onOpenPlayer: onOpenPlayer as never,
      }),
    );
  });
  await settle();
  return container;
}

function field(container: HTMLElement): HTMLInputElement {
  const input = container.querySelector<HTMLInputElement>(
    `[aria-label="${INPUT}"]`,
  );
  expect(input).not.toBeNull();
  return input as HTMLInputElement;
}

function submitButton(container: HTMLElement): HTMLButtonElement {
  return container.querySelector(
    'form button[type="submit"]',
  ) as HTMLButtonElement;
}

async function type(container: HTMLElement, text: string) {
  const input = field(container);
  const setter = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(input),
    'value',
  )?.set;
  await act(async () => {
    setter?.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function typeAndSubmit(container: HTMLElement, text: string) {
  await type(container, text);
  await act(async () => {
    field(container)
      .closest('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await settle();
}

async function click(element: Element | null | undefined) {
  expect(element ?? null).not.toBeNull();
  await act(async () => {
    (element as HTMLElement).click();
  });
  await settle();
}

function button(container: HTMLElement, label: string) {
  return container.querySelector<HTMLButtonElement>(
    `button[aria-label="${label}"]`,
  );
}

function buttonByText(container: HTMLElement, text: string) {
  return [...container.querySelectorAll('button')].find(
    (node) => node.textContent?.trim() === text,
  );
}

afterEach(async () => {
  area.clear();
  while (roots.length > 0) {
    const root = roots.pop() as Root;
    await act(async () => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
  vi.clearAllMocks();
});

describe('Home smart input', () => {
  it('is one box with a short disclosure and no external YouTube link', async () => {
    const container = await renderHome();
    expect(container.querySelectorAll('input')).toHaveLength(1);
    expect(field(container).placeholder).toBe(
      'Dán link hoặc tìm video YouTube…',
    );
    expect(container.textContent).toContain(
      'Từ khoá, kênh và playlist bạn mở được gửi tới YouTube.',
    );
    expect(
      container.querySelector('a[href="https://www.youtube.com/"]'),
    ).toBeNull();
  });

  it('labels the button and the keyboard key after what was typed', async () => {
    const container = await renderHome();
    expect(submitButton(container).disabled).toBe(true);
    expect(submitButton(container).className).toContain('min-w-24');

    await type(container, 'learn english');
    expect(submitButton(container).textContent).toBe('Tìm');
    expect(field(container).getAttribute('enterkeyhint')).toBe('search');

    await type(container, 'https://youtu.be/abc123XYZ-_');
    expect(submitButton(container).textContent).toBe('Mở');
    expect(field(container).getAttribute('enterkeyhint')).toBe('go');
    // Nothing is sent before submit.
    expect(nativeFetchMock).not.toHaveBeenCalled();
    expect(loadCaptionsMock).not.toHaveBeenCalled();
  });

  it('opens a pasted link in the Player', async () => {
    const onOpenPlayer = vi.fn();
    const container = await renderHome(onOpenPlayer);
    await typeAndSubmit(container, 'youtu.be/abc123XYZ-_');
    expect(onOpenPlayer).toHaveBeenCalledWith('abc123XYZ-_', 'watch', undefined);
    expect(nativeFetchMock).not.toHaveBeenCalled();
  });

  it.each(['link', 'result'] as const)(
    'stops the caption fetch of a %s when Home is left',
    async (from) => {
      answerSearch();
      let signal: AbortSignal | undefined;
      loadCaptionsMock.mockImplementationOnce(((
        _videoId: string,
        deps: { signal?: AbortSignal },
      ) => {
        signal = deps.signal;
        return new Promise(() => undefined);
      }) as never);
      const onOpenPlayer = vi.fn();
      const container = await renderHome(onOpenPlayer);
      if (from === 'link') {
        await typeAndSubmit(container, 'youtu.be/abc123XYZ-_');
      } else {
        await typeAndSubmit(container, 'learn english');
        await click(button(container, 'Mở Learn English Speaking'));
      }
      expect(signal?.aborted).toBe(false);
      const root = roots.pop() as Root;
      await act(async () => {
        root.unmount();
      });
      expect(signal?.aborted).toBe(true);
    },
  );

  it('recovers when opening a link throws', async () => {
    loadCaptionsMock.mockImplementationOnce(async () => {
      throw new Error('storage failed');
    });
    const container = await renderHome();
    await typeAndSubmit(container, 'https://youtu.be/abc123XYZ-_');
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Không tải được phụ đề',
    );
    expect(submitButton(container).textContent).toBe('Mở');
    expect(submitButton(container).disabled).toBe(false);
  });

  it('offers Thử lại under a pasted link that could not be asked about', async () => {
    loadCaptionsMock.mockImplementationOnce(async () => ({
      ok: false,
      reason: 'fetch-failed',
    }));
    const onOpenPlayer = vi.fn();
    const container = await renderHome(onOpenPlayer);
    await typeAndSubmit(container, 'https://youtu.be/abc123XYZ-_');
    expect(loadCaptionsMock).toHaveBeenCalledTimes(1);

    await click(buttonByText(container, 'Thử lại'));

    expect(loadCaptionsMock).toHaveBeenCalledTimes(2);
    expect(onOpenPlayer).toHaveBeenCalledWith('abc123XYZ-_', 'watch', undefined);
  });

  it('offers no retry where asking again cannot help', async () => {
    loadCaptionsMock.mockImplementationOnce(async () => ({
      ok: false,
      reason: 'login-required',
    }));
    const container = await renderHome();
    await typeAndSubmit(container, 'https://youtu.be/abc123XYZ-_');

    expect(container.querySelector('[role="alert"]')).not.toBeNull();
    expect(buttonByText(container, 'Thử lại')).toBeFalsy();
  });

  it('refuses a non-YouTube address without searching it', async () => {
    const container = await renderHome();
    await typeAndSubmit(container, 'vnexpress.net/abc');
    expect(
      container.querySelector('[role="alert"]')?.textContent,
    ).toContain('Link chưa đúng');
    expect(nativeFetchMock).not.toHaveBeenCalled();
    expect(loadCaptionsMock).not.toHaveBeenCalled();
  });
});

describe('Home YouTube search', () => {
  it('results replace the recents until Đóng', async () => {
    answerSearch();
    const container = await renderHome(undefined, ['v1', 'v2']);
    expect(container.textContent).toContain('Gần đây');

    await typeAndSubmit(container, 'learn english');
    expect(container.textContent).toContain('Kết quả');
    expect(container.textContent).toContain('Learn English Speaking');
    expect(container.textContent).toContain('English Class');
    expect(container.textContent).toContain('8:38');
    expect(container.textContent).not.toContain('Tiếp tục học');
    expect(container.textContent).not.toContain('Gần đây');

    const close = buttonByText(container, 'Đóng');
    expect(close?.className).toContain('min-h-11');
    await click(close);
    expect(container.textContent).not.toContain('Learn English Speaking');
    expect(container.textContent).toContain('Tiếp tục học');
  });

  it('draws one border per result, the whole card being the tap surface', async () => {
    answerSearch();
    const container = await renderHome();
    await typeAndSubmit(container, 'learn english');
    const card = button(container, 'Mở Learn English Speaking');
    expect(card?.className).not.toContain('btn-press');
    expect(card?.className).not.toContain('border-2');
    expect(card?.className).toContain('focus-visible:outline-3');
    expect(card?.className).toContain('active:bg-muted');
    expect(card?.parentElement?.className).toContain('border-2');
    expect(card?.querySelector('.line-clamp-2')?.textContent).toBe(
      'Learn English Speaking',
    );
  });

  it('tapping a result opens the Player, only that card showing progress', async () => {
    answerSearch();
    let finish: (value: unknown) => void = () => undefined;
    loadCaptionsMock.mockImplementationOnce(
      () => new Promise((resolve) => (finish = resolve)),
    );
    const onOpenPlayer = vi.fn();
    const container = await renderHome(onOpenPlayer);
    // The live region is mounted before it has anything to say.
    const status = container.querySelector('[role="status"]');
    expect(status?.textContent).toBe('');
    await typeAndSubmit(container, 'learn english');
    const first = button(container, 'Mở Learn English Speaking');
    const second = button(container, 'Mở Second Lesson');
    first?.focus();
    await click(first);

    expect(container.querySelectorAll('[role="status"]')).toHaveLength(1);
    expect(container.querySelector('[role="status"]')).toBe(status);
    expect(status?.textContent).toBe('Đang mở…');
    expect(first?.parentElement?.textContent).toContain('Đang mở…');
    expect(second?.parentElement?.textContent).not.toContain('Đang mở…');
    // aria-disabled, not disabled: the tapped card keeps focus.
    expect(first?.disabled).toBe(false);
    expect(first?.getAttribute('aria-disabled')).toBe('true');
    expect(first?.getAttribute('aria-busy')).toBe('true');
    expect(document.activeElement).toBe(first);
    expect(second?.getAttribute('aria-disabled')).toBe('true');
    expect(second?.getAttribute('aria-busy')).toBeNull();
    expect(second?.className).not.toContain('opacity');

    await click(second);
    expect(loadCaptionsMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      finish({ ok: true, cached: false });
    });
    await settle();
    expect(onOpenPlayer).toHaveBeenCalledWith('abc123XYZ-_', 'watch', undefined);
    expect(onOpenPlayer).toHaveBeenCalledTimes(1);
  });

  it('opens nothing else while a new search is in flight', async () => {
    answerSearch();
    const onOpenPlayer = vi.fn();
    const container = await renderHome(onOpenPlayer, ['v1']);
    await typeAndSubmit(container, 'learn english');

    let answer: (response: Response) => void = () => undefined;
    nativeFetchMock.mockImplementation(
      () => new Promise((resolve) => (answer = resolve)),
    );
    await typeAndSubmit(container, 'second lesson');
    const card = button(container, 'Mở Learn English Speaking');
    expect(card?.getAttribute('aria-disabled')).toBe('true');
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      'Đang tìm video…',
    );
    await click(card);
    expect(loadCaptionsMock).not.toHaveBeenCalled();
    expect(onOpenPlayer).not.toHaveBeenCalled();

    await act(async () => {
      answer(new Response(JSON.stringify(SEARCH_FIXTURE), { status: 200 }));
    });
    await settle();
    expect(
      button(container, 'Mở Learn English Speaking')?.getAttribute(
        'aria-disabled',
      ),
    ).toBeNull();
    expect(container.querySelector('[role="status"]')?.textContent).toBe('');
  });

  it('cancels a pending search for a tapped recent video', async () => {
    let answer: (response: Response) => void = () => undefined;
    nativeFetchMock.mockImplementation(
      () => new Promise((resolve) => (answer = resolve)),
    );
    const onOpenPlayer = vi.fn();
    const container = await renderHome(onOpenPlayer, ['v1']);
    await typeAndSubmit(container, 'learn english');
    const recent = button(container, 'Mở video Video v1');
    expect(recent?.getAttribute('aria-disabled')).toBeNull();
    await click(recent);
    expect(onOpenPlayer.mock.calls).toEqual([['v1', 'watch']]);
    const init = nativeFetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.signal?.aborted).toBe(true);

    // A late reply changes nothing.
    await act(async () => {
      answer(new Response(JSON.stringify(SEARCH_FIXTURE), { status: 200 }));
    });
    await settle();
    expect(container.textContent).not.toContain('Kết quả');
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(submitButton(container).textContent).toBe('Tìm');
  });

  it('gives up a stalled search after 12 s with the network error', async () => {
    const stalled = createNativeFetch({
      request: () => new Promise(() => undefined),
    });
    nativeFetchMock.mockImplementation((input, init) =>
      stalled(input as string, init as RequestInit),
    );
    const container = await renderHome();
    await type(container, 'learn english');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      await act(async () => {
        submitButton(container).click();
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(11_000);
      });
      expect(submitButton(container).textContent).toBe('Đang tìm…');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1_500);
      });
    } finally {
      vi.useRealTimers();
    }
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Không tìm được video',
    );
    expect(submitButton(container).disabled).toBe(false);
  });

  it('keeps recents inert while a pasted link loads, and says so', async () => {
    const onOpenPlayer = vi.fn();
    const container = await renderHome(onOpenPlayer, ['v1']);
    let finish: (value: unknown) => void = () => undefined;
    loadCaptionsMock.mockImplementationOnce(
      () => new Promise((resolve) => (finish = resolve)),
    );
    await typeAndSubmit(container, 'https://youtu.be/abc123XYZ-_');
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      'Đang tải…',
    );
    await click(button(container, 'Mở video Video v1'));
    expect(onOpenPlayer).not.toHaveBeenCalled();
    await act(async () => {
      finish({ ok: true, cached: false });
    });
    await settle();
    expect(onOpenPlayer.mock.calls).toEqual([['abc123XYZ-_', 'watch', undefined]]);
  });

  it('Đóng moves focus to the recents heading, not into the keyboard', async () => {
    answerSearch();
    const container = await renderHome(undefined, ['v1']);
    await typeAndSubmit(container, 'learn english');
    await click(buttonByText(container, 'Đóng'));
    const focused = document.activeElement as HTMLElement;
    expect(focused.tagName).toBe('H2');
    expect(focused.textContent).toBe('Tiếp tục học');
    expect(focused.getAttribute('tabindex')).toBe('-1');
  });

  it('Đóng without recents focuses the empty-state title', async () => {
    answerSearch();
    const container = await renderHome();
    await typeAndSubmit(container, 'learn english');
    await click(buttonByText(container, 'Đóng'));
    expect(document.activeElement?.textContent).toBe('Chưa có video nào');
    expect(document.activeElement?.getAttribute('tabindex')).toBe('-1');
  });

  it('opens a tapped result whose captions request fails', async () => {
    answerSearch();
    loadCaptionsMock.mockImplementationOnce(async () => ({
      ok: false,
      reason: 'fetch-failed',
    }));
    const onOpenPlayer = vi.fn();
    const container = await renderHome(onOpenPlayer);
    await typeAndSubmit(container, 'learn english');
    await click(button(container, 'Mở Second Lesson'));

    expect(onOpenPlayer).toHaveBeenCalledWith(
      'def456XYZ-_',
      'watch',
      undefined,
    );
  });

  it('shows an open error inside the tapped card', async () => {
    answerSearch();
    loadCaptionsMock.mockImplementationOnce(async () => ({
      ok: false,
      reason: 'login-required',
    }));
    const container = await renderHome();
    await typeAndSubmit(container, 'learn english');
    const second = button(container, 'Mở Second Lesson');
    await click(second);

    const alerts = container.querySelectorAll('[role="alert"]');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.textContent).toContain('cần đăng nhập');
    expect(second?.parentElement?.contains(alerts[0] as Node)).toBe(true);
    expect(second?.getAttribute('aria-disabled')).toBeNull();
  });

  it('shows an inline error when the search request fails', async () => {
    nativeFetchMock.mockImplementation(async () => {
      throw new Error('offline');
    });
    const container = await renderHome();
    await typeAndSubmit(container, 'english');
    expect(container.textContent).toContain('Không tìm được video');
  });
});

describe('Home `/btw` in the smart input', () => {
  it('opens the quick chat with the question instead of searching', async () => {
    const container = await renderHome(
      undefined,
      [],
      { aiBtwEnabled: true },
      'key',
    );
    await typeAndSubmit(container, '/btw what is a riff');
    expect(container.textContent).toContain('không kèm video');
    expect(
      [...container.querySelectorAll('textarea')].map((node) => node.value),
    ).toContain('what is a riff');
    expect(field(container).value).toBe('');
    expect(nativeFetchMock).not.toHaveBeenCalled();
    expect(loadCaptionsMock).not.toHaveBeenCalled();
  });

  it.each([
    [{ aiBtwEnabled: true }, 'Chưa cấu hình'],
    [{ aiBtwEnabled: false }, 'Chưa bật /btw'],
  ])('only shows the locked hint while /btw is unavailable %o', async (overrides, hint) => {
    const container = await renderHome(undefined, [], overrides);
    await typeAndSubmit(container, '/btw what is a riff');
    expect(container.textContent).toContain(hint);
    expect(container.textContent).not.toContain('không kèm video');
    expect(field(container).value).toBe('/btw what is a riff');
    expect(nativeFetchMock).not.toHaveBeenCalled();
  });
});

describe('Home `/btw` before settings load', () => {
  it('answers with an error instead of nothing', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    await act(async () => {
      root.render(
        createElement(HomeScreen, {
          storage: {
            getIndex: vi.fn(async () => {
              throw new Error('storage failed');
            }),
          } as never,
          onOpenPlayer: () => undefined,
        }),
      );
    });
    await settle();
    await typeAndSubmit(container, '/btw what is a riff');
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Chưa đọc được cài đặt',
    );
    expect(nativeFetchMock).not.toHaveBeenCalled();
  });
});

describe('Home recents', () => {
  it('pins a recent video to the top and unpins it', async () => {
    const first = 'aaaaaaaaaaa';
    const second = 'bbbbbbbbbbb';
    const container = await renderHome(undefined, [first, second]);
    const rowLabels = () =>
      [...container.querySelectorAll('button[aria-label^="Mở "]')].map(
        (node) => node.getAttribute('aria-label'),
      );
    expect(rowLabels()).toEqual([
      `Mở video Video ${first}`,
      `Mở video Video ${second}`,
    ]);

    await click(button(container, `Ghim video Video ${second}`));
    expect(rowLabels()).toEqual([
      `Mở video Video ${second}`,
      `Mở video Video ${first}`,
    ]);
    expect(
      button(container, `Bỏ ghim video Video ${second}`)?.getAttribute(
        'aria-pressed',
      ),
    ).toBe('true');

    await click(button(container, `Bỏ ghim video Video ${second}`));
    expect(rowLabels()).toEqual([
      `Mở video Video ${first}`,
      `Mở video Video ${second}`,
    ]);
  });

  it('puts the position before the channel', async () => {
    const container = await renderHome(undefined, ['v1', 'v2']);
    expect(button(container, 'Mở video Video v2')?.textContent).toContain(
      'Câu 2/4 · Kênh A',
    );
  });

  it('stacks pin and delete vertically and gives the title three lines', async () => {
    const container = await renderHome(undefined, ['v1']);
    const pin = button(container, 'Ghim video Video v1');
    const trash = button(container, 'Xoá Video v1');
    const column = pin?.parentElement;
    expect(column?.className).toContain('flex-col');
    expect(column?.contains(trash!)).toBe(true);
    expect(
      button(container, 'Mở video Video v1')?.querySelector('.line-clamp-3')
        ?.textContent,
    ).toBe('Video v1');
    expect(trash?.className).toContain('min-h-11');
    expect(trash?.className).toContain('min-w-11');
  });

  it('paginates Gần đây ten rows per page', async () => {
    const ids = Array.from({ length: 26 }, (_, i) =>
      String(i).padStart(11, '0'),
    );
    const container = await renderHome(undefined, ids);
    const rows = () => [
      ...container.querySelectorAll<HTMLButtonElement>(
        'button[aria-label^="Mở video "]',
      ),
    ];
    const pager = () =>
      container.querySelector('[data-recents-page]')?.textContent;

    // The continue card plus the first ten Gần đây rows.
    expect(rows()).toHaveLength(11);
    expect(pager()).toBe('Trang 1/3');
    expect(
      buttonByText(container, 'Trang trước')?.hasAttribute('disabled'),
    ).toBe(true);

    await click(buttonByText(container, 'Trang sau'));
    expect(pager()).toBe('Trang 2/3');
    expect(rows()).toHaveLength(11);
    expect(rows()[0]?.getAttribute('aria-label')).toBe(
      `Mở video Video ${ids[0]}`,
    );
    expect(rows()[1]?.getAttribute('aria-label')).toBe(
      `Mở video Video ${ids[11]}`,
    );

    await click(buttonByText(container, 'Trang sau'));
    expect(pager()).toBe('Trang 3/3');
    expect(rows()).toHaveLength(6);
    expect(
      buttonByText(container, 'Trang sau')?.hasAttribute('disabled'),
    ).toBe(true);

    await click(buttonByText(container, 'Trang trước'));
    expect(pager()).toBe('Trang 2/3');
  });

  it('a search clears an armed delete confirm', async () => {
    answerSearch();
    const container = await renderHome(undefined, ['v1']);
    await click(button(container, 'Xoá Video v1'));
    expect(container.textContent).toContain('Xoá video này');
    await typeAndSubmit(container, 'learn english');
    await click(buttonByText(container, 'Đóng'));
    expect(container.textContent).not.toContain('Xoá video này');
  });

  it('shows one short empty state', async () => {
    const container = await renderHome();
    expect(container.textContent).toContain('Chưa có video nào');
    expect(container.textContent).not.toContain('Video sẽ hiện ở đây');
  });

  it('continue card shows the progress bar and position', async () => {
    const container = await renderHome(undefined, ['v1', 'v2']);
    const first = button(container, 'Mở video Video v1');
    expect(first?.textContent).toContain('Câu 2/4 · Xem');
    const bar = first?.querySelector('.riff-progress');
    expect(bar).not.toBeNull();
    expect(bar?.className).not.toContain('border');
    expect(bar?.getAttribute('aria-valuenow')).toBe('50');
    // Recent rows stay compact: no bar.
    const other = button(container, 'Mở video Video v2');
    expect(other?.querySelector('.riff-progress')).toBeNull();
    expect(other?.textContent).toContain('Câu 2/4 · Kênh A');
  });

  it('delete is a quiet icon with a destructive two-step confirm', async () => {
    const container = await renderHome(undefined, ['v1']);
    const trash = button(container, 'Xoá Video v1');
    expect(trash?.className).toContain('text-muted-foreground');
    expect(trash?.className).not.toContain('bg-destructive');
    expect(trash?.className).not.toContain('text-destructive');
    expect(trash?.className).toContain('min-h-11');
    expect(trash?.className).toContain('min-w-11');

    await click(trash);
    expect(container.textContent).toContain(
      'Xoá video này cùng phụ đề và tiến độ?',
    );
    const confirm = buttonByText(container, 'Xoá');
    expect(confirm?.className).toContain('text-destructive');
    await click(confirm);
    expect(container.textContent).toContain('Chưa có video nào');
  });
});
