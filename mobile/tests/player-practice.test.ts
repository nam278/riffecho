// @vitest-environment happy-dom
/**
 * Practice behaviour of the whole Player screen (mobile spec §6.4/§6.5):
 * what a lookup close, a backgrounding, a new take and a row Phát do to
 * playback and to the recorded take.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from 'vitest';

import {
  createDefaultDictationGamePlay,
  createDefaultDictationGameProfile,
} from '@riff/lib/dictation-game';
import { createRiffStorage, type StorageAreaLike } from '@riff/lib/storage';
import { createDefaultPageSubtitleStyle } from '@riff/lib/page-subtitle-style';
import {
  createDefaultTranscriptStyle,
  type TranscriptStyle,
} from '@riff/lib/transcript-style';
import type { PracticeMode } from '@riff/lib/modes';

import { runBackLayer } from '@/app/back';
import { saveActiveSegment } from '@/state/library';
import { getWatchOnly, putWatchOnly } from '@/state/watch-only';

const env = vi.hoisted(() => ({
  player: null as unknown,
  /** What the Player passes to the mount hook. */
  mountArgs: [] as unknown[],
  /** The raw store behind videos kept without sentences. */
  area: null as unknown,
  background: new Set<() => void>(),
  permission: 'granted',
  grant: null as null | (() => void),
  transcript: 'the first sentence here',
  onBack: null as unknown,
  /** An engine error raised while the take is being stopped. */
  stopError: null as null | string,
  level: null as null | ((level: number) => void),
  /** The AI of Mẫu câu. */
  complete: null as unknown as Mock<(...args: unknown[]) => unknown>,
  onModeChange: null as unknown as Mock,
  onOpenSettings: null as unknown as Mock,
  /** Renders of the whole screen, and time labels formatted by list rows. */
  renders: 0,
  rowTimes: 0,
  audios: [] as Array<{ pause: ReturnType<typeof Function> }>,
  /** The captions reply, asked for again. */
  loadCaptions: (async () => ({ ok: false, reason: 'fetch-failed' })) as (
    videoId: string,
    deps: {
      getVideo?: unknown;
      putVideo?: (video: unknown) => Promise<void>;
    },
  ) => Promise<unknown>,
  /** The Vietnamese caption track of Xem. */
  viTrack: (async () => ({ ok: false, reason: 'fetch-failed' })) as () =>
    Promise<unknown>,
}));

const playlist = vi.hoisted(() => ({
  reload: (): Promise<unknown> => new Promise(() => undefined),
}));
vi.mock('@/state/playlist-resume', () => ({
  reloadPlaylist: () => playlist.reload(),
}));
vi.mock('@/platform/vi-translation', () => ({
  loadViTrack: () => env.viTrack(),
  clearViTranslationCacheForVideo: async () => true,
}));

vi.mock('@/state/use-player', () => ({
  usePlayerMount: (...args: unknown[]) => {
    env.mountArgs = args;
    return env.player;
  },
}));
vi.mock('@/platform/storage', () => ({
  get mobileStorageArea() {
    return env.area;
  },
}));
vi.mock('@/platform/app-lifecycle', () => ({
  platformName: () => 'web',
  onAppStateChange: () => () => undefined,
  onAppBackground: (handler: () => void) => {
    env.background.add(handler);
    return () => env.background.delete(handler);
  },
}));
vi.mock('@/platform/system-bars', () => ({
  setSystemBarsHidden: async () => undefined,
  setSystemBarsStyle: async () => undefined,
}));
vi.mock('@/state/use-background-audio', () => ({
  useBackgroundAudio: () => ({
    isResumingAfterHiddenPause: () => false,
    stayPaused: () => false,
  }),
}));
vi.mock('@/platform/mic-permission', () => ({
  checkMicPermission: async () => env.permission,
  requestMicPermission: () =>
    new Promise((resolve) => {
      env.grant = () => resolve('granted');
    }),
}));
vi.mock('@/platform/recorder', () => ({
  pushLevel: (levels: number[], level: number) => [...levels, level],
  startRecording: async () => ({
    stream: {},
    onLevel: (listener: (level: number) => void) => {
      env.level = listener;
      return () => undefined;
    },
    stop: async () => ({ blob: new Blob(['a']), mimeType: '', durationMs: 1 }),
    cancel: () => undefined,
  }),
}));
vi.mock('@/platform/speech-engine', () => ({
  osSpeechAvailability: async () => ({ available: true }),
  createOsSpeechSession: () => {
    let onError: ((message: string) => void) | undefined;
    return {
      start: async (options: { onError?: (message: string) => void }) => {
        onError = options.onError;
      },
      stop: async () => {
        if (env.stopError !== null) onError?.(env.stopError);
        return env.transcript;
      },
      cancel: async () => undefined,
    };
  },
}));

// PracticePanel is not memoized, so it renders whenever Player does.
vi.mock('@/screens/PracticePanel', async (original) => {
  const actual = await original<typeof import('@/screens/PracticePanel')>();
  return {
    PracticePanel: (props: Parameters<typeof actual.PracticePanel>[0]) => {
      env.renders += 1;
      return createElement(actual.PracticePanel, props);
    },
  };
});
vi.mock('@riff/lib/format', async (original) => {
  const actual = await original<typeof import('@riff/lib/format')>();
  return {
    ...actual,
    formatTime: (seconds: number) => {
      env.rowTimes += 1;
      return actual.formatTime(seconds);
    },
  };
});

vi.mock('@riff/lib/ai', async (original) => ({
  ...(await original<typeof import('@riff/lib/ai')>()),
  complete: (...args: unknown[]) => env.complete(...args),
}));
// No test reaches the network: a lookup gets an empty dictionary.
vi.mock('@/platform/native-http', () => ({
  nativeFetch: async () => new Response('[]', { status: 404 }),
}));
vi.mock('@/platform/captions', () => ({
  loadCaptions: (videoId: string, deps: { getVideo?: unknown }) =>
    env.loadCaptions(videoId, deps),
}));

import { PlayerScreen } from '@/screens/Player';
import { PlaylistNoticeBar } from '@/screens/PlaylistNotice';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const segments = [
  { id: 'seg_0', startMs: 0, endMs: 5_000, text: 'the first sentence here' },
  { id: 'seg_5000', startMs: 5_000, endMs: 10_000, text: 'the second one' },
  { id: 'seg_10000', startMs: 10_000, endMs: 15_000, text: 'and a third one' },
];

/** A player that obeys instantly. */
function fakeAdapter() {
  const media = {
    time: 0,
    state: 2,
    duration: 600_000,
    /** What a play() leads to: 3 = a load that never finishes. */
    playsAs: 1,
  };
  const errors = new Set<(code: number) => void>();
  return {
    media,
    emitError: (code: number) => {
      for (const cb of [...errors]) cb(code);
    },
    play: vi.fn(async () => {
      media.state = media.playsAs;
    }),
    pause: vi.fn(() => {
      media.state = 2;
    }),
    seekTo: vi.fn((ms: number) => {
      media.time = ms;
    }),
    setRate: vi.fn(),
    getTimeMs: () => media.time,
    getDurationMs: () => media.duration,
    getState: () => media.state,
    isPaused: () => media.state !== 1,
    onStateChange: () => () => undefined,
    onError: (cb: (code: number) => void) => {
      errors.add(cb);
      return () => errors.delete(cb);
    },
    destroy: () => undefined,
  };
}

function memoryArea(): StorageAreaLike {
  const data = new Map<string, unknown>();
  return {
    get: async (keys) => {
      const wanted =
        keys === null || keys === undefined
          ? [...data.keys()]
          : Array.isArray(keys)
            ? keys
            : typeof keys === 'string'
              ? [keys]
              : Object.keys(keys);
      return Object.fromEntries(
        wanted.filter((key) => data.has(key)).map((key) => [key, data.get(key)]),
      );
    },
    set: async (items) => {
      for (const [key, value] of Object.entries(items)) data.set(key, value);
    },
    remove: async (keys) => {
      for (const key of [keys].flat()) data.delete(key);
    },
    getBytesInUse: async () => 0,
  } as StorageAreaLike;
}

class FakeAudio {
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  pause = vi.fn();
  play = async () => undefined;
  constructor() {
    env.audios.push(this);
  }
}

let root: Root | null = null;
let container: HTMLDivElement;
let adapter: ReturnType<typeof fakeAdapter>;
let storage: ReturnType<typeof createRiffStorage>;
let videoId = 'video-1';
let mode: PracticeMode = 'practice';

const noGame = {
  enabled: false,
  profile: null,
  play: null,
  reward: null,
  scripture: null,
  armedSkill: null,
  onChecked: vi.fn(),
};
let game: Record<string, unknown> = noGame;
let notice: unknown;

async function renderPlayer(extra: Record<string, unknown> = {}) {
  await act(async () => {
    root?.render(
      createElement(PlayerScreen, {
        storage,
        videoId,
        mode,
        game,
        focus: false,
        onFocusChange: vi.fn(),
        onBack: env.onBack,
        onModeChange: env.onModeChange,
        onOpenSettings: env.onOpenSettings,
        notice,
        ...extra,
      } as never),
    );
  });
}

/** Small steps, so effects (and the timers they set) run as time passes. */
async function advance(ms: number) {
  for (let left = ms; left > 0; left -= 50) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(Math.min(left, 50));
    });
  }
}

/** Like the app: the player is still loading on the first render. */
async function mount(next: PracticeMode) {
  mode = next;
  const ready = env.player;
  env.player = { status: 'loading' };
  await renderPlayer();
  env.player = ready;
  await renderPlayer();
  await advance(50);
}

const button = (label: string) =>
  document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
const textButton = (text: string) =>
  [...document.querySelectorAll('button')].find(
    (node) => node.textContent?.trim() === text,
  );

async function tap(node: Element | null | undefined) {
  expect(node).toBeTruthy();
  await act(async () => {
    (node as HTMLButtonElement).click();
  });
  await advance(50);
}

async function background() {
  await act(async () => {
    for (const handler of [...env.background]) handler();
  });
  await advance(50);
}

async function recordTake() {
  await tap(button('Ghi âm bản của bạn'));
  await advance(300);
  await tap(button('Dừng ghi âm bản nói'));
}

beforeEach(() => {
  game = noGame;
  notice = undefined;
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'Date',
      'performance',
      'requestAnimationFrame',
      'cancelAnimationFrame',
    ],
  });
  vi.stubGlobal('Audio', FakeAudio);
  URL.createObjectURL = () => 'blob:take';
  URL.revokeObjectURL = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;
  env.permission = 'granted';
  env.onBack = vi.fn();
  env.onModeChange = vi.fn();
  env.onOpenSettings = vi.fn();
  env.complete = vi.fn(() => new Promise(() => undefined));
  env.stopError = null;
  env.grant = null;
  env.audios = [];
  env.loadCaptions = async () => ({ ok: false, reason: 'fetch-failed' });
  env.viTrack = async () => ({ ok: false, reason: 'fetch-failed' });
  env.background.clear();
  env.area = memoryArea();
  videoId = 'video-1';
  adapter = fakeAdapter();
  storage = createRiffStorage(memoryArea());
  env.player = {
    status: 'ready',
    adapter,
    video: {
      videoId,
      title: 'Talk',
      channel: 'Channel',
      transcript: { segments },
    },
    resumeIndex: 0,
    autoScroll: true,
    backgroundAudio: false,
    dictationIgnoreEdgeExtras: true,
    translationEnabled: false,
    translationSource: 'auto',
    pageSubtitle: false,
    pageSubtitleInVideo: false,
    pageSubtitleStyle: createDefaultPageSubtitleStyle(),
    transcriptStyle: createDefaultTranscriptStyle(),
    preferVietnameseCaptions: true,
    preferAiOverOnDevice: false,
    aiProvider: 'gemini',
    aiModel: '',
    aiEffort: '',
    aiManualBaseUrl: '',
    lookupEnabled: true,
    pauseVideoOnLookup: true,
    aiTtsEnabled: false,
    aiTtsVoice: 'Kore',
    aiTtsModel: '',
    aiBtwEnabled: false,
    aiBtwSystemPrompt: '',
  };
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  root = null;
  document.body.innerHTML = '';
  Reflect.deleteProperty(document, 'caretRangeFromPoint');
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function lookupDuringSample(openForMs: number) {
  await tap(button('Nghe mẫu một lượt'));
  await advance(200);
  await tap(button('Tra từ'));
  expect(adapter.media.state).toBe(2);
  await advance(openForMs);
  await tap(button('Đóng'));
  adapter.play.mockClear();
  await advance(900);
}

