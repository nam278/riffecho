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

const request = vi.fn(async (_: { origins: string[] }) => true);
let root: Root;
let host: HTMLElement;

const settings = () =>
  (store.index as { settings: Record<string, string> }).settings;

beforeEach(() => {
  vi.resetModules();
  listeners.clear();
  request.mockReset();
  request.mockResolvedValue(true);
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
    permissions: { request },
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
      createElement(LessonSettingsSection, { revealed }),
    ),
  );
  await settle();
}

/** Another section or window changes a setting. */
async function changeSettings(patch: Record<string, string>) {
  await act(async () => {
    const before = structuredClone(store.index);
    Object.assign(settings(), patch);
    emit('index', before, store.index);
  });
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
      'Gemini 3.5 Flash-Lite',
    );
    // The price line of the model, as on the AI tab.
    expect(host.textContent).toContain('vào $0.3 · ra $2.5 / 1M token');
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

  const baseUrl = () =>
    byLabel('Base URL của endpoint AI') as HTMLInputElement;
  const saveEndpoint = async (value: string) => {
    await type(baseUrl(), value);
    await act(async () => button('Lưu endpoint')!.click());
    await settle();
  };

  it('takes the endpoint here, before anything else', async () => {
    await show({ aiLessonProvider: 'manual' });
    expect(byLabel('Model ID cho Mẫu câu')).toBeNull();
    expect(host.textContent).not.toContain('Dùng chung với tab AI');

    await saveEndpoint('http://localhost:1234/v1');

    expect(request).toHaveBeenCalledWith({
      origins: ['http://localhost/*'],
    });
    expect(settings().aiManualBaseUrl).toBe('http://localhost:1234/v1');
    // The AI tab keeps its provider and translation model.
    expect(settings()).toMatchObject({
      aiProvider: 'gemini',
      aiModel: 'gemini-3.5-flash-lite',
    });
    expect(byLabel('Model ID cho Mẫu câu')).not.toBeNull();
  });

  it('drops the endpoint key when the endpoint changes', async () => {
    await show(
      {
        aiLessonProvider: 'manual',
        aiManualBaseUrl: 'http://localhost:1234/v1',
      },
      { 'ai:key:manual': 'old' },
    );

    await saveEndpoint('https://other.example/v1');

    expect(store['ai:key:manual']).toBeUndefined();
    expect(byLabel('API key Tự cấu hình (OpenAI-compatible)')).not.toBeNull();
  });

  it('keeps the endpoint without the permission of its origin', async () => {
    request.mockResolvedValue(false);
    await show({ aiLessonProvider: 'manual' });

    await saveEndpoint('https://other.example/v1');

    expect(settings().aiManualBaseUrl ?? '').toBe('');
    expect(host.textContent).toContain('Chưa được cấp quyền');
  });

  it('says when the AI tab shares that endpoint', async () => {
    await show({
      aiProvider: 'manual',
      aiManualBaseUrl: 'http://localhost:1234/v1',
    });

    expect(baseUrl().value).toBe('http://localhost:1234/v1');
    expect(host.textContent).toContain('Dùng chung với tab AI');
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

  it('forgets an unsaved Model ID when the provider changes', async () => {
    await show({
      aiLessonProvider: 'manual',
      aiManualBaseUrl: 'http://localhost:1234/v1',
    });
    await type(byLabel('Model ID cho Mẫu câu') as HTMLInputElement, 'typed');

    await changeSettings({ aiLessonProvider: 'gemini' });
    await changeSettings({ aiLessonProvider: 'manual' });

    expect((byLabel('Model ID cho Mẫu câu') as HTMLInputElement).value).toBe(
      '',
    );
    expect(settings().aiLessonModel ?? '').toBe('');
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

    host.scrollTop = 0;
    // The fields leave and come back, as for another provider.
    await changeSettings({ aiLessonProvider: 'opencode-go' });

    expect(host.scrollTop).toBe(0);
    vi.restoreAllMocks();
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollTop');
  });

  it('does not move the pane under a field being typed in', async () => {
    let scrolled = false;
    Object.defineProperty(HTMLElement.prototype, 'scrollTop', {
      configurable: true,
      get: () => 0,
      set: () => {
        scrolled = true;
      },
    });
    const field = document.body.appendChild(document.createElement('input'));
    field.focus();

    await show({}, {}, true);

    expect(scrolled).toBe(false);
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollTop');
  });

  it('says that nothing is sent until asked', async () => {
    await show();

    expect(host.textContent).toContain(
      'Chỉ gửi khi bạn bấm tạo, thêm hoặc thử lại',
    );
  });
});
