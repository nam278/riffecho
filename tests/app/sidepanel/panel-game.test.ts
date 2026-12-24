// @vitest-environment happy-dom
/**
 * The game through the side panel's own wiring (ticket H2 rulings R5 and R8):
 * a skill is armed from the panel, a reward belongs to the sentence that was
 * checked, and a fallen boss opens its page. Player, recorder and Máy nghe
 * are stand-ins.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { PanelDialogs } from '@/app/sidepanel/components/panel-dialogs';
import { PanelFooter } from '@/app/sidepanel/components/panel-footer';
import { useRiffStore } from '@/app/sidepanel/store';
import { usePanelController } from '@/app/sidepanel/use-panel-controller';
import { useRiffSession } from '@/features/session/hooks/useRiffSession';

const env = vi.hoisted(() => ({
  heard: '',
  record: vi.fn(),
  drillEvent: null as null | ((event: { type: string }) => void),
  recording: false,
  stage: 'idle' as string,
  narrow: false,
}));

vi.mock('@/features/ai/hooks/useNarrowPanel', () => ({
  useNarrowPanel: () => env.narrow,
}));

vi.mock('@/features/translation/hooks/useRiffTranslation', () => ({
  useRiffTranslation: () => ({ activeSource: null, status: 'idle' }),
}));
vi.mock('@/features/session/hooks/useRiffSession', () => {
  const session: Record<string, unknown> = {};
  const stub = new Proxy(session, {
    get: (target, name: string) =>
      (target[name] ??= vi.fn(async () => undefined)),
  });
  return { useRiffSession: () => stub };
});
vi.mock('@/features/drill/hooks/useRecorder', () => ({
  useRecorder: (options: { onDrillEvent: typeof env.drillEvent }) => ({
    activeTake: { id: 'take', url: 'blob:take', durationMs: 1_000 },
    active: env.recording,
    stage: env.stage,
    elapsedMs: 0,
    autoStopMs: 0,
    error: null,
    micBlocked: false,
    audioWarning: null,
    start: ((env.drillEvent = options.onDrillEvent), env.record),
    stop: vi.fn(),
    reset: vi.fn(),
    openSettings: vi.fn(),
    clearTakes: vi.fn(),
    takes: [],
  }),
}));
vi.mock('@/features/drill/hooks/useLiveTranscript', () => ({
  useLiveTranscript: () => ({
    status: 'done',
    text: env.heard,
    finals: [env.heard],
    interim: '',
    error: null,
    engine: 'device',
    availability: null,
    start: vi.fn(),
    stop: vi.fn(),
    clear: vi.fn(),
  }),
}));
vi.mock('@/lib/device-speech', async (load) => ({
  ...(await load<object>()),
  resolveDeviceSpeechSupport: () => ({ onDevice: true }),
}));

const SEGMENTS = [
  { id: 'a', startMs: 0, endMs: 4_000, text: 'we went to the beach early' },
  { id: 'b', startMs: 4_000, endMs: 8_000, text: 'the water was far too cold' },
];

/**
 * `chrome.storage.local` whose game writes can be held back. One object for the
 * whole file, as the panel keeps the first storage it opened.
 */
const stored = {
  data: {} as Record<string, unknown>,
  hold: null as null | Promise<void>,
};
const listeners = new Set<(changes: unknown, area: string) => void>();
const area = {
  get: async (keys?: string | string[] | null) => {
    const wanted = keys == null ? Object.keys(stored.data) : [keys].flat();
    return Object.fromEntries(
      wanted
        .filter((key) => key in stored.data)
        .map((key) => [key, structuredClone(stored.data[key])]),
    );
  },
  set: async (items: Record<string, unknown>) => {
    if ('game:play' in items && stored.hold) await stored.hold;
    Object.assign(stored.data, structuredClone(items));
  },
  remove: async () => undefined,
};

function stubChrome(data: Record<string, unknown>) {
  stored.data = data;
  stored.hold = null;
  const event = { addListener: vi.fn(), removeListener: vi.fn() };
  vi.stubGlobal('chrome', {
    storage: {
      local: area,
      onChanged: {
        addListener: (listener: never) => listeners.add(listener),
        removeListener: (listener: never) => listeners.delete(listener),
      },
    },
    runtime: { sendMessage: vi.fn(async () => ({})), onMessage: event },
  });
}