describe('closing a lookup sheet', () => {
  it('resumes a practice pass that is still alive', async () => {
    await mount('practice');
    await lookupDuringSample(200);
    expect(adapter.media.state).toBe(1);
  });

  it('does not play on after the pass has ended', async () => {
    await mount('practice');
    await lookupDuringSample(4_000);
    expect(adapter.play).not.toHaveBeenCalled();
    expect(adapter.media.state).toBe(2);
  });

  it('does not resume into a recording', async () => {
    await mount('practice');
    await tap(button('Nghe mẫu một lượt'));
    await tap(button('Tra từ'));
    // Long enough for the pass to end, which brings Ghi âm back.
    await advance(4_000);
    await tap(button('Đóng'));
    // The sheet is gone but the deferred resume has not fired yet.
    await advance(200);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    adapter.play.mockClear();
    await act(async () => {
      button('Ghi âm bản của bạn')?.click();
    });
    await advance(1_000);
    expect(adapter.play).not.toHaveBeenCalled();
    expect(button('Dừng ghi âm bản nói')).toBeTruthy();
  });

  it('drops the pending resume when the mode changes before it fires', async () => {
    await mount('watch');
    adapter.media.state = 1;
    await tap(button('Tra từ'));
    await advance(400);
    await tap(button('Đóng'));
    await advance(200);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    adapter.play.mockClear();
    // Inside the 350 ms resume delay.
    mode = 'practice';
    await renderPlayer();
    await advance(900);
    expect(adapter.play).not.toHaveBeenCalled();
    expect(adapter.media.state).toBe(2);
  });

  it('drops it on the way back to the sentence Nghe chép already holds', async () => {
    await mount('dictation');
    mode = 'watch';
    await renderPlayer();
    await advance(100);
    adapter.media.state = 1;
    await tap(button('Tra từ'));
    await advance(400);
    await tap(button('Đóng'));
    await advance(200);
    adapter.play.mockClear();
    // Same sentence as before, so only the mode changes.
    mode = 'dictation';
    await renderPlayer();
    await advance(900);
    expect(adapter.play).not.toHaveBeenCalled();
    expect(adapter.media.state).toBe(2);
  });

  it('still resumes continuous Xem playback', async () => {
    await mount('watch');
    adapter.media.state = 1;
    await tap(button('Tra từ'));
    await advance(4_000);
    await tap(button('Đóng'));
    await advance(900);
    expect(adapter.media.state).toBe(1);
  });
});

describe('going to the background', () => {
  it('leaves a permission prompt waiting and records after it', async () => {
    env.permission = 'prompt';
    await mount('practice');
    await tap(button('Ghi âm bản của bạn'));
    await tap(button('Cho phép micro và ghi âm'));
    await background();
    await act(async () => {
      env.grant?.();
    });
    await advance(500);
    expect(button('Dừng ghi âm bản nói')).toBeTruthy();
  });

  it('discards a take that is still recording', async () => {
    await mount('practice');
    await tap(button('Ghi âm bản của bạn'));
    await advance(300);
    await background();
    expect(button('Ghi âm bản của bạn')).toBeTruthy();
  });

  it('keeps a finished take and clears the shown diff', async () => {
    await mount('practice');
    await recordTake();
    await tap(textButton('Kiểm tra'));
    expect(container.textContent).toContain('Máy nghe nghe được');
    await background();
    expect(button('Nghe giọng mình')?.disabled).toBe(false);
    expect(container.textContent).not.toContain('Máy nghe nghe được');
  });
});

describe('a new take', () => {
  it('never shows the diff of the previous one', async () => {
    await mount('practice');
    await recordTake();
    await tap(textButton('Kiểm tra'));
    await tap(button('Thử lại — ghi đè bản ghi hiện tại'));
    await recordTake();
    expect(container.textContent).not.toContain('Máy nghe nghe được');
  });
});

describe('row Phát in Luyện', () => {
  it('stops the take playback before playing the sample', async () => {
    await mount('practice');
    await recordTake();
    await tap(button('Nghe giọng mình'));
    expect(button('Dừng phát')).toBeTruthy();
    await tap(button('Phát câu 1'));
    expect(env.audios[0]?.pause).toHaveBeenCalled();
  });
});

describe('Thử lại during the sample', () => {
  it('stops the pass it was tapped over', async () => {
    await mount('practice');
    await recordTake();
    await tap(button('Nghe mẫu'));
    expect(adapter.media.state).toBe(1);
    await tap(button('Thử lại — ghi đè bản ghi hiện tại'));
    expect(adapter.media.state).toBe(2);
    expect(button('Dừng phát')).toBeNull();
  });
});

describe('Xem', () => {
  it('does not pause the player when it mounts', async () => {
    adapter.media.state = 1;
    await mount('watch');
    expect(adapter.pause).not.toHaveBeenCalled();
  });
});

describe('Nghe chép review fixes', () => {
  const playLabel = () =>
    textButton('Phát lại') !== undefined ? 'Phát lại' : 'Nghe câu';

  it('remembers every sentence that was heard until the video changes', async () => {
    await mount('dictation');
    await tap(textButton('Nghe câu'));
    await tap(textButton('Câu sau'));
    await tap(textButton('Câu trước'));
    await tap(textButton('Câu sau'));
    expect(playLabel()).toBe('Nghe câu');
    await tap(textButton('Câu trước'));
    expect(playLabel()).toBe('Phát lại');

    videoId = 'video-2';
    await renderPlayer();
    await advance(100);
    expect(playLabel()).toBe('Nghe câu');
  });

  it('keeps the card quiet while the summary leads', async () => {
    await mount('dictation');
    for (let index = 0; index < segments.length; index += 1) {
      await tap(textButton('Bỏ qua'));
    }
    expect(textButton('Làm lại từ đầu')).toBeTruthy();
    const card = container.querySelector('textarea')?.closest('[data-slot="card"]');
    const filled = [...(card?.querySelectorAll('button') ?? [])].filter(
      (node) => /(^|\s)bg-primary(\s|$)/.test(node.className),
    );
    expect(filled.map((node) => node.textContent)).toEqual([]);
  });

  it('forgets what was heard on Làm lại từ đầu', async () => {
    await mount('dictation');
    await tap(textButton('Nghe câu'));
    for (let index = 0; index < segments.length; index += 1) {
      await tap(textButton('Bỏ qua'));
    }
    await tap(textButton('Làm lại từ đầu'));
    expect(playLabel()).toBe('Nghe câu');
  });
});

describe('a pass cut by an ad or a jump (§8.2)', () => {
  const banner = () => textButton('Tiếp tục câu');

  async function jumpAway() {
    await advance(200);
    adapter.media.time = 100_000;
    await advance(200);
  }

  it('says so in Nghe chép and replays the sentence on request', async () => {
    await mount('dictation');
    await tap(textButton('Nghe câu'));
    await jumpAway();
    expect(adapter.media.state).toBe(2);
    expect(banner()).toBeTruthy();

    adapter.seekTo.mockClear();
    await tap(banner());
    await advance(100);
    expect(adapter.seekTo).toHaveBeenCalledWith(0);
    expect(adapter.media.state).toBe(1);
    expect(banner()).toBeUndefined();
  });

  it('does not play the take and the sample together', async () => {
    await mount('practice');
    await recordTake();
    await tap(button('Nghe mẫu'));
    await jumpAway();
    await tap(button('Nghe giọng mình'));
    await tap(banner());
    expect(env.audios[0]?.pause).toHaveBeenCalled();
  });

  it.each([
    ['dictation', 'practice'],
    ['practice', 'dictation'],
  ] as const)('ends the pass and its notice going %s → %s', async (from, to) => {
    await mount(from);
    const play = () =>
      tap(textButton('Nghe câu') ?? button('Nghe mẫu một lượt'));
    await play();
    await jumpAway();
    mode = to;
    await renderPlayer();
    await advance(100);
    expect(banner()).toBeUndefined();

    mode = from;
    await renderPlayer();
    await advance(100);
    await tap(button(from === 'practice' ? 'Nghe mẫu một lượt' : 'Phát câu 1'));
    expect(adapter.media.state).toBe(1);
    mode = to;
    await renderPlayer();
    await advance(100);
    expect(adapter.media.state).toBe(2);
  });

  it('drops the notice with the sentence or the mode', async () => {
    await mount('practice');
    await tap(button('Nghe mẫu một lượt'));
    await jumpAway();
    await tap(textButton('Câu sau'));
    expect(banner()).toBeUndefined();

    await tap(button('Nghe mẫu một lượt'));
    await jumpAway();
    mode = 'watch';
    await renderPlayer();
    await advance(100);
    expect(banner()).toBeUndefined();
  });
});

describe('Dừng while a pass plays', () => {
  it('stops it from the Nghe chép card', async () => {
    await mount('dictation');
    await tap(textButton('Nghe câu'));
    expect(adapter.media.state).toBe(1);
    await tap(textButton('Dừng'));
    expect(adapter.media.state).toBe(2);
    expect(textButton('Dừng')).toBeUndefined();
  });

  it('stops the A/B preview of a video without captions', async () => {
    (
      env.player as { video: { transcript: { segments: unknown[] } } }
    ).video.transcript.segments = [];
    await mount('practice');
    await tap(textButton('Luyện A/B thủ công'));
    await tap(button('Đặt điểm bắt đầu tại thời điểm hiện tại'));
    adapter.media.time = 5_000;
    await tap(button('Đặt điểm kết thúc tại thời điểm hiện tại'));
    await tap(button('Nghe thử đoạn A/B một lượt'));
    expect(adapter.media.state).toBe(1);
    await tap(button('Dừng phát'));
    expect(adapter.media.state).toBe(2);
    expect(button('Nghe thử đoạn A/B một lượt')).toBeTruthy();
  });
});

describe('an engine error while stopping', () => {
  it('shows as the hint under Kiểm tra, which stays usable', async () => {
    env.stopError = 'Máy nghe bị ngắt.';
    await mount('practice');
    await recordTake();
    expect(container.textContent).toContain('Máy nghe bị ngắt.');
    expect(textButton('Kiểm tra')?.disabled).toBe(false);
  });
});

describe('the last sentence with gaps', () => {
  const heading = () =>
    container.querySelector('[role="heading"][aria-level="2"]')?.textContent;

  /** Answer the first sentence only and walk to the last one. */
  async function toLast() {
    await mount('dictation');
    await tap(textButton('Xem đáp án'));
    await tap(textButton('Câu sau'));
    await tap(textButton('Câu sau'));
    expect(heading()).toBe('Câu 3/3');
  }

  it.each(['Câu sau', 'Bỏ qua'])(
    '%s goes to the first unanswered one, up to the summary',
    async (label) => {
      await toLast();
      await tap(textButton(label));
      expect(heading()).toBe('Câu 2/3');

      await tap(textButton('Bỏ qua'));
      if (label === 'Câu sau') await tap(textButton('Bỏ qua'));
      expect(textButton('Làm lại từ đầu')).toBeTruthy();
    },
  );
});

describe('re-render cost (§10)', () => {
  const bars = () => container.querySelectorAll('span.w-1\\.5.bg-primary');

  it('keeps the recording meter and timer out of the screen render', async () => {
    await mount('practice');
    await tap(button('Ghi âm bản của bạn'));
    await advance(300);
    const before = env.renders;
    for (let tick = 0; tick < 10; tick += 1) {
      await act(async () => {
        env.level?.(0.5);
      });
      await advance(100);
    }
    expect(env.renders).toBe(before);
    expect(bars()).toHaveLength(10);
    expect(container.textContent).toContain('0:01 / 0:07');
  });

  it('leaves the sentence list alone while the learner types', async () => {
    await mount('dictation');
    const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
    const type = async (value: string) => {
      await act(async () => {
        Object.getOwnPropertyDescriptor(
          HTMLTextAreaElement.prototype,
          'value',
        )?.set?.call(textarea, value);
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
      });
    };
    env.rowTimes = 0;
    const before = env.renders;
    await type('the');
    await type('the first');
    expect(env.renders).toBeGreaterThan(before);
    expect(env.rowTimes).toBe(0);
  });

  it('plays a row at the rate picked after the list last rendered', async () => {
    await mount('dictation');
    await tap(button('Mở tuỳ chọn nghe chép'));
    await tap(textButton('0.75x'));
    adapter.setRate.mockClear();
    await tap(button('Phát câu 2'));
    expect(adapter.setRate).toHaveBeenLastCalledWith(0.75);
  });

  it.each([0.5, 1.5])(
    'offers %sx in Nghe chép, at once and for the next pass',
    async (rate) => {
      await mount('dictation');
      await tap(button('Mở tuỳ chọn nghe chép'));
      adapter.setRate.mockClear();
      await tap(textButton(`${rate}x`));
      expect(adapter.setRate).toHaveBeenLastCalledWith(rate);

      adapter.setRate.mockClear();
      await tap(button('Phát câu 2'));
      expect(adapter.setRate).toHaveBeenLastCalledWith(rate);
    },
  );

  it.each([
    ['dictation', 'li'],
    ['watch', 'ol[aria-label="Transcript"] li'],
  ] as const)('skips layout for off-screen rows (%s)', async (next, selector) => {
    await mount(next);
    const rows = [...container.querySelectorAll(selector)];
    expect(rows).toHaveLength(segments.length);
    const skipped = rows.filter((row) =>
      row.className.includes('[content-visibility:auto]'),
    );
    for (const row of skipped) {
      expect(row.className).toContain('[contain-intrinsic-size:auto_');
      expect(row.getAttribute('aria-current')).toBeNull();
    }
    // Only the current row is exempt: its shadow must not be clipped.
    expect(skipped.length).toBe(
      rows.filter((row) => row.getAttribute('aria-current') === null).length,
    );
    expect(skipped.length).toBeGreaterThan(0);
  });
});

