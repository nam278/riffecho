// @vitest-environment happy-dom
/** Settings → Luyện tập → Mẫu câu (#261), over a fake `chrome.storage.local`. */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

type Listener = (changes: Record<string, unknown>, area: string) => void;
let store: Record<string, unknown>;
const listeners = new Set<Listener>();
const emit = (key: string, oldValue: unknown, newValue: unknown) => {
  for (const listener of [...listeners]) {
    listener({ [key]: { oldValue, newValue } }, 'local');
  }
};
const area = {
  get: async (keys: string | string[] | null) =>
    structuredClone(
      keys === null
        ? store
        : Object.fromEntries(
            [keys].flat().flatMap((key) =>
              key in store ? [[key, store[key]]] : [],
            ),
          ),
    ),
  set: async (items: Record<string, unknown>) => {
    for (const [key, value] of Object.entries(items)) {
      const before = store[key];
      store[key] = structuredClone(value);
      emit(key, before, value);
    }
  },
  remove: async (keys: string | string[]) => {
    for (const key of [keys].flat()) {
      const before = store[key];
      delete store[key];
      emit(key, before, undefined);
    }
  },
};

const onOpenAiTab = vi.fn();
let root: Root;
let host: HTMLElement;

const settings = () =>
  (store.index as { settings: Record<string, string> }).settings;

beforeEach(() => {
  vi.resetModules();
  listeners.clear();
  onOpenAiTab.mockReset();
  store = {
    index: {
      version: 1,
      videoIds: [],
      settings: {
        defaultRepeats: 3,
        defaultRate: 1,
        gapMode: 'normal',
        uiLang: 'vi',
        aiProvider: 'gemini',
        aiModel: 'gemini-3.5-flash-lite',
      },
    },
  };
  vi.stubGlobal('chrome', {
    storage: {
      local: area,
      onChanged: {
        addListener: (listener: Listener) => listeners.add(listener),
        removeListener: (listener: Listener) => listeners.delete(listener),
      },
    },
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new TypeError('offline');
    }),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });

async function show(
  patch: Record<string, unknown> = {},
  keys: object = {},
  revealed = false,
) {
  Object.assign(settings(), patch);
  Object.assign(store, keys);
  const { LessonSettingsSection } = await import(
    '@/features/settings/components/LessonSettingsSection'
  );
  host = document.body.appendChild(document.createElement('div'));
  host.dataset.slot = 'tabs-content';
  root = createRoot(host);
  await act(async () =>
    root.render(
      createElement(LessonSettingsSection, { onOpenAiTab, revealed }),
    ),
  );
  await settle();
}

const byLabel = (label: string) =>
  host.querySelector<HTMLElement>(`[aria-label="${label}"]`);
const button = (name: string) =>
  [...host.querySelectorAll('button')].find(
    (node) => node.textContent!.trim() === name,
  );
async function type(input: HTMLInputElement, value: string) {
  const set = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )!.set!;
  await act(async () => {
    set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('Mẫu câu settings', () => {
  it('follows the AI tab, and suggests its own model at high', async () => {
    await show({}, { 'ai:key:gemini': 'k' });

    expect(byLabel('Provider cho Mẫu câu')!.textContent).toContain(
      'Giống tab AI',
    );
    expect(host.textContent).toContain('Đang dùng Google Gemini');
    expect(byLabel('Model cho Mẫu câu')!.textContent).toContain(
      'Gemini 3.8 Flash',
    );
    // The price line of the model, as on the AI tab.
    expect(host.textContent).toContain('Chưa rõ giá');
    expect(host.textContent).toContain('Mức suy nghĩ');
    expect(
      byLabel('Mức suy nghĩ cho Mẫu câu')!.querySelector('[aria-pressed="true"]')!
        .textContent,
    ).toBe('Cao');
    // Nothing is written by looking.
    expect(settings().aiLessonModel ?? '').toBe('');
    // A stored key needs no key field here.
    expect(byLabel('API key Google Gemini')).toBeNull();
  });

  it('takes the key of the chosen provider when it has none', async () => {
    await show();

    await type(byLabel('API key Google Gemini') as HTMLInputElement, 'new-key');
    await act(async () => button('Lưu')!.click());
    await settle();

    expect(store['ai:key:gemini']).toBe('new-key');
    expect(byLabel('API key Google Gemini')).toBeNull();
  });

  it('keeps the chosen thinking level for lessons only', async () => {
    await show({ aiEffort: 'high' }, { 'ai:key:gemini': 'k' });

    const levels = [
      ...byLabel('Mức suy nghĩ cho Mẫu câu')!.querySelectorAll('button'),
    ];
    await act(async () => levels[0]!.click());
    await settle();

    expect(settings().aiLessonEffort).not.toBe('');
    expect(settings().aiEffort).toBe('high');
  });

  it('follows a provider changed on the AI tab', async () => {
    await show({}, { 'ai:key:gemini': 'k' });

    await act(async () => {
      const before = structuredClone(store.index);
      settings().aiProvider = 'opencode-go';
      emit('index', before, store.index);
    });
    await settle();

    expect(host.textContent).toContain('Đang dùng OpenCode Go');
    expect(byLabel('API key OpenCode Go')).not.toBeNull();
  });

  it('asks for the endpoint on the AI tab before anything else', async () => {
    await show({ aiLessonProvider: 'manual' });

    expect(byLabel('Model ID cho Mẫu câu')).toBeNull();
    await act(async () => button('Nhập Base URL trong tab AI')!.click());
    expect(onOpenAiTab).toHaveBeenCalledTimes(1);
  });

  it('takes a Model ID for the endpoint, with no thinking level', async () => {
    await show({
      aiLessonProvider: 'manual',
      aiManualBaseUrl: 'http://localhost:1234/v1',
    });

    await type(byLabel('Model ID cho Mẫu câu') as HTMLInputElement, 'qwen');
    await act(async () => button('Dùng')!.click());
    await settle();

    expect(settings().aiLessonModel).toBe('qwen');
    expect(settings().aiModel).toBe('gemini-3.5-flash-lite');
    expect(byLabel('Mức suy nghĩ cho Mẫu câu')).toBeNull();
    // The key of an endpoint is optional, so the field stays offered.
    expect(byLabel('API key Tự cấu hình (OpenAI-compatible)')).not.toBeNull();
  });

  it('scrolls its pane to itself when the Mẫu câu tab sent the learner', async () => {
    let scrolledWith = false;
    Object.defineProperty(HTMLElement.prototype, 'scrollTop', {
      configurable: true,
      get(this: HTMLElement) {
        return Number(this.dataset.scrolled ?? 0);
      },
      set(this: HTMLElement, value: number) {
        this.dataset.scrolled = String(value);
        scrolledWith = !!this.querySelector(
          '[aria-label="Model cho Mẫu câu"]',
        );
      },
    });
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: Element) {
        return { top: this.id === 'settings-lesson' ? 340 : 100 } as DOMRect;
      },
    );

    await show({}, {}, true);

    // Once, and only when the fields that make the pane tall are there.
    expect(host.scrollTop).toBe(240);
    expect(scrolledWith).toBe(true);
    vi.restoreAllMocks();
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollTop');
  });

  it('says that nothing is sent until asked', async () => {
    await show();

    expect(host.textContent).toContain('Tạo bài học hoặc Thêm câu');
  });
});
