// @vitest-environment happy-dom
/**
 * The page strip matches translated lines by the sentence's cell of the
 * timeline, not its playback range: a line said after the sentence ends and
 * before the next one starts still belongs to it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { pickPageSubtitleSettings } from '@/lib/page-subtitle';
import { DEFAULT_SETTINGS } from '@/lib/storage';

const strip = vi.hoisted(() => ({
  props: null as { text: string; translation: string | null } | null,
}));

vi.mock('@/features/page-subtitle/components/PageSubtitleBar', () => ({
  PageSubtitleBar: (props: { text: string; translation: string | null }) => {
    strip.props = props;
    return null;
  },
}));

vi.mock('wxt/utils/content-script-ui/shadow-root', () => ({
  createShadowRootUi: async (
    _ctx: unknown,
    options: {
      onMount: (
        container: HTMLElement,
        shadow: ShadowRoot,
        host: HTMLElement,
      ) => unknown;
      onRemove: (mounted: unknown) => void;
    },
  ) => {
    const host = document.createElement('div');
    const container = document.createElement('div');
    let mounted: unknown;
    const ui = {
      shadowHost: host,
      mounted: undefined as unknown,
      mount() {
        document.body.append(host);
        mounted = options.onMount(
          container,
          host.attachShadow({ mode: 'open' }),
          host,
        );
        ui.mounted = mounted;
      },
      remove() {
        options.onRemove(mounted);
        host.remove();
      },
    };
    return ui;
  },
}));

const line = (id: string, startMs: number, endMs: number, text: string) => ({
  id,
  startMs,
  endMs,
  text,
});

const english = [
  line('a', 0, 2_000, 'first sentence'),
  line('b', 6_000, 8_000, 'second sentence'),
];
/** Said in the gap after the first sentence ends. */
const vietnamese = [line('v', 3_000, 4_000, 'câu thứ nhất')];

let invalidate: (() => void) | null = null;

beforeEach(() => {
  vi.useFakeTimers();
  strip.props = null;
  (window as unknown as { happyDOM: { setURL: (url: string) => void } })
    .happyDOM.setURL('https://www.youtube.com/watch?v=abcdefghijk');
  document.body.innerHTML =
    '<div id="movie_player"><video></video></div><div id="below"></div>';
  const video = document.querySelector('video') as HTMLVideoElement;
  Object.defineProperty(video, 'currentTime', { value: 1, writable: true });
  vi.stubGlobal('defineContentScript', (definition: unknown) => definition);
  vi.stubGlobal('chrome', {
    runtime: {
      onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
      sendMessage: vi.fn(async (message: unknown) => {
        const request = message as { type?: string; translateTo?: string };
        if (request.type === 'PAGE_SUBTITLE_TRANSCRIPT') {
          const vi_ = request.translateTo === 'vi';
          return {
            ok: true,
            result: {
              ok: true,
              videoId: 'abcdefghijk',
              lang: vi_ ? 'vi' : 'en',
              translated: false,
              segments: vi_ ? vietnamese : english,
            },
          };
        }
        return {
          ok: true,
          settings: pickPageSubtitleSettings({
            ...DEFAULT_SETTINGS,
            translationEnabled: true,
            translationSource: 'youtube',
          }),
        };
      }),
    },
  });
});

afterEach(() => {
  invalidate?.();
  invalidate = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('page subtitle translation', () => {
  it('takes the line said between this sentence and the next', async () => {
    const script = (await import('@/entrypoints/page-subtitle.content'))
      .default as unknown as {
      main: (ctx: { onInvalidated: (cb: () => void) => void }) => Promise<void>;
    };
    await script.main({
      onInvalidated: (cb) => {
        invalidate = cb;
      },
    });
    await vi.advanceTimersByTimeAsync(2_000);

    expect(strip.props?.text).toBe('first sentence');
    expect(strip.props?.translation).toBe('câu thứ nhất');
  });
});