describe('before the player is ready (cold start)', () => {
  /** Captions are parsed; the YouTube player is still mounting. */
  function opened(resumeIndex = 0) {
    const ready = env.player as { video: unknown };
    env.player = {
      status: 'loading',
      opened: { video: ready.video, resumeIndex },
    };
    return ready;
  }

  async function open(next: PracticeMode) {
    mode = next;
    const ready = opened();
    await renderPlayer();
    await advance(100);
    return ready;
  }

  async function becomeReady(ready: unknown) {
    env.player = ready;
    await renderPlayer();
    await advance(100);
  }

  it('lists the sentences in Xem, with Phát waiting for the player', async () => {
    const ready = await open('watch');
    expect(container.textContent).toContain('the second one');
    expect(container.textContent).not.toContain('Đang tải phụ đề');
    expect(document.querySelector('h1')?.textContent).toBe('Talk');
    expect(button('Phát câu 2')?.disabled).toBe(true);

    await becomeReady(ready);
    expect(button('Phát câu 2')?.disabled).toBe(false);
  });

  it('never shows a sentence of the hidden Nghe chép queue', async () => {
    const ready = await open('dictation');
    expect(button('Phát câu 2')?.disabled).toBe(true);
    for (const segment of segments) {
      expect(container.textContent).not.toContain(segment.text);
    }
    expect(textButton('Nghe câu')?.disabled).toBe(true);
    expect(textButton('Xem đáp án')?.disabled).toBe(true);
    expect(document.querySelector('textarea')?.disabled).toBe(true);

    await becomeReady(ready);
    expect(textButton('Nghe câu')?.disabled).toBe(false);
  });

  it('shows the Luyện card and list, with nothing to play or record yet', async () => {
    env.permission = 'prompt';
    const ready = await open('practice');
    expect(container.textContent).toContain('the second one');
    expect(button('Phát câu 2')?.disabled).toBe(true);
    expect(button('Nghe mẫu một lượt')?.disabled).toBe(true);
    expect(button('Ghi âm bản của bạn')?.disabled).toBe(true);
    // No microphone question while there is nothing to record against.
    expect(document.querySelector('[role="dialog"]')).toBeNull();

    await becomeReady(ready);
    expect(button('Nghe mẫu một lượt')?.disabled).toBe(false);
  });

  it('keeps the resume sentence it showed while loading', async () => {
    mode = 'dictation';
    const ready = opened(2);
    await renderPlayer();
    await advance(100);
    expect(container.textContent).toContain('Câu 3/3');
    await becomeReady({ ...(ready as object), resumeIndex: 2 });
    expect(container.textContent).toContain('Câu 3/3');
  });

  it('stops an autoplay that arrives after the learner left Xem', async () => {
    const ready = await open('watch');
    mode = 'practice';
    await renderPlayer();
    await advance(100);
    adapter.media.state = 1;
    await becomeReady(ready);
    expect(adapter.pause).toHaveBeenCalled();
    expect(adapter.media.state).toBe(2);
  });
});

describe('Xem transcript typography', () => {
  it('applies the saved EN font style to visible sentences', async () => {
    const player = env.player as Record<string, unknown>;
    const style: TranscriptStyle = {
      en: {
        fontFamily: 'serif',
        fontWeight: 800,
        italic: true,
        sizePercent: 125,
      },
      vi: {
        fontFamily: 'inter',
        fontWeight: 500,
        italic: true,
        sizePercent: 100,
      },
    };
    player.transcriptStyle = style;
    await mount('watch');
    await advance(100);
    const lines = [
      ...document.querySelectorAll<HTMLElement>('[data-lookup-text]'),
    ];
    const first = lines.find((node) =>
      node.textContent?.includes('the first sentence here'),
    );
    expect(first).not.toBeUndefined();
    expect(first?.style.fontFamily).toContain('Georgia');
    expect(first?.style.fontWeight).toBe('800');
    expect(first?.style.fontStyle).toBe('italic');
    expect(first?.style.fontSize).toBe('20px');
    // Both active and inactive Xem rows keep the same ink and font style.
    for (const line of lines) {
      expect(line.className).toContain('text-foreground');
      expect(line.className).not.toContain('text-secondary-foreground');
      expect(line.style.cssText).toBe(first?.style.cssText);
    }
  });
});

describe('Xem subtitle tap lookup', () => {
  const setSubtitle = (enabled: boolean, inVideo: boolean) => {
    const player = env.player as Record<string, unknown>;
    player.pageSubtitle = enabled;
    player.pageSubtitleInVideo = inVideo;
  };

  function stubCaretAtText() {
    const doc = document as Document & {
      caretRangeFromPoint?: (x: number, y: number) => Range | null;
    };
    doc.caretRangeFromPoint = () => {
      const line = document.querySelector<HTMLElement>(
        '[data-riffecho-subtitle] [data-lookup-text]',
      );
      const node = line?.firstChild;
      if (node === null || node === undefined) return null;
      const range = document.createRange();
      range.setStart(node, 4);
      range.collapse(true);
      return range;
    };
  }

  async function tapLine(line: HTMLElement | null) {
    expect(line).not.toBeNull();
    await act(async () => {
      line!.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          pointerId: 1,
          pointerType: 'touch',
          clientX: 20,
          clientY: 20,
        }),
      );
      line!.dispatchEvent(
        new PointerEvent('pointerup', {
          bubbles: true,
          pointerId: 1,
          pointerType: 'touch',
          clientX: 20,
          clientY: 20,
        }),
      );
    });
    await advance(50);
  }

  it.each([
    ['below', false],
    ['in-video', true],
  ])(
    'opens the lookup sheet from the %s English subtitle line and pauses playback',
    async (_name, inVideo) => {
      setSubtitle(true, inVideo);
      await mount('watch');
      await advance(100);
      adapter.media.state = 1;
      stubCaretAtText();

      await tapLine(
        document.querySelector<HTMLElement>(
          '[data-riffecho-subtitle] [data-lookup-text]',
        ),
      );

      expect(
        document.querySelector<HTMLInputElement>('[role="dialog"] input')
          ?.value,
      ).toBe('first');
      expect(adapter.media.state).toBe(2);
    },
  );

  it.each([
    ['below', false],
    ['in-video', true],
  ])(
    'keeps the %s subtitle non-interactive when lookup is off',
    async (_name, inVideo) => {
      setSubtitle(true, inVideo);
      (env.player as Record<string, unknown>).lookupEnabled = false;
      await mount('watch');
      await advance(100);

      const line = document.querySelector<HTMLElement>(
        '[data-riffecho-subtitle] p[lang="en"]',
      );
      expect(line).not.toBeNull();
      expect(line?.hasAttribute('data-lookup-text')).toBe(false);
      if (inVideo) {
        expect(line?.className).not.toContain('pointer-events-auto');
        expect(
          document
            .querySelector('[data-riffecho-subtitle="in-video"]')
            ?.className,
        ).toContain('pointer-events-none');
      }
      stubCaretAtText();
      await tapLine(line);
      expect(document.querySelector('[role="dialog"]')).toBeNull();
    },
  );

  it.each([
    ['below', false],
    ['in-video', true],
  ])(
    'never makes the %s VI line a lookup target or pointer sink',
    async (_name, inVideo) => {
      setSubtitle(true, inVideo);
      Object.assign(env.player as object, {
        translationEnabled: true,
        translationSource: 'youtube',
      });
      env.viTrack = async () => ({
        ok: true,
        record: {
          translated: true,
          segments: [
            { id: 'vi_0', startMs: 0, endMs: 5_000, text: 'câu một' },
          ],
        },
      });
      await mount('watch');
      await advance(100);
      const viLine = document.querySelector<HTMLElement>(
        '[data-riffecho-subtitle] p[lang="vi"]',
      );
      const enLine = document.querySelector<HTMLElement>(
        '[data-riffecho-subtitle] p[lang="en"]',
      );
      expect(viLine).not.toBeNull();
      expect(viLine?.hasAttribute('data-lookup-text')).toBe(false);
      expect(viLine?.className).not.toContain('pointer-events-auto');
      if (inVideo) {
        expect(enLine?.className).toContain('pointer-events-auto');
        expect(enLine?.hasAttribute('data-lookup-text')).toBe(true);
      }
      stubCaretAtText();
      await tapLine(viLine);
      expect(document.querySelector('[role="dialog"]')).toBeNull();
    },
  );
});

