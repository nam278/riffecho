// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://www.youtube.com/watch?v=vidvidvid01" }
/** Mẫu câu in the real panel and content script, with a fake AI client. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AiCompleteInput, AiCompletion } from '@/lib/ai';

import { installMedia } from './support/media-fakes';
import {
  startExtension,
  storedIndex,
  VIDEO_ID,
  type Extension,
  type ExtensionOptions,
} from './support/panel-harness';

const mocks = vi.hoisted(() => ({ complete: vi.fn(), info: vi.fn() }));
vi.mock('sonner', async (original) => {
  const sonner = await original<typeof import('sonner')>();
  return { ...sonner, toast: { ...sonner.toast, info: mocks.info } };
});
vi.mock('@/lib/ai', async (original) => ({
  ...(await original<typeof import('@/lib/ai')>()),
  complete: mocks.complete,
}));

const LESSON_KEY = `lesson:${VIDEO_ID}`;
const reply = (...phrases: string[]): AiCompletion => ({
  text: JSON.stringify({
    phrases: phrases.map((en) => ({ en, vi: 'nghĩa', use: 'khi nói' })),
    grammar: [],
  }),
  model: 'm',
  usage: null,
});
const PLACE = { segmentId: 'seg_5000', startMs: 5000, endMs: 5700 };
const record = (...phrases: string[]) => ({
  version: 1,
  openedAt: 1,
  model: 'Google Gemini · Gemini 3.8 Flash',
  phrases: phrases.map((en) => ({ en, vi: 'nghĩa', use: 'khi nói', ...PLACE })),
  grammar: [],
  nextPart: 0,
  dryParts: 0,
});

let ext: Extension;

beforeEach(() => {
  installMedia();
  mocks.complete.mockReset();
  mocks.info.mockReset();
  mocks.complete.mockResolvedValue(reply('brave new world'));
});

afterEach(async () => {
  await ext.dispose();
  vi.restoreAllMocks();
});

async function open(options: ExtensionOptions = {}) {
  ext = await startExtension({
    stored: { 'ai:key:gemini': 'k' },
    ...options,
  });
  await ext.wait(1500);
}
const lesson = () => ext.panel().lesson;
const enter = async () => {
  await ext.run(() => ext.panel().handleModeChange('phrases'));
  await ext.wait(200);
};
const go = async (mode: 'watch' | 'practice' | 'dictation') => {
  await ext.run(() => ext.panel().handleModeChange(mode));
  await ext.wait(200);
};
const make = async () => {
  await ext.run(() => lesson().actions.create());
  await ext.wait(200);
};
const tap = async (key = 'a', place = PLACE) => {
  await ext.run(() => lesson().togglePlay(key, place));
  await ext.wait(50);
};
const sent = (type: string) =>
  ext.commands.filter((command) => command.type === type);
/** A request that waits until the test answers it. */
function held() {
  let answer = (_: AiCompletion) => {};
  mocks.complete.mockImplementation(
    () => new Promise<AiCompletion>((resolve) => (answer = resolve)),
  );
  return {
    answer: async (completion: AiCompletion) => {
      await ext.run(() => answer(completion));
      await ext.wait(100);
    },
    signal: () =>
      (mocks.complete.mock.calls.at(-1)![1] as AiCompleteInput).signal!,
  };
}

describe('entering Mẫu câu', () => {
  it('pauses the video where it is and asks for nothing', async () => {
    await open();
    await ext.run(() => ext.video.play());
    await ext.wait(1000);
    const at = ext.clock.now();

    await enter();

    expect(ext.clock.paused).toBe(true);
    expect(ext.clock.now() - at).toBeLessThan(0.5);
    expect(sent('SEEK_TO')).toEqual([]);
    expect(sent('PLAY_RIFF')).toEqual([]);
    expect(mocks.complete).not.toHaveBeenCalled();
    expect(lesson().state).toMatchObject({ status: 'idle', lesson: null });
    expect(lesson().setup).toEqual({
      configured: true,
      providerLabel: 'Google Gemini',
    });
    expect(ext.panel().showTranslationStatus).toBe(false);
  });

  it('knows that no AI is set up without its key', async () => {
    await open({ stored: {} });
    await enter();

    expect(lesson().setup?.configured).toBe(false);
  });

  it('copies a prompt of this video without asking the AI', async () => {
    await open();
    await enter();

    const prompt = lesson().copyPrompt();

    expect(prompt).toContain(`title of ${VIDEO_ID}`);
    expect(prompt).toContain('Hello brave new world');
    expect(mocks.complete).not.toHaveBeenCalled();
  });

  it('shows the stored lesson without asking', async () => {
    await open({
      stored: { 'ai:key:gemini': 'k', [LESSON_KEY]: record('new world') },
    });
    await enter();

    expect(lesson().state.lesson?.phrases[0]?.en).toBe('new world');
    expect(mocks.complete).not.toHaveBeenCalled();
  });
});