function game({ tribulation = 3, rage = 70, bossDamage = 0 } = {}) {
  return {
    'game:dictation': {
      version: 1,
      level: 4,
      xp: 120,
      streak: 3,
      bestStreak: 9,
      totalSentences: 21,
      totalPerfect: 6,
      journey: {
        tribulation,
        runs: 0,
        scriptures: [],
        ngos: Array.from({ length: tribulation }, (_, i) => `ngo-${i + 1}`),
      },
      updatedAt: 1,
    },
    'game:play': {
      version: 1,
      rage,
      bossDamage,
      tiers: {},
    },
  };
}

beforeAll(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  Element.prototype.scrollIntoView = () => undefined;
});

let root: Root | null = null;
let videos = 0;
let controller: ReturnType<typeof usePanelController> | null = null;

beforeEach(() => {
  env.heard = '';
  env.record.mockClear();
  env.recording = false;
  env.stage = 'idle';
  env.narrow = false;
  // A new video each time: checked sentences are remembered per video.
  videos += 1;
  vi.useFakeTimers();
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

async function open(
  mode: 'dictation' | 'practice' | 'phrases',
  state = game(),
  settings: object = {},
) {
  stubChrome({
    index: {
      version: 1,
      videoIds: [],
      settings: {
        defaultRepeats: 3,
        defaultRate: 1,
        gapMode: 'normal',
        uiLang: 'vi',
        practiceMode: mode,
        translationEnabled: false,
        ...settings,
      },
    },
    ...state,
  });
  useRiffStore.setState({
    status: 'ready',
    videoId: `video-${String(videos).padStart(5, '0')}`,
    segments: SEGMENTS,
    activeSegmentId: 'a',
    currentTimeMs: 1_000,
    rangeSource: 'segment',
  });
  function Panel() {
    const panel = usePanelController({ inPageFrame: false });
    controller = panel;
    return createElement(
      'div',
      null,
      createElement(PanelFooter, { panel }),
      createElement(PanelDialogs, { panel, manualPanel: null }),
    );
  }
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () => root!.render(createElement(Panel)));
  await advance(100);
}

const hud = () =>
  document.querySelector<HTMLElement>('[aria-label="Hành trình Tây Du Ký"]')!;
const chips = () => [
  ...hud().querySelectorAll<HTMLButtonElement>('[aria-label="Chiêu"] button'),
];
const button = (text: string) =>
  [...document.querySelectorAll('button')].find(
    (node) => node.textContent?.trim() === text,
  )!;
const press = async (element: HTMLElement) => {
  await act(async () => element.click());
  await advance(50);
};
const page = () => document.querySelector('[data-testid="battle-page"]');

async function type(text: string) {
  const field = document.querySelector('textarea')!;
  const set = Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    'value',
  )!.set!;
  await act(async () => {
    set.call(field, text);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function check(mode: 'dictation' | 'practice', text: string) {
  if (mode === 'dictation') await type(text);
  await press(button('Kiểm tra'));
}

describe('the game in the side panel', () => {
  it('arms a skill from the panel', async () => {
    await open('dictation');

    await press(chips()[0]!);

    expect(chips()[0]!.getAttribute('aria-pressed')).toBe('true');
  });

  const progressBar = () =>
    hud().querySelector('[aria-label^="Đã chép"], [aria-label^="Đã luyện"]');

  it('folds to the one row of the fight while the learner types', async () => {
    await open('dictation');
    expect(progressBar()).not.toBeNull();

    await type('we went');
    expect(chips()).toHaveLength(0);
    expect(progressBar()).toBeNull();

    await act(async () => document.querySelector('textarea')!.blur());
    expect(chips()).toHaveLength(3);
    expect(progressBar()).not.toBeNull();
  });

  it('folds to that row while a take records', async () => {
    env.stage = 'recording';
    await open('practice');

    expect(chips()).toHaveLength(0);
    expect(progressBar()).toBeNull();
  });

  it('keeps the progress row when the game is off', async () => {
    await open('dictation', game(), { dictationGame: false });

    expect(hud()).toBeNull();
    expect(
      document.querySelector('[aria-label^="Đã chép"]'),
    ).not.toBeNull();
  });

  it.each(['dictation', 'practice'] as const)(
    'shows the reward of a %s check until the sentence changes',
    async (mode) => {
      env.heard = SEGMENTS[0]!.text;
      await open(mode);

      await check(mode, SEGMENTS[0]!.text);
      expect(hud().querySelector('[role="status"]')!.textContent).toContain(
        'Trúng 6/6 từ',
      );
      expect(chips()).toHaveLength(0);

      await press(button('Câu sau'));
      await act(async () =>
        useRiffStore.setState({ activeSegmentId: 'b' }),
      );
      expect(chips()).toHaveLength(3);
    },
  );

  it.each(['dictation', 'practice'] as const)(
    'keeps a %s reward off the sentence reached before it was written',
    async (mode) => {
      env.heard = SEGMENTS[0]!.text;
      await open(mode);
      let write = () => {};
      stored.hold = new Promise<void>((resolve) => {
        write = resolve;
      });

      await check(mode, SEGMENTS[0]!.text);
      await press(button('Câu sau'));
      await act(async () =>
        useRiffStore.setState({ activeSegmentId: 'b' }),
      );
      await act(async () => write());
      await advance(100);

      expect(hud().querySelector('[role="status"]')!.textContent).toBe('');
      expect(chips()).toHaveLength(3);
    },
  );

  it('keeps a Luyện reward out of Nghe chép on the same sentence', async () => {
    env.heard = SEGMENTS[0]!.text;
    await open('practice');
    await check('practice', SEGMENTS[0]!.text);
    expect(hud().querySelector('[role="status"]')!.textContent).not.toBe('');

    await act(async () => controller!.handleModeChange('dictation'));
    await advance(100);

    expect(hud().querySelector('[role="status"]')!.textContent).toBe('');
    expect(chips()).toHaveLength(3);
  });

  it('opens the page at once when the learner leaves during the strike', async () => {
    await open('dictation', game({ tribulation: 8, bossDamage: 390 }));

    await check('dictation', SEGMENTS[0]!.text);
    expect(page()).toBeNull();
    await press(button('Câu sau'));
    await act(async () => useRiffStore.setState({ activeSegmentId: 'b' }));

    expect(page()).not.toBeNull();
  });

  const fallen = () => game({ tribulation: 8, bossDamage: 390 });
  const next = async () => {
    await press(button('Câu sau'));
    await act(async () => useRiffStore.setState({ activeSegmentId: 'b' }));
    await advance(50);
  };

  it('opens the page on Thử lại during the strike in Nghe chép, silently', async () => {
    await open('dictation', fallen());
    await check('dictation', SEGMENTS[0]!.text);
    expect(page()).toBeNull();
    const play = vi.mocked(useRiffSession().playRangeOnce);
    play.mockClear();

    await press(button('Thử lại'));
    await advance(100);

    expect(page()).not.toBeNull();
    // Nothing plays under the page; the sentence is open again behind it.
    expect(play).not.toHaveBeenCalled();
    expect(controller!.dictation.entry).toBeNull();
  });

  it('replays the sentence on Thử lại when no page opens', async () => {
    await open('dictation');
    await check('dictation', SEGMENTS[0]!.text);
    const play = vi.mocked(useRiffSession().playRangeOnce);
    play.mockClear();

    await press(button('Thử lại'));
    await advance(100);

    expect(play).toHaveBeenCalledTimes(1);
  });

  it('opens the page on Thử lại during the strike in Luyện, with no take under it', async () => {
    env.heard = SEGMENTS[0]!.text;
    await open('practice', fallen());
    // A saved take under review, which is what Thử lại records over.
    await act(async () => controller!.handlePlay());
    await act(async () => env.drillEvent!({ type: 'RECORD_START' }));
    await act(async () => env.drillEvent!({ type: 'TAKE_READY' }));
    await check('practice', SEGMENTS[0]!.text);
    expect(page()).toBeNull();

    await press(button('Thử lại'));

    expect(page()).not.toBeNull();
    expect(env.record).not.toHaveBeenCalled();
    await press(
      [...page()!.querySelectorAll('button')].find(
        (node) => node.textContent === 'Đóng',
      )!,
    );
    await advance(500);
    await press(button('Thử lại'));
    expect(env.record).toHaveBeenCalledTimes(1);
  });

  it('records on Thử lại while a late page is held on the same sentence', async () => {
    env.heard = SEGMENTS[0]!.text;
    await open('practice', fallen());
    await act(async () => controller!.handlePlay());
    await act(async () => env.drillEvent!({ type: 'RECORD_START' }));
    await act(async () => env.drillEvent!({ type: 'TAKE_READY' }));
    let write = () => {};
    stored.hold = new Promise<void>((resolve) => {
      write = resolve;
    });
    await check('practice', SEGMENTS[0]!.text);
    await press(button('Thử lại'));
    const field = document.body.appendChild(document.createElement('textarea'));
    field.value = 'a question';
    field.focus();
    await act(async () => write());
    await advance(2_000);
    expect(page()).toBeNull();

    await press(button('Thử lại'));

    expect(env.record).toHaveBeenCalledTimes(2);
  });

  it.each(['checked', 'left'] as const)(
    'holds a late page while the next answer is typed, until it is %s',
    async (end) => {
      await open('dictation', fallen());
      let write = () => {};
      stored.hold = new Promise<void>((resolve) => {
        write = resolve;
      });
      await check('dictation', SEGMENTS[0]!.text);
      await next();
      document.querySelector('textarea')!.focus();
      await type('the water');
      await act(async () => write());
      await advance(2_000);
      expect(page()).toBeNull();

      // Left for a sentence with no check of its own: another mode's.
      if (end === 'checked') await press(button('Kiểm tra'));
      else await act(async () => controller!.handleModeChange('practice'));
      await advance(100);

      expect(page()).not.toBeNull();
    },
  );

  it('keeps a late page off a take being recorded', async () => {
    env.heard = SEGMENTS[0]!.text;
    await open('practice', fallen());
    let write = () => {};
    stored.hold = new Promise<void>((resolve) => {
      write = resolve;
    });
    await check('practice', SEGMENTS[0]!.text);
    env.recording = true;
    await next();

    await act(async () => write());
    await advance(2_000);
    expect(page()).toBeNull();

    // Still on that sentence once the take stops: the page waits for it to be
    // checked or left.
    env.recording = false;
    await act(async () => controller!.handleModeChange('dictation'));
    await advance(100);
    expect(page()).not.toBeNull();
  });

  it('counts the held tiers in Hành trình', async () => {
    const state = game();
    state['game:play'].tiers = { 'ngo-1': 'epic' } as never;
    await open('dictation', state);
    await act(async () => controller!.setJourneyOpen(true));
    await advance(500);

    expect(
      document.querySelector('[data-testid="tier-counts"]')!.textContent,
    ).toContain('Cực phẩm 1');
  });

  const tierBlock = () =>
    document.querySelector<HTMLElement>('[data-testid="tier-counts"]');

  async function openCards() {
    await act(async () => controller!.setJourneyOpen(true));
    await advance(500);
    await press(tierBlock()!);
    await advance(500);
    expect(tierBlock()).toBeNull();
    expect(button('Ngộ').getAttribute('aria-selected')).toBe('true');
  }

  async function reopenJourney() {
    await act(async () => controller!.setJourneyOpen(false));
    await advance(500);
    await act(async () => controller!.setJourneyOpen(true));
    await advance(500);
  }

  it('hands the focus back to the tier block, that once', async () => {
    // The narrow sheet does not focus the block by itself.
    env.narrow = true;
    await open('dictation');
    await openCards();

    await press(
      document.querySelector<HTMLElement>('[aria-label="Đóng Tàng Kinh Các"]')!,
    );
    await advance(500);

    expect(document.activeElement).toBe(tierBlock());

    await reopenJourney();

    expect(tierBlock()).not.toBeNull();
    expect(document.activeElement).not.toBe(tierBlock());
  });

  it('goes back to practice from the cards and drops the hand-back', async () => {
    env.narrow = true;
    await open('dictation');
    await openCards();

    await press(button('Trang kinh'));
    await press(button('Quay lại luyện'));
    await advance(500);

    expect(tierBlock()).toBeNull();

    await act(async () => controller!.setJourneyOpen(true));
    await advance(500);

    expect(tierBlock()).not.toBeNull();
    expect(document.activeElement).not.toBe(tierBlock());
  });

  it('opens the page of a fallen boss once the strike has played', async () => {
    await open('dictation', game({ tribulation: 8, bossDamage: 390 }));

    await check('dictation', SEGMENTS[0]!.text);
    expect(page()).toBeNull();
    await advance(900);
    expect(page()).not.toBeNull();

    await press(
      [...page()!.querySelectorAll('button')].find(
        (node) => node.textContent === 'Đóng',
      )!,
    );
    expect(page()).toBeNull();
  });
});

describe('Mẫu câu in the side panel, before its tab is drawn', () => {
  it('stops the video on entry and draws no footer or game', async () => {
    const stop = vi.mocked(useRiffSession('phrases').stopRiff);
    stop.mockClear();
    useRiffStore.setState({ tabId: 7 });

    await open('phrases');

    expect(stop).toHaveBeenCalledTimes(1);
    expect(hud()).toBeNull();
    expect(document.querySelector('textarea')).toBeNull();
    expect(document.body.textContent).not.toContain('Đang phát liên tục');
    useRiffStore.setState({ tabId: null });
  });
});