describe('Xem subtitle placement', () => {
  const setSubtitle = (enabled: boolean, inVideo: boolean) => {
    const player = env.player as Record<string, unknown>;
    player.pageSubtitle = enabled;
    player.pageSubtitleInVideo = inVideo;
  };

  it('shows the below-video row by default when subtitles are on', async () => {
    setSubtitle(true, false);
    await mount('watch');
    await advance(100);

    const row = document.querySelector('[data-riffecho-subtitle="below"]');
    expect(row).not.toBeNull();
    expect(row?.textContent).toContain('the first sentence here');
    expect(
      document.querySelector('[data-riffecho-subtitle="in-video"]'),
    ).toBeNull();
  });

  it('shows the in-video overlay instead when that placement is selected', async () => {
    setSubtitle(true, true);
    await mount('watch');
    await advance(100);

    expect(
      document.querySelector('[data-riffecho-subtitle="in-video"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('[data-riffecho-subtitle="below"]'),
    ).toBeNull();
  });

  it.each(['practice', 'dictation'] as const)(
    'keeps both subtitle placements out of %s',
    async (next) => {
      setSubtitle(true, false);
      await mount(next);
      await advance(100);
      expect(document.querySelector('[data-riffecho-subtitle]')).toBeNull();
    },
  );
});

describe('Luyện and Nghe chép translations', () => {
  const viCues = [
    { id: 'vi_0', startMs: 0, endMs: 5_000, text: 'câu một' },
    { id: 'vi_5000', startMs: 5_000, endMs: 10_000, text: 'câu hai' },
    { id: 'vi_10000', startMs: 10_000, endMs: 15_000, text: 'câu ba' },
  ];

  function enableYoutubeVi() {
    Object.assign(env.player as object, {
      translationEnabled: true,
      translationSource: 'youtube',
    });
  }

  it('shows VI in the Luyện card and every transcript row', async () => {
    enableYoutubeVi();
    env.viTrack = async () => ({
      ok: true,
      record: { translated: true, segments: viCues },
    });
    await mount('practice');
    await advance(200);

    const scopes = [...document.querySelectorAll('[data-lookup-scope]')];
    expect(
      scopes[0]?.querySelector('p[lang="vi"]')?.textContent,
    ).toBe('câu một');
    const rows = [...document.querySelectorAll('li [lang="vi"]')];
    expect(rows.map((node) => node.textContent)).toEqual([
      'câu một',
      'câu hai',
      'câu ba',
    ]);
  });

  it('translates only the exposed Nghe chép sentence and never the hidden queue', async () => {
    enableYoutubeVi();
    let release = (): void => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const viTrack = vi.fn(async () => {
      await gate;
      return {
        ok: true,
        record: { translated: true, segments: viCues },
      };
    });
    env.viTrack = viTrack;
    await mount('dictation');
    await advance(100);

    expect(viTrack).not.toHaveBeenCalled();
    expect(document.querySelector('[lang="vi"]')).toBeNull();
    expect(document.body.textContent).not.toContain('Đang dịch…');

    await tap(textButton('Xem đáp án'));
    await advance(100);
    expect(viTrack).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Đang dịch…');
    expect(document.body.textContent).not.toContain('câu hai');

    await act(async () => release());
    await advance(100);
    expect(document.body.textContent).toContain('câu một');
    expect(document.body.textContent).not.toContain('câu hai');
    expect(document.body.textContent).not.toContain('câu ba');
    expect(document.querySelector('li [lang="vi"]')).toBeNull();
  });
});

describe('translations stay off where they cannot apply', () => {
  it('never translates a manual A/B range', async () => {
    const ready = env.player as { video: Record<string, unknown> };
    env.player = {
      ...ready,
      captionGap: 'no-captions',
      resumePositionMs: 0,
      video: {
        ...ready.video,
        videoId,
        durationMs: 600_000,
        transcript: { segments: [] },
      },
    };
    Object.assign(env.player as object, {
      translationEnabled: true,
      translationSource: 'youtube',
    });
    const viTrack = vi.fn(env.viTrack);
    env.viTrack = viTrack;
    await mount('practice');
    await tap(textButton('Luyện A/B thủ công'));
    await tap(button('Luyện đoạn A/B vừa đặt'));
    await advance(150);

    expect(button('Luyện đoạn A/B vừa đặt')).toBeNull();
    expect(viTrack).not.toHaveBeenCalled();
    expect(document.querySelector('[data-lookup-scope] [lang="vi"]')).toBeNull();
    expect(container.textContent).not.toContain('Đang dịch…');
  });

  it('keeps the AI chat entry out of Nghe chép so hidden sentences cannot leak', async () => {
    Object.assign(env.player as object, { aiBtwEnabled: true });
    await mount('dictation');

    expect(button('Hỏi AI về video (/btw)')).toBeNull();
    expect(button('Hỏi AI về video (/btw) chưa sẵn sàng')).toBeNull();
  });
});

describe('Xem video title below the video', () => {
  it('moves the title out of the header, after the below-video subtitle row', async () => {
    const player = env.player as Record<string, unknown>;
    player.pageSubtitle = true;
    player.pageSubtitleInVideo = false;
    await mount('watch');
    await advance(100);

    const header = document.querySelector('header');
    expect(header).not.toBeNull();
    expect(header?.querySelector('h1')).toBeNull();
    const title = document.querySelector<HTMLElement>('h1[data-player-title]');
    expect(title?.textContent).toBe('Talk');
    const row = document.querySelector('[data-riffecho-subtitle="below"]');
    expect(row).not.toBeNull();
    expect(
      Boolean(
        row!.compareDocumentPosition(title!) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
  });

  it('keeps the title under the in-video overlay placement too', async () => {
    const player = env.player as Record<string, unknown>;
    player.pageSubtitle = true;
    player.pageSubtitleInVideo = true;
    await mount('watch');
    await advance(100);

    expect(document.querySelector('[data-player-title]')).not.toBeNull();
    expect(document.querySelector('header h1')).toBeNull();
  });
});

describe('Focus hides the chrome until an edge tap reveals it', () => {
  it('hides header, mode tabs and video bar, keeps the Xem action row, and reveals chrome', async () => {
    mode = 'watch';
    const onRevealFocus = vi.fn();
    const onFocusChange = vi.fn();
    await renderPlayer({
      focus: true,
      focusRevealed: false,
      onRevealFocus,
      onFocusChange,
    });
    await advance(50);

    expect(document.querySelector('h1')).toBeNull();
    expect(document.querySelector('[aria-label="Chế độ học"]')).toBeNull();
    // The Dịch / Giải thích / AI / sleep row stays visible in Focus.
    expect(document.querySelector('[data-sleep-button]')).not.toBeNull();
    // A bottom-corner exit button turns Focus off in one tap.
    const exit = button('Thoát tập trung');
    expect(exit).not.toBeNull();
    await tap(exit!);
    expect(onFocusChange).toHaveBeenCalledWith(false);
    const edges = [...document.querySelectorAll<HTMLElement>('[data-focus-edge]')];
    expect(edges.map((node) => node.getAttribute('data-focus-edge'))).toEqual([
      'top',
      'bottom',
    ]);
    await tap(edges[0]);
    expect(onRevealFocus).toHaveBeenCalledTimes(1);

    await renderPlayer({
      focus: true,
      focusRevealed: true,
      onRevealFocus,
    });
    await advance(50);
    expect(document.querySelector('h1')?.textContent).toBe('Talk');
    expect(document.querySelector('[aria-label="Chế độ học"]')).not.toBeNull();
    expect(document.querySelector('[data-sleep-button]')).not.toBeNull();
    expect(button('Thoát tập trung')).toBeTruthy();
    expect(document.querySelector('[data-focus-edge]')).toBeNull();
  });

  it('keeps the card and video visible while chrome is hidden', async () => {
    mode = 'practice';
    await renderPlayer({ focus: true, focusRevealed: false });
    await advance(50);

    expect(container.textContent).toContain('the first sentence here');
    expect(document.querySelector('[data-lookup-scope]')).not.toBeNull();
    expect(document.querySelector('[data-focus-edge]')).not.toBeNull();
  });
});

describe('pinned practice card', () => {
  it.each(['practice', 'dictation'] as const)(
    'stops short of the tab bar without padding for it (%s)',
    async (next) => {
      await mount(next);
      const card = document.querySelector('[data-lookup-scope]')?.className;
      expect(card).toContain('max-h-[calc(100%-var(--tab-bar-clearance))]');
      expect(card).toContain('overflow-y-auto');
      expect(card).not.toContain('pb-[');
    },
  );
});

describe('a load that is slow, not an ad (§8.2)', () => {
  const loadingButton = () => textButton('Đang tải…');
  const retry = () => textButton('Thử lại');
  const notice = () => container.textContent ?? '';

  it('shows loading on the Nghe chép button, then offers another try', async () => {
    adapter.media.playsAs = 3;
    await mount('dictation');
    await tap(textButton('Nghe câu'));
    await advance(2_000);
    expect(loadingButton()?.disabled).toBe(false);
    expect(notice()).not.toContain('quảng cáo');

    await advance(11_000);
    expect(notice()).toContain('Video tải chậm. Thử lại?');
    expect(notice()).not.toContain('quảng cáo');

    adapter.media.playsAs = 1;
    adapter.play.mockClear();
    await tap(retry());
    expect(adapter.play).toHaveBeenCalled();
    expect(notice()).not.toContain('Video tải chậm');
  });

  it('can be stopped while loading in Luyện', async () => {
    adapter.media.playsAs = 3;
    await mount('practice');
    await tap(button('Nghe mẫu một lượt'));
    await advance(2_000);
    await tap(loadingButton());
    expect(adapter.media.state).toBe(2);
    expect(loadingButton()).toBeUndefined();
  });

  it('answers a tap on the Xem play button', async () => {
    adapter.media.playsAs = 3;
    adapter.media.state = 3;
    await mount('watch');
    await tap(button('Phát video'));
    expect(button('Đang tải… Chạm để dừng')).toBeTruthy();

    await advance(13_000);
    expect(notice()).toContain('Video tải chậm. Thử lại?');
    adapter.play.mockClear();
    await tap(retry());
    expect(adapter.play).toHaveBeenCalled();
  });

  it('keeps the Xem slow notice away while an ad is on the screen', async () => {
    (env.player as { video: { durationMs?: number } }).video.durationMs =
      600_000;
    adapter.media.duration = 15_000;
    adapter.media.playsAs = 3;
    await mount('watch');
    await tap(button('Phát video'));
    await advance(125_000);
    expect(container.textContent).toContain('Có thể đang quảng cáo');
    expect(container.textContent).not.toContain('Video tải chậm');
  });

  it('waits out an ad using the stored duration of the video', async () => {
    (env.player as { video: { durationMs: number } }).video.durationMs = 600_000;
    adapter.media.duration = 700_000;
    await mount('dictation');
    await tap(textButton('Nghe câu'));
    adapter.media.time = 6_000;
    await advance(4_000);
    // The ad's clock is past the sentence, and the sentence has not played.
    expect(textButton('Dừng')).toBeTruthy();
  });
});

describe('a video that cannot play here (§8.2)', () => {
  const blocked = 'Chủ video không cho phát ngoài YouTube.';
  const rowPlay = () => button('Phát câu 1');

  async function fail(code: number) {
    await act(async () => {
      adapter.emitError(code);
    });
    await advance(50);
  }

  it.each(['watch', 'dictation', 'practice'] as const)(
    'says so in %s and leads back',
    async (next) => {
      await mount(next);
      await fail(101);
      expect(container.textContent).toContain(blocked);
      expect(button('Phát video')).toBeNull();
      expect(rowPlay()?.disabled).toBe(true);
      await tap(textButton('Chọn video khác'));
      expect(env.onBack).toHaveBeenCalled();
    },
  );

  it('disables the sentence buttons', async () => {
    await mount('dictation');
    await tap(textButton('Nghe câu'));
    await fail(150);
    expect(adapter.media.state).toBe(2);
    expect(textButton('Phát lại')?.disabled).toBe(true);
  });

  it('disables Nghe mẫu but not recording', async () => {
    await mount('practice');
    await fail(101);
    expect(button('Nghe mẫu một lượt')?.disabled).toBe(true);
    expect(button('Ghi âm bản của bạn')?.disabled).toBe(false);
  });

  it('says so at once when the captions reply already knew', async () => {
    (env.player as { video: { playableInEmbed?: false } }).video.playableInEmbed =
      false;
    await mount('watch');
    expect(container.textContent).toContain(blocked);
    expect(button('Phát video')).toBeNull();
  });

  it('does not play when a checked sentence is retried', async () => {
    await mount('dictation');
    await tap(textButton('Xem đáp án'));
    await fail(101);
    adapter.play.mockClear();
    // The card's Thử lại, not the quiet one in the notice.
    await tap(
      [...document.querySelectorAll('button')].find(
        (node) =>
          node.textContent?.trim() === 'Thử lại' &&
          node.closest('[role="alert"]') === null,
      ),
    );
    expect(adapter.play).not.toHaveBeenCalled();
  });

  it('can ask the captions reply again, quietly beside the way back', async () => {
    const reread = vi.fn(async () => ({ ok: true }));
    env.loadCaptions = reread;
    (env.player as { video: { playableInEmbed?: false } }).video.playableInEmbed =
      false;
    await mount('watch');
    expect(textButton('Chọn video khác')).toBeTruthy();
    await tap(textButton('Thử lại'));
    expect(reread).toHaveBeenCalledOnce();
    // Read from the network, not from the stored record.
    expect(reread).toHaveBeenCalledWith(
      videoId,
      expect.not.objectContaining({ getVideo: expect.anything() }),
    );
  });

  it('offers the same after a mount that failed for good', async () => {
    const reread = vi.fn(async () => ({ ok: true }));
    env.loadCaptions = reread;
    env.player = { status: 'mount-failed', code: 101 };
    await mount('watch');
    await tap(textButton('Thử lại'));
    expect(reread).toHaveBeenCalledOnce();
  });

  it('saves the length the player proves', async () => {
    videoId = 'dQw4w9WgXcQ';
    const video = {
      videoId,
      title: 'Talk',
      channel: 'Channel',
      durationMs: 600_000,
      thumbnailUrl: 'https://example.com/thumb.jpg',
      transcript: {
        segments,
        track: 'manual' as const,
        format: 'srv3' as const,
        lang: 'en',
        fetchedAt: 1,
        parserVersion: 1,
      },
    };
    await storage.putVideo(video);
    (env.player as { video: unknown }).video = video;
    adapter.media.duration = 500_000;
    await mount('practice');
    await tap(button('Nghe mẫu một lượt'));
    await advance(92_000);
    await tap(textButton('Tiếp tục câu'));
    await advance(1_000);
    expect((await storage.getVideo(videoId))?.durationMs).toBe(500_000);

    // That was not the video after all: the true length is written over it.
    // The fake's clock stands still, so the button offers to stop a load.
    await tap(button('Đang tải… Chạm để dừng'));
    adapter.media.duration = 600_000;
    await tap(button('Nghe mẫu một lượt'));
    await advance(92_000);
    await tap(textButton('Tiếp tục câu'));
    await advance(1_000);
    expect((await storage.getVideo(videoId))?.durationMs).toBe(600_000);
  });

  it('adds up the ad time of Xem and of practice', async () => {
    videoId = 'dQw4w9WgXcQ';
    const video = {
      videoId,
      title: 'Talk',
      channel: 'Channel',
      durationMs: 600_000,
      thumbnailUrl: 'https://example.com/thumb.jpg',
      transcript: {
        segments,
        track: 'manual' as const,
        format: 'srv3' as const,
        lang: 'en',
        fetchedAt: 1,
        parserVersion: 1,
      },
    };
    await storage.putVideo(video);
    (env.player as { video: unknown }).video = video;
    adapter.media.duration = 500_000;
    adapter.media.state = 1;
    await mount('watch');
    await advance(50_000);
    mode = 'practice';
    await renderPlayer();
    await advance(50);
    await tap(button('Nghe mẫu một lượt'));
    await advance(45_000);
    // 95 s of playing in all: the stored length is no longer believed.
    expect((await storage.getVideo(videoId))?.durationMs).toBe(500_000);
  });

  it('stops reading it again when the Player is left', async () => {
    let signal: AbortSignal | undefined;
    env.loadCaptions = (_videoId, deps) => {
      signal = (deps as { signal?: AbortSignal }).signal;
      return new Promise<never>(() => undefined);
    };
    (env.player as { video: { playableInEmbed?: false } }).video.playableInEmbed =
      false;
    await mount('watch');
    await tap(textButton('Thử lại'));
    expect(signal?.aborted).toBe(false);
    await act(async () => {
      root?.unmount();
    });
    root = null;
    expect(signal?.aborted).toBe(true);
  });

  it('says it is busy while the captions reply is read again', async () => {
    const reread = vi.fn(() => new Promise<never>(() => undefined));
    env.loadCaptions = reread;
    (env.player as { video: { playableInEmbed?: false } }).video.playableInEmbed =
      false;
    await mount('watch');
    await tap(textButton('Thử lại'));
    expect(textButton('Đang tải…')?.disabled).toBe(true);
  });

  it('offers another try for a player fault', async () => {
    await mount('watch');
    await fail(5);
    expect(container.textContent).toContain('Không phát được video này.');
    expect(textButton('Thử lại')).toBeTruthy();
    expect(textButton('Chọn video khác')).toBeUndefined();
  });

  it.each([
    [101, blocked, 'Chọn video khác'],
    [100, 'Video đã bị gỡ hoặc để riêng tư.', 'Chọn video khác'],
    [5, 'Không phát được video này.', 'Thử lại'],
  ])('explains a mount that failed with %i', async (code, text, action) => {
    env.player = { status: 'mount-failed', code };
    await mount('watch');
    expect(container.textContent).toContain(text);
    expect(textButton(action)).toBeTruthy();
  });
});

describe('a silent gap in Xem', () => {
  const explain = () => button('Giải thích câu đang phát');

  it('keeps the explain button of the last sentence', async () => {
    await storage.setAiKey('gemini', 'test-key');
    (
      env.player as { video: { transcript: { segments: unknown[] } } }
    ).video.transcript.segments = [
      { id: 'seg_0', startMs: 0, endMs: 2_000, text: 'the first sentence here' },
      { id: 'seg_20000', startMs: 20_000, endMs: 22_000, text: 'the second one' },
    ];
    adapter.media.state = 1;
    adapter.media.time = 500;
    await mount('watch');
    await advance(200);
    expect(explain()).toBeTruthy();

    adapter.media.time = 10_000;
    await advance(200);
    expect(explain()).toBeTruthy();
  });
});

describe('Quiz in the Xem action row', () => {
  it('opens the quiz in a bottom sheet, asks and closes', async () => {
    await storage.setAiKey('gemini', 'test-key');
    env.complete = vi.fn(async () => ({
      text: JSON.stringify([
        {
          question: 'What happened today?',
          options: ['Talks resumed', 'It snowed', 'A game ended', 'Nobody came'],
          answer: 0,
        },
        {
          question: 'Where did it happen?',
          options: ['In the capital', 'At the beach', 'At school', 'At home'],
          answer: 0,
        },
        {
          question: 'How long will it last?',
          options: ['One hour', 'Two days', 'A week', 'A year'],
          answer: 1,
        },
      ]),
      model: 'gemini-3.5-flash-lite',
      usage: null,
    }));
    await mount('watch');

    const trigger = textButton('Quiz');
    expect(trigger).toBeTruthy();
    expect(document.querySelector('[data-quiz]')).toBeNull();
    await tap(trigger);
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      'Quiz hiểu bài',
    );
    expect(document.querySelector('[role="dialog"] [data-quiz]')).not.toBeNull();

    await tap(textButton('Hỏi tôi 3 câu'));
    await advance(50);
    expect(env.complete).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('What happened today?');

    await tap(textButton('Đóng'));
    await advance(250);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});

describe('Xem keeps the active row in view (§6.3)', () => {
  const scrolled: Array<{ text: string; block: unknown; behavior: unknown }> =
    [];

  beforeEach(() => {
    scrolled.length = 0;
    Element.prototype.scrollIntoView = function (this: Element, options) {
      const { block, behavior } = (options ?? {}) as ScrollIntoViewOptions;
      scrolled.push({ text: this.textContent ?? '', block, behavior });
    };
    adapter.media.playsAs = 2;
    adapter.media.time = 6_000;
  });

  const rows = (text = 'the second one') =>
    scrolled.filter((call) => call.text.includes(text));
  const blocks = () => rows().map((call) => call.block);

  async function touchList() {
    await act(async () => {
      document
        .querySelector('ol[aria-label="Transcript"]')
        ?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    });
    await advance(50);
  }

  /** 120 sentences of 5 s; the text of each names it. */
  function useLongList(video: { durationMs?: number } = {}) {
    // Storage takes real video ids only.
    videoId = 'dQw4w9WgXcQ';
    Object.assign((env.player as { video: object }).video, {
      videoId,
      ...video,
      transcript: {
        segments: Array.from({ length: 120 }, (_, index) => ({
          id: `seg_${index * 5_000}`,
          startMs: index * 5_000,
          endMs: (index + 1) * 5_000,
          text: `row ${index}.`,
        })),
      },
    });
  }
  const rowBehaviors = (index: number) =>
    rows(`row ${index}.`).map((call) => call.behavior);
  const currentRow = () =>
    document.querySelector('li[aria-current="true"]')?.textContent ?? null;
  const resume = async () =>
    (await storage.getProgress(videoId))?.activeSegmentId ?? null;
  async function keepResume(segmentId: string) {
    await saveActiveSegment(storage, videoId, segmentId);
  }
  /** State events reach the screen from here on. */
  function heard() {
    const listeners = new Set<(state: number) => void>();
    adapter.onStateChange = ((cb: (state: number) => void) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    }) as never;
    return async (state: number) => {
      await act(async () => {
        for (const cb of [...listeners]) cb(state);
      });
    };
  }
  async function onList(type: string) {
    const point = [{ clientX: 0, clientY: 0 }];
    await act(async () => {
      document
        .querySelector('[data-xem-scroll]')
        ?.dispatchEvent(
          Object.assign(new Event(type, { bubbles: true }), {
            touches: point,
            changedTouches: point,
          }),
        );
    });
  }

  async function switchTo(next: PracticeMode) {
    mode = next;
    await renderPlayer();
    await advance(50);
  }

  /** Playing in the second sentence, then on into the third. */
  async function playOn() {
    adapter.media.playsAs = 1;
    await mount('watch');
    await advance(700);
    adapter.media.time = 11_000;
    await advance(700);
  }

  async function leave() {
    await act(async () => root?.unmount());
    root = null;
  }

  it('leaves no second look behind when the screen is left', async () => {
    await mount('watch');
    await advance(100);
    await leave();
    await advance(1_000);
    expect(blocks()).toEqual(['center']);
  });

  it('leaves no wait running when the screen is left after a touch', async () => {
    await mount('watch');
    await advance(700);
    await touchList();
    const waiting = vi.getTimerCount();
    await leave();
    expect(waiting).toBeGreaterThan(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('jumps to it on entering, paused too, and checks again once laid out', async () => {
    await mount('watch');
    await advance(100);
    expect(blocks()).toEqual(['center']);
    await advance(600);
    expect(blocks()).toEqual(['center', 'nearest']);
    expect(rows().map((call) => call.behavior)).toEqual(['auto', 'auto']);
  });

  it('glides from one sentence to the next', async () => {
    await playOn();
    expect(rows('and a third one').map((call) => call.behavior)).toEqual([
      'smooth',
      'smooth',
    ]);
  });

  it('jumps there too under reduced motion', async () => {
    const reduced = vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          matches: query.includes('prefers-reduced-motion'),
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
    try {
      await playOn();
      expect(rows('and a third one').map((call) => call.behavior)).toEqual([
        'auto',
        'auto',
      ]);
    } finally {
      reduced.mockRestore();
    }
  });

  it('jumps to where the video is now on coming back to Xem', async () => {
    await mount('watch');
    await advance(700);
    await switchTo('practice');
    adapter.media.time = 11_000;
    scrolled.length = 0;
    await switchTo('watch');
    await advance(700);
    expect(rows()).toEqual([]);
    expect(rows('and a third one').map((call) => call.behavior)).toEqual([
      'auto',
      'auto',
    ]);
  });

  it('leaves a learner who scrolls where they are', async () => {
    await mount('watch');
    await advance(700);
    await touchList();
    scrolled.length = 0;
    await advance(5_000);
    expect(scrolled).toEqual([]);
  });

  it('drops the second look when the list is touched first', async () => {
    await mount('watch');
    await touchList();
    await advance(700);
    expect(blocks()).toEqual(['center']);
  });

  it('starts over after Xem was left', async () => {
    await mount('watch');
    await touchList();
    // Past the pause a touch asks for.
    await advance(8_500);
    await switchTo('practice');
    scrolled.length = 0;
    await switchTo('watch');
    await advance(100);
    expect(blocks()).toContain('center');
  });

  it('looks again when the translation arrives', async () => {
    let arrive = () => undefined as void;
    env.viTrack = () =>
      new Promise((resolve) => {
        arrive = () =>
          resolve({
            ok: true,
            record: {
              translated: false,
              segments: [
                {
                  id: 'vi_5000',
                  startMs: 5_000,
                  endMs: 10_000,
                  text: 'câu thứ hai',
                },
              ],
            },
          });
      });
    Object.assign(env.player as object, {
      translationEnabled: true,
      translationSource: 'youtube',
    });
    await mount('watch');
    await advance(700);
    scrolled.length = 0;
    await act(async () => {
      arrive();
    });
    await advance(100);
    expect(blocks()).toContain('center');
    env.viTrack = async () => ({ ok: false, reason: 'fetch-failed' });
  });

  it('glides only to a neighbouring sentence', async () => {
    useLongList();
    adapter.media.playsAs = 1;
    adapter.media.time = 10_500;
    await mount('watch');
    await advance(700);
    scrolled.length = 0;
    // Seeked far on in one look, as YouTube's own bar does.
    adapter.media.time = 300_500;
    await advance(700);
    expect(rowBehaviors(60)).toEqual(['auto', 'auto']);
    scrolled.length = 0;
    adapter.media.time = 305_500;
    await advance(700);
    expect(rowBehaviors(61)).toEqual(['smooth', 'smooth']);
  });

  it('leaves the ad clock alone and jumps to the sentence after it', async () => {
    useLongList({ durationMs: 600_000 });
    await keepResume('seg_300000');
    Object.assign(adapter.media, { playsAs: 1, time: 0, duration: 15_000 });
    await mount('watch');
    for (let at = 0; at <= 15_000; at += 1_000) {
      adapter.media.time = at;
      await advance(1_000);
    }
    expect(scrolled).toEqual([]);
    expect(currentRow()).toBeNull();
    expect(await resume()).toBe('seg_300000');

    Object.assign(adapter.media, { time: 300_500, duration: 600_000 });
    await advance(700);
    expect(rowBehaviors(60)).toEqual(['auto', 'auto']);
    expect(currentRow()).toContain('row 60.');
    expect(await resume()).toBe('seg_300000');
  });

  it('is still entering until the video has been seen, paused too', async () => {
    useLongList({ durationMs: 600_000 });
    await keepResume('seg_300000');
    const emit = heard();
    // The first look reads 0; the resume seek lands afterwards.
    adapter.media.time = 0;
    await mount('watch');
    await advance(700);
    expect(await resume()).toBe('seg_300000');
    scrolled.length = 0;
    adapter.media.time = 300_500;
    await emit(2);
    await advance(700);
    expect(rowBehaviors(60)).toEqual(['auto', 'auto']);
  });

  it('does not take a clock without a length for the video', async () => {
    useLongList({ durationMs: 600_000 });
    await keepResume('seg_300000');
    Object.assign(adapter.media, { playsAs: 1, time: 0, duration: 0 });
    await mount('watch');
    await advance(700);
    expect(await resume()).toBe('seg_300000');
    Object.assign(adapter.media, { time: 10_500, duration: 600_000 });
    await advance(200);
    expect(await resume()).toBe('seg_10000');
  });

  it('jumps to the neighbour of a row the learner scrolled away from', async () => {
    useLongList();
    adapter.media.playsAs = 1;
    adapter.media.time = 10_500;
    await mount('watch');
    await advance(700);
    await touchList();
    scrolled.length = 0;
    await advance(2_000);
    adapter.media.time = 15_500;
    await advance(7_000);
    expect(rowBehaviors(3)).toEqual(['auto', 'auto']);
  });

  it('waits 8 s after a touch before following again', async () => {
    useLongList();
    adapter.media.playsAs = 1;
    adapter.media.time = 10_500;
    await mount('watch');
    await advance(700);
    await touchList();
    scrolled.length = 0;
    await advance(7_500);
    expect(scrolled).toEqual([]);
    await advance(600);
    // Nothing is known about where the learner left the list.
    expect(rowBehaviors(2)).toEqual(['auto']);
  });

  it('counts the 8 s from the end of the scroll', async () => {
    useLongList();
    adapter.media.playsAs = 1;
    adapter.media.time = 10_500;
    await mount('watch');
    await advance(700);
    await touchList();
    scrolled.length = 0;
    await advance(5_000);
    // The finger flicks, then lifts and the list glides for a while.
    await onList('touchmove');
    for (let step = 0; step < 20; step += 1) {
      await advance(100);
      await onList('scroll');
    }
    await advance(7_500);
    expect(scrolled).toEqual([]);
    await advance(600);
    expect(rowBehaviors(2)).toEqual(['auto']);
  });

  it('keeps waiting while a finger is still dragging', async () => {
    useLongList();
    adapter.media.playsAs = 1;
    adapter.media.time = 10_500;
    await mount('watch');
    await advance(700);
    await touchList();
    scrolled.length = 0;
    // Held for a while, then dragged, and not lifted since.
    await advance(5_000);
    await onList('touchmove');
    await onList('scroll');
    await advance(7_500);
    expect(scrolled).toEqual([]);
  });

  it('saves nothing on coming back until the video plays again', async () => {
    useLongList();
    adapter.media.playsAs = 1;
    adapter.media.time = 10_500;
    await mount('watch');
    await advance(700);
    await switchTo('practice');
    // Luyện went on to another sentence; Xem comes back paused, its clock
    // still where the last sample was left.
    await keepResume('seg_300000');
    Object.assign(adapter.media, { playsAs: 2, state: 2, time: 15_500 });
    await switchTo('watch');
    await advance(700);
    expect(await resume()).toBe('seg_300000');
  });

  it('is past entering once the video has left the row, even back on it', async () => {
    const emit = heard();
    await playOn();
    scrolled.length = 0;
    // Paused, and seeked back to the sentence Xem was entered on.
    Object.assign(adapter.media, { state: 2, time: 6_000 });
    await emit(2);
    await advance(700);
    expect(scrolled).toEqual([]);
  });

  it('does not wait for a scroll the learner had no hand in', async () => {
    useLongList();
    adapter.media.playsAs = 1;
    adapter.media.time = 10_500;
    await mount('watch');
    await advance(700);
    scrolled.length = 0;
    await onList('scroll');
    adapter.media.time = 15_500;
    await advance(700);
    expect(rowBehaviors(3)).toEqual(['smooth', 'smooth']);

    await touchList();
    scrolled.length = 0;
    await advance(5_000);
    // Much later: rows changing size, not the learner.
    await onList('scroll');
    await advance(3_500);
    expect(rowBehaviors(3)).toEqual(['auto', 'auto']);
  });

  it('forgets the wait when Xem is left', async () => {
    await mount('watch');
    await advance(700);
    await touchList();
    await switchTo('practice');
    scrolled.length = 0;
    await switchTo('watch');
    await advance(100);
    expect(blocks()).toEqual(['center']);
  });

  it('keeps the list scroll clear of the floating tab bar', async () => {
    await mount('watch');
    expect(
      document.querySelector('ol[aria-label="Transcript"]')?.className,
    ).toContain('scroll-pb-[var(--tab-bar-clearance)]');
  });

  it('stays put when auto-scroll is off', async () => {
    (env.player as { autoScroll: boolean }).autoScroll = false;
    await mount('watch');
    await advance(800);
    expect(rows()).toEqual([]);
  });
});

describe('the reward line of a check', () => {
  /** A game whose next check pays 25 XP. */
  const paying = () => {
    const stub = {
      enabled: true,
      profile: createDefaultDictationGameProfile(),
      play: createDefaultDictationGamePlay(),
      reward: null as unknown,
      scripture: null,
      armedSkill: null,
      onChecked: vi.fn((...args: unknown[]) => {
        game = {
          ...stub,
          reward: {
            sentence: args[4],
            xpDelta: 25,
            perfect: false,
            bossDefeated: false,
            battle: null,
            levelsGained: 0,
            ngoId: null,
            scriptureId: null,
            words: { right: 2, total: 2 },
            comboBefore: 0,
            streak: 0,
            card: null,
            skill: null,
          },
        };
      }),
    };
    return stub;
  };
  const type = async (text: string) => {
    const field = document.querySelector('textarea') as HTMLTextAreaElement;
    const set = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!;
    await act(async () => {
      set.call(field, text);
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const checkDictation = async () => {
    game = paying();
    await mount('dictation');
    await type('the first');
    await tap(textButton('Kiểm tra'));
    await renderPlayer();
    expect(container.textContent).toContain('+25 XP');
  };

  it('is not shown for a check that did not count', async () => {
    const counted = paying();
    counted.onChecked = vi.fn();
    await mount('dictation');
    await type('the first');
    // What an earlier check paid is still the game's last reward.
    game = {
      ...counted,
      reward: {
        xpDelta: 25,
        perfect: false,
        bossDefeated: false,
        battle: null,
        levelsGained: 0,
        ngoId: null,
        scriptureId: null,
        words: { right: 2, total: 2 },
        comboBefore: 0,
        streak: 0,
        card: null,
        skill: null,
      },
    };
    await renderPlayer();
    await tap(textButton('Kiểm tra'));
    await renderPlayer();
    expect(counted.onChecked).toHaveBeenCalled();
    expect(container.textContent).not.toContain('+25 XP');
  });

  it('goes away on a change of mode', async () => {
    await checkDictation();
    mode = 'practice';
    await renderPlayer();
    await advance(100);
    expect(container.textContent).not.toContain('+25 XP');
  });

  it('goes away on a change of sentence and does not come back', async () => {
    await checkDictation();
    await tap(textButton('Câu sau'));
    expect(container.textContent).not.toContain('+25 XP');
    await tap(textButton('Câu trước'));
    expect(container.textContent).not.toContain('+25 XP');
  });
});

/** A game that is on, with rage for a skill. */
const playing = () => ({
  ...noGame,
  enabled: true,
  profile: createDefaultDictationGameProfile(),
  play: { ...createDefaultDictationGamePlay(), rage: 100 },
  arm: vi.fn(),
  dismissScripture: vi.fn(),
});

describe('the battle panel in the Player', () => {
  const panel = () =>
    document.querySelector('[aria-label="Hành trình Tây Du Ký"]');
  const chips = () =>
    document.querySelectorAll('[aria-label="Chiêu"] button');
  const cardDialog = () =>
    document.querySelector('[data-testid="battle-card-dialog"]');

  it('folds while the answer field has focus and opens again after', async () => {
    game = playing();
    await mount('dictation');
    expect(chips()).toHaveLength(3);
    const field = document.querySelector('textarea')!;

    await act(async () => field.focus());
    expect(panel()).not.toBeNull();
    expect(chips()).toHaveLength(0);

    await act(async () => field.blur());
    await advance(200);
    expect(chips()).toHaveLength(3);
  });

  it('folds while a take records', async () => {
    game = playing();
    await mount('practice');

    await tap(button('Ghi âm bản của bạn'));
    await advance(300);
    expect(panel()).not.toBeNull();
    expect(chips()).toHaveLength(0);

    await tap(button('Dừng ghi âm bản nói'));
    await advance(300);
    expect(chips()).toHaveLength(3);
  });

  it('arms the tapped skill', async () => {
    const stub = playing();
    game = stub;
    await mount('dictation');

    await tap(chips()[0]);

    expect(stub.arm).toHaveBeenCalledWith('shield');
  });

  it('opens the card a check dropped, and back closes it', async () => {
    const stub = playing();
    game = {
      ...stub,
      onChecked: vi.fn((...args: unknown[]) => {
        game = {
          ...stub,
          reward: {
            sentence: args[4],
            xpDelta: 25,
            perfect: false,
            bossDefeated: false,
            battle: null,
            levelsGained: 0,
            ngoId: 'ngo-1',
            scriptureId: null,
            words: { right: 2, total: 2 },
            comboBefore: 0,
            streak: 0,
            card: { id: 'ngo-1', tier: 'rare', change: 'new' },
            skill: null,
          },
        };
      }),
    };
    await mount('dictation');
    const field = document.querySelector('textarea')!;
    const set = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!;
    await act(async () => {
      set.call(field, 'the first');
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await tap(textButton('Kiểm tra'));
    await renderPlayer();
    await advance(900);

    await tap(document.querySelector('[data-tier="rare"]'));
    expect(cardDialog()).not.toBeNull();

    await act(async () => {
      expect(runBackLayer()).toBe(true);
    });
    await advance(500);
    expect(cardDialog()).toBeNull();
  });

  it('shows what a Luyện check earned on its sentence', async () => {
    const stub = playing();
    game = {
      ...stub,
      onChecked: vi.fn((...args: unknown[]) => {
        game = {
          ...stub,
          reward: {
            sentence: args[4],
            xpDelta: 25,
            perfect: false,
            bossDefeated: false,
            battle: null,
            levelsGained: 0,
            ngoId: null,
            scriptureId: null,
            words: { right: 4, total: 4 },
            comboBefore: 0,
            streak: 0,
            card: null,
            skill: null,
          },
        };
      }),
    };
    await mount('practice');
    await recordTake();
    await advance(500);

    await tap(textButton('Kiểm tra'));
    await renderPlayer();
    await advance(900);

    expect(panel()!.textContent).toContain('+25 XP');
  });

  it('is gone with the game off, page and all', async () => {
    game = { ...playing(), enabled: false, scripture: 'chapter-1' };
    await mount('dictation');
    await advance(1_000);

    expect(panel()).toBeNull();
    expect(chips()).toHaveLength(0);
    expect(document.querySelector('[data-testid="battle-page"]')).toBeNull();
    expect(runBackLayer()).toBe(false);
  });
});

describe('the page of a fallen boss', () => {
  const page = () => document.querySelector('[data-testid="battle-page"]');
  const fallen = () => ({
    ...noGame,
    enabled: true,
    profile: createDefaultDictationGameProfile(),
    play: createDefaultDictationGamePlay(),
    arm: vi.fn(),
    dismissScripture: vi.fn(),
  });

  /** A check that brings a boss down on the sentence it is sent from. */
  const killing = (stub: ReturnType<typeof fallen>) => ({
    ...stub,
    onChecked: vi.fn((...args: unknown[]) => {
      game = {
        ...stub,
        scripture: 'chapter-1',
        reward: {
          xpDelta: 100,
          perfect: false,
          bossDefeated: true,
          battle: null,
          levelsGained: 0,
          ngoId: null,
          scriptureId: 'chapter-1',
          words: { right: 2, total: 2 },
          comboBefore: 0,
          streak: 0,
          card: null,
          skill: null,
          sentence: args[4],
        },
      };
    }),
  });
  const typeAnswer = async (text: string) => {
    const field = document.querySelector('textarea')!;
    const set = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!;
    await act(async () => {
      set.call(field, text);
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const checkDictation = async () => {
    await typeAnswer('the first');
    await tap(textButton('Kiểm tra'));
    await renderPlayer();
  };

  it('opens once the strike has played', async () => {
    game = killing(fallen());
    await mount('dictation');
    await checkDictation();
    expect(page()).toBeNull();
    // Android back during the strike is not spent on a page nobody has seen.
    expect(runBackLayer()).toBe(false);

    await advance(900);

    expect(page()).not.toBeNull();
  });

  it('opens at once when the learner leaves during the strike', async () => {
    const stub = fallen();
    game = killing(stub);
    await mount('dictation');
    await checkDictation();
    expect(page()).toBeNull();

    await tap(textButton('Câu sau'));

    expect(page()).not.toBeNull();
    expect(stub.dismissScripture).not.toHaveBeenCalled();
    await act(async () => {
      expect(runBackLayer()).toBe(true);
    });
    expect(stub.dismissScripture).toHaveBeenCalledTimes(1);
  });

  it('opens on Thử lại during the strike in Nghe chép, with no replay under it', async () => {
    game = killing(fallen());
    await mount('dictation');
    await checkDictation();
    expect(page()).toBeNull();
    adapter.play.mockClear();

    await tap(textButton('Thử lại'));
    await advance(900);

    expect(page()).not.toBeNull();
    expect(adapter.play).not.toHaveBeenCalled();
  });

  it('replays on Thử lại once the page has had its turn', async () => {
    const stub = fallen();
    game = killing(stub);
    await mount('dictation');
    await checkDictation();
    await advance(900);
    // Closed: the store takes the page down.
    game = { ...game, scripture: null };
    await renderPlayer();
    adapter.play.mockClear();

    await tap(textButton('Thử lại'));

    expect(adapter.play).toHaveBeenCalled();
  });

  it('opens on Thử lại during the strike in Luyện', async () => {
    game = killing(fallen());
    await mount('practice');
    await recordTake();
    await advance(500);
    await tap(textButton('Kiểm tra'));
    await renderPlayer();
    expect(page()).toBeNull();

    await tap(textButton('Thử lại'));

    expect(page()).not.toBeNull();
  });

  it('keeps a late page off a take being recorded', async () => {
    const stub = fallen();
    let land = () => {};
    game = {
      ...stub,
      onChecked: vi.fn((...args: unknown[]) => {
        const later = killing(stub);
        land = () => {
          game = later;
          later.onChecked(...args);
        };
      }),
    };
    await mount('practice');
    await recordTake();
    await advance(500);
    await tap(textButton('Kiểm tra'));
    await renderPlayer();
    await tap(textButton('Câu sau'));
    await tap(button('Ghi âm bản của bạn'));
    await advance(300);

    land();
    await renderPlayer();
    await advance(2_000);
    expect(page()).toBeNull();

    // Still on that sentence once the take stops: the page waits for it to be
    // checked or left.
    await tap(button('Dừng ghi âm bản nói'));
    await advance(100);
    expect(page()).toBeNull();

    await tap(textButton('Câu trước'));
    expect(page()).not.toBeNull();
  });

  it('waits for the next answer being typed when the save is late', async () => {
    const stub = fallen();
    let land = () => {};
    game = {
      ...stub,
      onChecked: vi.fn((...args: unknown[]) => {
        const later = killing(stub);
        land = () => {
          game = later;
          later.onChecked(...args);
        };
      }),
    };
    await mount('dictation');
    await checkDictation();
    await tap(textButton('Câu sau'));
    const field = document.querySelector('textarea')!;
    await act(async () => field.focus());
    await typeAnswer('the second');

    land();
    await renderPlayer();
    await advance(2_000);
    expect(page()).toBeNull();

    // Left for Luyện, which has no check of its own.
    mode = 'practice';
    await renderPlayer();
    await advance(50);
    expect(page()).not.toBeNull();
  });

  it('closes on Đóng', async () => {
    const stub = fallen();
    game = { ...stub, scripture: 'chapter-1' };
    await mount('dictation');

    await tap(
      [...page()!.querySelectorAll('button')].find(
        (node) => node.textContent === 'Đóng',
      ),
    );

    expect(stub.dismissScripture).toHaveBeenCalledTimes(1);
  });
});

describe('a video without sentences (§6.3)', () => {
  const NONE = 'Video này không có phụ đề tiếng Anh.';

  function without(captionGap: string) {
    const ready = env.player as { video: Record<string, unknown> };
    env.player = {
      ...ready,
      captionGap,
      resumePositionMs: 0,
      video: {
        ...ready.video,
        videoId,
        durationMs: 600_000,
        transcript: { segments: [] },
      },
    };
  }

  const alert = () => document.querySelector('main [role="alert"]');

  it('plays in Xem with one quiet line and no error card', async () => {
    without('no-captions');
    await mount('watch');

    expect(adapter.media.state).toBe(1);
    expect(container.textContent).toContain(NONE);
    expect(alert()).toBeNull();
    expect(textButton('Thử lại')).toBeUndefined();
  });

  it('says so while the player is still loading', async () => {
    without('no-captions');
    const ready = env.player as { video: unknown };
    env.player = {
      status: 'loading',
      opened: { video: ready.video, resumeIndex: 0, captionGap: 'no-captions' },
    };
    mode = 'watch';
    await renderPlayer();
    await advance(50);

    expect(container.textContent).toContain(NONE);
    expect(container.textContent).not.toContain('Đang tải phụ đề');
  });

  it('keeps the manual A/B range in Luyện', async () => {
    without('no-captions');
    await mount('practice');

    expect(alert()?.textContent).toContain('Video này không có phụ đề.');
    await tap(textButton('Luyện A/B thủ công'));
    expect(button('Đặt điểm bắt đầu tại thời điểm hiện tại')).toBeTruthy();
  });

  it('says Nghe chép needs captions', async () => {
    without('no-captions');
    await mount('dictation');

    expect(container.textContent).toContain(
      'Nghe chép cần phụ đề tiếng Anh. Video này không có.',
    );
    expect(textButton('Thử lại')).toBeUndefined();
  });

  it.each([
    ['no-captions', 'Video này không có phụ đề nên không tạo được bài.'],
    ['fetch-failed', 'Chưa tải được phụ đề nên chưa tạo được bài.'],
  ])('says in Mẫu câu why there is no lesson to make (%s)', async (gap, copy) => {
    videoId = 'dQw4w9WgXcQ';
    without(gap);
    await mount('phrases');

    expect(container.textContent).toContain(copy);
    expect(textButton('Tạo bài học')).toBeUndefined();
  });

  it.each([
    ['watch', 'Chưa tải được phụ đề.'],
    ['practice', 'Chưa tải được phụ đề.'],
    ['dictation', 'Nghe chép cần phụ đề. Chưa tải được phụ đề của video này.'],
  ] as const)('tells a failed request apart in %s, with another try', async (next, copy) => {
    without('fetch-failed');
    const load = vi.fn(async () => ({ ok: false, reason: 'fetch-failed' }));
    env.loadCaptions = load;
    await mount(next);

    expect(container.textContent).toContain(copy);
    expect(container.textContent).not.toContain('không có phụ đề');
    expect(container.textContent).not.toContain('Video này không có');
    await tap(textButton('Thử lại'));
    expect(load).toHaveBeenCalledOnce();
    expect(textButton('Thử lại')?.disabled).toBe(false);
  });

  it('keeps A/B beside the retry in Luyện', async () => {
    without('fetch-failed');
    await mount('practice');
    await tap(textButton('Luyện A/B thủ công'));
    expect(button('Đặt điểm bắt đầu tại thời điểm hiện tại')).toBeTruthy();
  });

  it('shows no sentence progress or speaking claims without sentences', async () => {
    without('no-captions');
    await mount('practice');
    expect(container.textContent).not.toContain('Đã luyện');
  });

  it('asks for no Vietnamese track of a video without captions', async () => {
    without('no-captions');
    (env.player as { translationEnabled: boolean }).translationEnabled = true;
    const viTrack = vi.fn(env.viTrack);
    env.viTrack = viTrack;
    await mount('watch');
    await advance(500);

    expect(viTrack).not.toHaveBeenCalled();
    env.viTrack = async () => ({ ok: false, reason: 'fetch-failed' });
  });

  it('puts no battle panel over a Nghe chép that cannot start', async () => {
    without('no-captions');
    game = {
      ...noGame,
      enabled: true,
      profile: createDefaultDictationGameProfile(),
      play: createDefaultDictationGamePlay(),
      onArm: vi.fn(),
    };
    await mount('dictation');

    expect(
      document.querySelector('[aria-label="Hành trình Tây Du Ký"]'),
    ).toBeNull();
  });

  it('does not promise the captions back during an ad', async () => {
    without('no-captions');
    adapter.media.duration = 15_000;
    await mount('watch');
    await advance(500);

    expect(container.textContent).toContain('Có thể đang quảng cáo.');
    expect(container.textContent).not.toContain('phụ đề tạm ẩn');
  });

  /** The retry's passing count: a change mounts the player anew. */
  const nonce = () => env.mountArgs[3];

  const arrive: typeof env.loadCaptions = async (id, deps) => {
    const video = {
      videoId: id,
      title: 'Talk',
      channel: 'Channel',
      durationMs: 600_000,
      thumbnailUrl: '',
      transcript: {
        segments,
        track: 'asr',
        format: 'srv3',
        lang: 'en',
        fetchedAt: 1,
        parserVersion: 1,
      },
    };
    await deps.putVideo?.(video);
    return { ok: true, video, cached: false };
  };

  /** Captions that arrive when the test says so. */
  function heldCaptions() {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    env.loadCaptions = async (id, deps) => {
      await gate;
      return arrive(id, deps);
    };
    return async () => {
      await act(async () => release());
      await advance(100);
    };
  }

  async function show(next: PracticeMode) {
    mode = next;
    await renderPlayer();
    await advance(50);
  }

  async function startedRetry() {
    videoId = 'abc123XYZ-_';
    without('fetch-failed');
    await keep('fetch-failed');
    await mount('practice');
  }

  it('keeps the player when the retry only learns a new reason', async () => {
    videoId = 'abc123XYZ-_';
    without('fetch-failed');
    await keep('fetch-failed');
    env.loadCaptions = async () => ({
      ok: false,
      reason: 'no-captions',
      video: {
        videoId,
        title: 'Talk',
        channel: 'Channel',
        durationMs: 600_000,
        thumbnailUrl: '',
      },
    });
    await mount('watch');
    const before = nonce();

    await tap(textButton('Thử lại'));

    expect(nonce()).toBe(before);
    expect(container.textContent).toContain(NONE);
    expect(textButton('Thử lại')).toBeUndefined();
  });

  it('moves to the sentence being watched when a retry brings captions', async () => {
    videoId = 'abc123XYZ-_';
    without('fetch-failed');
    await keep('fetch-failed');
    env.loadCaptions = arrive;
    await mount('watch');
    adapter.media.time = 9_000;
    const before = nonce();

    await tap(textButton('Thử lại'));

    expect((await storage.getProgress(videoId))?.activeSegmentId).toBe(
      'seg_5000',
    );
    expect(nonce()).not.toBe(before);
  });

  it('drops a retry still waiting when the A/B panel opens', async () => {
    await startedRetry();
    const release = heldCaptions();
    const before = nonce();

    await tap(textButton('Thử lại'));
    await tap(textButton('Luyện A/B thủ công'));
    await release();

    expect(nonce()).toBe(before);
    expect(await storage.getVideo(videoId)).toBeNull();
    expect(button('Đặt điểm bắt đầu tại thời điểm hiện tại')).toBeTruthy();
  });

  /** An A/B range in training, and a retry pressed from Xem. */
  async function retryBehindTraining() {
    await startedRetry();
    await tap(textButton('Luyện A/B thủ công'));
    await tap(button('Luyện đoạn A/B vừa đặt'));
    const release = heldCaptions();
    await show('watch');
    await tap(textButton('Thử lại'));
    await show('practice');
    return release;
  }

  it('drops a retry still waiting when a recording starts', async () => {
    const release = await retryBehindTraining();
    const before = nonce();

    await tap(button('Ghi âm bản của bạn'));
    await release();

    expect(nonce()).toBe(before);
    expect(await storage.getVideo(videoId)).toBeNull();
    expect(button('Dừng ghi âm bản nói')).toBeTruthy();
  });

  it('holds captions that arrive over an A/B range until it is left', async () => {
    const release = await retryBehindTraining();
    const before = nonce();

    await release();

    expect(await storage.getVideo(videoId)).not.toBeNull();
    expect(nonce()).toBe(before);
    expect(button('Ghi âm bản của bạn')).toBeTruthy();

    await show('watch');
    expect(nonce()).not.toBe(before);
  });

  it('takes in captions while an opened A/B panel is off screen', async () => {
    await startedRetry();
    await tap(textButton('Luyện A/B thủ công'));
    env.loadCaptions = arrive;
    await show('watch');
    const before = nonce();

    await tap(textButton('Thử lại'));

    expect(nonce()).not.toBe(before);
  });

  it('takes held captions up once a take and its range are left', async () => {
    const release = await retryBehindTraining();
    const before = nonce();
    await release();
    await tap(button('Ghi âm bản của bạn'));
    expect(nonce()).toBe(before);

    await show('watch');

    expect(nonce()).not.toBe(before);
  });

  it('saves the minute watched, and the seek target is left alone', async () => {
    videoId = 'abc123XYZ-_';
    without('no-captions');
    await keep('no-captions');
    const listeners = new Set<(state: number) => void>();
    adapter.onStateChange = ((cb: (state: number) => void) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    }) as unknown as typeof adapter.onStateChange;
    await mount('watch');

    adapter.media.time = 42_000;
    adapter.media.state = 2;
    await act(async () => {
      for (const cb of [...listeners]) cb(2);
    });
    await advance(100);

    expect((await kept())?.positionMs).toBe(42_000);
    expect(adapter.seekTo).not.toHaveBeenCalled();
  });

  async function keep(captionGap: 'no-captions' | 'fetch-failed') {
    await putWatchOnly(env.area as StorageAreaLike, {
      videoId,
      title: 'Talk',
      channel: 'Channel',
      durationMs: 600_000,
      thumbnailUrl: '',
      captionGap,
      lastOpenedAt: 1,
      checkedAt: 1,
    });
  }

  const kept = () => getWatchOnly(env.area as StorageAreaLike, videoId);
});

describe('a playlist retried from the Player', () => {
  const changed = vi.fn();
  let answer: (found: unknown) => void;

  beforeEach(() => {
    changed.mockReset();
    playlist.reload = () =>
      new Promise((resolve) => {
        answer = resolve;
      });
    notice = (slot: { hold: boolean; refocus: () => void }) =>
      createElement(PlaylistNoticeBar, {
        kind: 'failed',
        playlistId: 'PL_daily_english',
        videoId,
        onChange: changed,
        ...slot,
      });
  });

  const listed = { notice: null, title: 'Daily English', row: 2 };

  async function found(reply: unknown = listed) {
    await act(async () => answer(reply));
    await advance(100);
  }

  it('changes nothing under a learner who is typing', async () => {
    await mount('dictation');
    await tap(textButton('Thử lại'));
    const field = document.querySelector('textarea')!;
    await act(async () => field.focus());

    await found();
    expect(changed).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(field);

    await act(async () => field.blur());
    await advance(600);
    expect(changed).toHaveBeenCalledExactlyOnceWith(listed);
  });

  it('waits for a take to end, so the stop button stays put', async () => {
    await mount('practice');
    await tap(textButton('Thử lại'));
    await tap(button('Ghi âm bản của bạn'));
    await advance(300);

    await found();
    expect(changed).not.toHaveBeenCalled();

    await tap(button('Dừng ghi âm bản nói'));
    await advance(600);
    expect(changed).toHaveBeenCalledExactlyOnceWith(listed);
  });

  it('hands the focus to the video title when the line goes', async () => {
    await mount('watch');
    const retry = textButton('Thử lại')!;
    await act(async () => retry.focus());
    await tap(retry);

    await found();

    expect(changed).toHaveBeenCalledExactlyOnceWith(listed);
    expect(document.activeElement).toBe(document.querySelector('h1'));
  });

  it('keeps the focus on the line when only the button goes', async () => {
    await mount('watch');
    const retry = textButton('Thử lại')!;
    await act(async () => retry.focus());
    await tap(retry);

    await found({ notice: 'missing' });

    expect(document.activeElement?.textContent).toBe('Chưa tải được playlist.');
  });
});

describe('the Mẫu câu mode in the Player', () => {
  const cards = () => ({
    dictation: textButton('Kiểm tra'),
    transcript: document.querySelector('ol[aria-label="Transcript"]'),
  });

  it('opens with the video stopped and no other mode\u2019s card', async () => {
    adapter.media.state = 1;
    await mount('phrases');

    expect(adapter.media.state).toBe(2);
    expect(cards().dictation).toBeUndefined();
    expect(cards().transcript).toBeNull();
  });

  it('stops a playing video when the learner switches from Xem', async () => {
    await mount('watch');
    adapter.media.state = 1;
    adapter.seekTo.mockClear();

    mode = 'phrases';
    await renderPlayer();
    await advance(50);

    expect(adapter.media.state).toBe(2);
    expect(adapter.seekTo).not.toHaveBeenCalled();
  });

  it.each(['practice', 'dictation'] as const)(
    'ends the pass that %s is playing',
    async (from) => {
      await mount(from);
      await tap(
        from === 'practice'
          ? button('Nghe mẫu một lượt')
          : textButton('Nghe câu'),
      );
      await advance(200);
      expect(adapter.media.state).toBe(1);

      mode = 'phrases';
      await renderPlayer();
      await advance(50);

      expect(adapter.media.state).toBe(2);
    },
  );
});

describe('Mẫu câu', () => {
  const VIDEO = 'aaaaaaaaaaa';
  const place = (at: number) => {
    const { id, startMs, endMs } = segments[at]!;
    return { segmentId: id, startMs, endMs };
  };
  const lesson = {
    model: 'Google Gemini · Gemini 3.8 Flash',
    phrases: [
      { en: 'the second one', vi: 'nghĩa', use: 'khi nói', ...place(1) },
      { en: 'and a third one', vi: 'nghĩa', use: 'khi nói', ...place(2) },
    ],
    grammar: [],
    nextPart: 0,
    dryParts: 0,
  };

  const asVideo = (id: string, patch: Record<string, unknown> = {}) => {
    const player = env.player as { video: Record<string, unknown> };
    videoId = id;
    env.player = {
      ...player,
      video: { ...player.video, videoId: id, ...patch },
    };
  };
  const card = (english: string) =>
    [...document.querySelectorAll('article')].find((node) =>
      node.textContent!.toLowerCase().includes(english),
    )!;
  const inCard = (english: string, name: RegExp) =>
    [...card(english).querySelectorAll('button')].find((node) =>
      name.test(node.textContent!.trim()),
    )!;
  const playingCards = () =>
    [...document.querySelectorAll('article button')].filter((node) =>
      node.textContent!.startsWith('Dừng'),
    );
  const signal = () =>
    (env.complete.mock.calls.at(-1)![1] as { signal: AbortSignal }).signal;

  beforeEach(async () => {
    asVideo(VIDEO);
    await storage.setAiKey('gemini', 'k');
  });

  async function withLesson() {
    await storage.putLesson(VIDEO, lesson);
    await mount('phrases');
    await advance(100);
    adapter.play.mockClear();
    adapter.seekTo.mockClear();
  }

  it('pauses the video where it is and asks for nothing', async () => {
    adapter.media.state = 1;
    adapter.media.time = 3_000;

    await mount('phrases');

    expect(adapter.media.state).toBe(2);
    expect(adapter.seekTo).not.toHaveBeenCalled();
    expect(env.complete).not.toHaveBeenCalled();
    expect(textButton('Tạo bài học')).toBeTruthy();
  });

  it('plays one pass of a sentence at the Luyện speed, then stops', async () => {
    await withLesson();

    await tap(inCard('the second one', /^Nghe/));
    expect(adapter.media.state).toBe(1);
    expect(adapter.setRate).toHaveBeenLastCalledWith(1);
    expect(adapter.seekTo.mock.calls[0]![0]).toBeGreaterThan(4_000);
    expect(playingCards()).toHaveLength(1);
    adapter.media.time = 5_100;
    await advance(200);
    // Past the end and its tail.
    adapter.media.time = 10_300;
    await advance(200);

    expect(adapter.media.state).toBe(2);
    expect(playingCards()).toHaveLength(0);
  });

  it('stops on the second tap, and plays one sentence at a time', async () => {
    await withLesson();

    await tap(inCard('the second one', /^Nghe/));
    await tap(inCard('third', /^Nghe/));
    expect(playingCards()).toEqual([inCard('third', /^Dừng/)]);
    await tap(inCard('third', /^Dừng/));

    expect(adapter.media.state).toBe(2);
    expect(playingCards()).toHaveLength(0);
  });

  it('stops in the background, with Phát nền on too', async () => {
    env.player = { ...(env.player as object), backgroundAudio: true };
    await withLesson();
    await tap(inCard('the second one', /^Nghe/));

    await background();

    expect(adapter.media.state).toBe(2);
    expect(playingCards()).toHaveLength(0);
  });

  it.each(['watch', 'practice', 'dictation'] as const)(
    'stops its sentence on the way to %s',
    async (next) => {
      await withLesson();
      await tap(inCard('the second one', /^Nghe/));

      mode = next;
      await renderPlayer();
      await advance(100);

      expect(adapter.media.state).toBe(2);
    },
  );

  it('says when an ad or a jump cut the sentence, as Luyện does', async () => {
    await withLesson();
    await tap(inCard('the second one', /^Nghe/));
    adapter.media.time = 5_100;
    await advance(200);

    adapter.media.time = 100_000;
    await advance(200);

    expect(textButton('Tiếp tục câu')).toBeTruthy();
    expect(adapter.media.state).toBe(2);
  });

  it('takes Luyện nói to that sentence, silent and not recording', async () => {
    await withLesson();

    await tap(inCard('third', /^Luyện nói/));
    expect(env.onModeChange).toHaveBeenCalledWith('practice');
    mode = 'practice';
    await renderPlayer();
    await advance(200);

    expect(
      document.querySelector('[data-lookup-scope]')!.textContent,
    ).toContain('and a third one');
    expect(button('Ghi âm bản của bạn')).toBeTruthy();
    expect(adapter.play).not.toHaveBeenCalled();
    expect(adapter.media.state).toBe(2);
  });

  it('keeps a request across tabs and the background', async () => {
    await mount('phrases');
    await tap(textButton('Tạo bài học'));

    await background();
    mode = 'watch';
    await renderPlayer();
    await advance(100);

    expect(signal().aborted).toBe(false);
  });

  it('drops the request of a video that was changed away', async () => {
    await mount('phrases');
    await tap(textButton('Tạo bài học'));

    asVideo('bbbbbbbbbbb');
    await renderPlayer();
    await advance(100);

    expect(signal().aborted).toBe(true);
    expect(env.complete).toHaveBeenCalledTimes(1);
    expect(textButton('Tạo bài học')).toBeTruthy();
  });

  it('drops the request when the Player is left', async () => {
    await mount('phrases');
    await tap(textButton('Tạo bài học'));

    await act(async () => root?.unmount());
    root = null;

    expect(signal().aborted).toBe(true);
  });

  it('looks up a word of an English line, pausing its sentence', async () => {
    await withLesson();
    await tap(inCard('the second one', /^Nghe/));
    const line = card('the second one').querySelector('[data-lookup-text]')!;
    const range = document.createRange();
    range.setStart(line.firstChild!, 4);
    range.setEnd(line.firstChild!, 10);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);

    await act(async () => {
      document.dispatchEvent(new Event('selectionchange'));
    });
    await advance(500);

    expect(
      document.querySelector<HTMLInputElement>('[role="dialog"] input')?.value,
    ).toBe('second');
    expect(adapter.media.state).toBe(2);
  });

  it('copies a sentence, capital first', async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: { writeText },
    });
    await withLesson();

    await tap(inCard('the second one', /^Chép/));

    expect(writeText).toHaveBeenCalledWith('The second one');
  });

  it('leads to its settings while no AI is set up', async () => {
    await storage.setAiKey('gemini', null);
    await mount('phrases');

    await tap(textButton('Cài AI cho Mẫu câu'));

    expect(env.onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it('offers only the prompt for a video without captions', async () => {
    asVideo(VIDEO, { transcript: { segments: [] } });

    await mount('phrases');

    expect(textButton('Chép prompt cho AI khác')).toBeTruthy();
    expect(textButton('Tạo bài học')).toBeUndefined();
    expect(textButton('Cài AI cho Mẫu câu')).toBeUndefined();
  });

  it('closes its removal question on Android back', async () => {
    await withLesson();
    await tap(textButton('Xoá bài học'));
    expect(document.querySelector('[role="alertdialog"]')).not.toBeNull();

    await act(async () => {
      runBackLayer();
    });
    await advance(100);

    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    expect(env.onBack).not.toHaveBeenCalled();
    expect(card('the second one')).toBeTruthy();
  });
});