describe('a request', () => {
  it('sends the video and stores the lesson', async () => {
    await open();
    await enter();

    await make();

    const input = mocks.complete.mock.calls[0]![1] as AiCompleteInput;
    expect(input.messages[1]!.content).toContain(`title of ${VIDEO_ID}`);
    expect(input.model.id).toBe('gemini-3.5-flash-lite');
    expect(lesson().state.lesson?.phrases[0]).toMatchObject(PLACE);
    expect(ext.stored[LESSON_KEY]).toBeDefined();
  });

  it('keeps running across the other tabs', async () => {
    await open();
    await enter();
    const request = held();
    await make();

    await go('watch');
    await go('practice');
    await go('dictation');
    expect(request.signal().aborted).toBe(false);
    await request.answer(reply('brave new world'));
    await enter();

    expect(lesson().state.status).toBe('ready');
  });

  it('keeps running while another browser tab is in front', async () => {
    await open();
    await enter();
    const request = held();
    await make();

    await ext.showTab({ id: 2, url: 'https://example.com/' });
    expect(ext.panel().away).toBe(true);
    expect(request.signal().aborted).toBe(false);
    await request.answer(reply('brave new world'));
    await ext.showTab({
      id: 1,
      url: `https://www.youtube.com/watch?v=${VIDEO_ID}`,
    });

    expect(lesson().state.status).toBe('ready');
  });

  it('is aborted by another video, even from another tab of the panel', async () => {
    await open();
    await enter();
    const request = held();
    await make();
    await go('watch');

    await ext.navigate('/watch?v=nextvideo02');
    await ext.wait(1500);

    expect(request.signal().aborted).toBe(true);
    expect(lesson().state.lesson).toBeNull();
  });

  it('is aborted when the panel closes', async () => {
    await open();
    await enter();
    const request = held();
    await make();

    await ext.dispose();

    expect(request.signal().aborted).toBe(true);
  });
});

describe('the same lesson in two windows', () => {
  it('follows what another window stores and removes', async () => {
    await open();
    await enter();
    await make();

    await ext.writeElsewhere(
      LESSON_KEY,
      record('brave new world', 'new world'),
    );
    expect(lesson().state.lesson?.phrases.map((p) => p.en)).toEqual([
      'brave new world',
      'new world',
    ]);

    await ext.writeElsewhere(LESSON_KEY);
    expect(lesson().state).toMatchObject({ status: 'idle', lesson: null });
  });
});

describe('Nghe', () => {
  async function ready() {
    await open();
    await ext.run(() => ext.panel().session.setRate(0.75));
    await enter();
    await make();
  }

  it('plays one pass of the sentence at the Luyện speed', async () => {
    await ready();

    await tap();
    expect(lesson().playingKey).toBe('a');
    expect(ext.clock.paused).toBe(false);
    expect(ext.clock.rate).toBe(0.75);
    await ext.wait(3000);

    expect(ext.clock.paused).toBe(true);
    // One pass, then back to the start of the sentence.
    expect(ext.clock.now()).toBeCloseTo(5, 1);
    expect(lesson().playingKey).toBeNull();
    expect(sent('PLAY_RIFF')).toMatchObject([
      { startMs: 5000, endMs: 5700, rate: 0.75, repeats: 1, gapMs: 0 },
    ]);
  });

  it('stops on the same tap, and plays one sentence at a time', async () => {
    await ready();

    await tap('a');
    await tap('b', { segmentId: 'seg_9000', startMs: 9000, endMs: 9700 });
    expect(lesson().playingKey).toBe('b');
    await tap('b', { segmentId: 'seg_9000', startMs: 9000, endMs: 9700 });

    expect(lesson().playingKey).toBeNull();
    expect(ext.clock.paused).toBe(true);
  });

  it('keeps the Dừng of a card tapped as another one’s pass ends', async () => {
    await ready();
    await tap('a');
    await ext.wait(500);

    await ext.run(() => {
      lesson().togglePlay('b', {
        segmentId: 'seg_9000',
        startMs: 9000,
        endMs: 9700,
      });
      // The end of the pass of `a` arrives before the answer for `b`.
      ext.store.getState().applyLoopEvent({
        type: 'LOOP_PHASE',
        phase: 'done',
        repeatIndex: 1,
        repeats: 1,
      });
    });
    await ext.wait(100);

    expect(lesson().playingKey).toBe('b');
  });

  it('plays where the words are now said, whatever the stored time', async () => {
    await ready();

    await tap('a', {
      en: 'brave new world',
      segmentId: 'seg_1000',
      startMs: 1000,
      endMs: 1700,
    } as typeof PLACE);

    expect(sent('PLAY_RIFF')).toMatchObject([{ startMs: 5000, endMs: 5700 }]);
  });

  it('says of an ad what Luyện says, not Xem', async () => {
    await ready();
    await tap();

    await ext.run(() => ext.player.classList.add('ad-showing'));
    await ext.wait(3000);

    expect(mocks.info).toHaveBeenCalledWith(
      'Đang quảng cáo — loop sẽ tạm dừng.',
    );
    expect(mocks.info).not.toHaveBeenCalledWith(
      'Đang quảng cáo — video tiếp tục sau quảng cáo.',
    );
  });

  it('writes no progress and counts no game', async () => {
    await ready();
    // The open stamp lands a moment after the load, later on a busy machine.
    for (let turn = 0; turn < 20; turn += 1) {
      if (ext.stored[`progress:${VIDEO_ID}`] !== undefined) break;
      await ext.wait(200);
    }
    const before = JSON.stringify(ext.stored[`progress:${VIDEO_ID}`]);
    expect(before).toBeDefined();

    await tap();
    await ext.wait(3000);

    expect(JSON.stringify(ext.stored[`progress:${VIDEO_ID}`])).toBe(before);
    expect(ext.stored['game:dictation']).toBeUndefined();
  });

  it('stops when the panel is hidden', async () => {
    await ready();
    await tap();
    const stops = sent('STOP').length;

    await ext.hidePanel();

    expect(sent('STOP').length).toBeGreaterThan(stops);
    expect(ext.clock.paused).toBe(true);
    expect(lesson().playingKey).toBeNull();
  });

  it('waits out an ad, then plays the sentence again', async () => {
    await ready();
    await tap();

    await ext.run(() => ext.player.classList.add('ad-showing'));
    // Long enough for a poll of a paused video to see the ad.
    await ext.wait(3000);
    expect(lesson().playingKey).toBeNull();
    expect(lesson().playDisabled).toBe(true);
    await ext.run(() => ext.player.classList.remove('ad-showing'));
    await ext.wait(300);

    expect(lesson().playingKey).toBe('a');
  });

  it.each([
    ['before the poll sees the ad', 100],
    ['after the poll saw it', 3000],
  ])(
    'withdraws the pass an ad holds back once the panel is hidden, %s',
    async (_when, waitMs) => {
      await ready();
      await tap();
      await ext.run(() => ext.player.classList.add('ad-showing'));
      await ext.wait(waitMs);

      await ext.hidePanel();
      await ext.run(() => ext.player.classList.remove('ad-showing'));
      await ext.wait(1800);

      expect(ext.clock.paused).toBe(true);
      expect(lesson().playingKey).toBeNull();
    },
  );

  it('sends no STOP for a pass that ended, hidden or not', async () => {
    await ready();
    await tap();
    await ext.wait(3000);
    const stops = sent('STOP').length;

    await ext.hidePanel();

    expect(sent('STOP')).toHaveLength(stops);
  });

  it.each(['watch', 'practice'] as const)(
    'is stopped by leaving for %s',
    async (mode) => {
      await ready();
      await tap();

      await go(mode);

      // The pass alone would still be running.
      expect(ext.clock.paused).toBe(true);
    },
  );
});

describe('Luyện nói', () => {
  it('opens the sentence that says the words now', async () => {
    await open({
      stored: {
        'ai:key:gemini': 'k',
        riff: storedIndex({ practiceMode: 'phrases' }),
      },
    });
    await ext.wait(500);

    await ext.run(() =>
      lesson().practise({
        en: 'third sentence',
        segmentId: 'seg_5000',
        startMs: 5000,
        endMs: 5700,
      } as typeof PLACE),
    );
    await ext.wait(500);

    expect(ext.panel().view.activeSegmentId).toBe('seg_9000');
  });

  it('opens that sentence in Luyện without playing or recording', async () => {
    await open({
      stored: {
        'ai:key:gemini': 'k',
        riff: storedIndex({ practiceMode: 'phrases' }),
        [LESSON_KEY]: record('brave new world'),
      },
    });
    await ext.wait(500);

    await ext.run(() => lesson().practise(PLACE));
    await ext.wait(500);

    expect(ext.panel().mode).toBe('practice');
    expect(ext.panel().view.activeSegmentId).toBe('seg_5000');
    expect(sent('PLAY_RIFF')).toEqual([]);
    expect(ext.panel().recorder.stage).toBe('idle');
    expect(ext.clock.paused).toBe(true);
  });
});
