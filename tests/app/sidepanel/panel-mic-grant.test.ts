// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://www.youtube.com/watch?v=vidvidvid01" }
/**
 * The first take asks for the microphone in a tab of its own. Whatever Chrome
 * shows after that tab closes, nothing records while the learner is away or
 * the panel is hidden.
 */
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FakeRecognition, installMedia, microphone } from './support/media-fakes';
import {
  setVisibility,
  startExtension,
  storedIndex,
  type Extension,
} from './support/panel-harness';

const ELSEWHERE = { id: 7, url: 'https://docs.example.com/' };
const DEVICE = (): { index?: object } => ({});
const GEMINI = () => ({ index: storedIndex({ aiLivePreferAi: true }) });

let ext: Extension;
let recognizers = 0;

beforeEach(() => {
  installMedia();
  recognizers = 0;
  const start = FakeRecognition.prototype.start;
  vi.spyOn(FakeRecognition.prototype, 'start').mockImplementation(function (
    this: FakeRecognition,
  ) {
    recognizers += 1;
    start.call(this);
  });
});

afterEach(async () => {
  await ext.setHidden(false);
  await ext.dispose();
  vi.restoreAllMocks();
});

const tokens = () =>
  ext.commands.filter((command) => String(command.type) === 'LIVE_TRANSCRIBE_TOKEN')
    .length;

/** Luyện, Ghi âm pressed: the permission tab is now in front. */
async function asking(options: { inPageFrame: boolean; stored?: object }) {
  microphone.permission = 'prompt';
  ext = await startExtension({
    inPageFrame: options.inPageFrame,
    stored: options.stored as Record<string, unknown>,
  });
  await ext.run(() => ext.panel().handleModeChange('practice'));
  await ext.wait(2500);
  await ext.run(() => ext.panel().handleRecord());
  await ext.wait(200);
}

function nothingRecorded() {
  expect(microphone.recorders).toBe(0);
  expect(recognizers).toBe(0);
  expect(tokens()).toBe(0);
  expect(ext.panel().recorder.stage).toBe('idle');
  expect(ext.panel().activeTake).toBeNull();
  expect(ext.panel().view.progress.riffState).toEqual({});
}

describe.each([
  ['the on-device engine', DEVICE],
  ['Gemini', GEMINI],
])('granting the microphone with %s', (_name, stored) => {
  it('records nothing while the in-page panel stays hidden', async () => {
    await asking({ inPageFrame: true, stored: stored() });
    await ext.setHidden(true);
    // Chrome brings another tab forward when the permission tab closes.
    ext.world.windows[1] = ELSEWHERE;
    microphone.permission = 'granted';
    await ext.wait(3000);

    nothingRecorded();
  });

  it('records once when the learner is back within the wait', async () => {
    await asking({ inPageFrame: true, stored: stored() });
    // The permission tab is the panel's own doing, not the learner leaving.
    await ext.activate(99);
    await ext.setHidden(true);
    vi.spyOn(chrome.tabs, 'remove').mockImplementation(async () => {
      window.setTimeout(() => void act(async () => setVisibility(false)), 400);
    });
    microphone.permission = 'granted';
    await ext.wait(3000);

    expect(microphone.recorders).toBe(1);
    expect(microphone.recording).toBe(1);
    // The engine the row is named after is the one that listened.
    expect([recognizers, tokens()]).toEqual(
      stored().index ? [0, 1] : [1, 0],
    );
  });
});

describe('granting the microphone in the side panel', () => {
  it('records nothing with another tab in front', async () => {
    await asking({ inPageFrame: false });
    ext.world.windows[1] = ELSEWHERE;
    microphone.permission = 'granted';
    await ext.wait(3000);

    expect(microphone.recorders).toBe(0);
    expect(recognizers).toBe(0);
    expect(ext.panel().activeTake).toBeNull();
  });

  it('asks again on the next press, and records', async () => {
    await asking({ inPageFrame: false });
    ext.world.windows[1] = ELSEWHERE;
    microphone.permission = 'granted';
    await ext.wait(3000);

    await ext.showTab({ id: 1, url: 'https://www.youtube.com/watch?v=vidvidvid01' });
    await ext.run(() => ext.panel().handleRecord());
    await ext.wait(1000);

    expect(microphone.recording).toBe(1);
  });
});

describe('leaving before the permission answer', () => {
  it.each([
    ['another tab comes forward', () => ext.showTab(ELSEWHERE)],
    ['the panel is hidden', () => ext.setHidden(true)],
  ])('does not record when %s', async (_name, leave) => {
    ext = await startExtension();
    await ext.run(() => ext.panel().handleModeChange('practice'));
    await ext.wait(2500);
    const query = navigator.permissions.query.bind(navigator.permissions);
    vi.spyOn(navigator.permissions, 'query').mockImplementation(async (name) => {
      await new Promise((resolve) => window.setTimeout(resolve, 2000));
      return query(name);
    });
    await ext.run(() => ext.panel().handleRecord());

    await leave();
    await ext.wait(5000);

    expect(microphone.recorders).toBe(0);
    expect(recognizers).toBe(0);
  });
});

describe('leaving while a take is getting ready', () => {
  const inLuyen = async () => {
    ext = await startExtension();
    await ext.run(() => ext.panel().handleModeChange('practice'));
    await ext.wait(2500);
  };
  const press = async () => {
    await ext.run(() => ext.panel().handleRecord());
    await ext.wait(100);
  };
  /** Chrome has not handed the microphone over yet; the returned call does. */
  const slowMicrophone = () => {
    let handOver = () => {};
    const gate = new Promise<void>((resolve) => {
      handOver = resolve;
    });
    const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockImplementationOnce(
      async (constraints) => {
        await gate;
        return open(constraints);
      },
    );
    return handOver;
  };
  const stages = {
    'the microphone is still opening': slowMicrophone,
    'the video has not paused yet': () => {
      vi.spyOn(ext.video, 'pause').mockImplementation(() => {});
      void ext.video.play();
      return () => {};
    },
    'the recorder has not started yet': () => {
      vi.spyOn(MediaRecorder.prototype, 'start').mockImplementation(() => {});
      return () => {};
    },
  };
  const ways = {
    'another tab comes forward': () => ext.showTab(ELSEWHERE),
    'Dừng is pressed': () => ext.run(() => ext.panel().recorder.stop()),
    'the mode changes': () =>
      ext.run(() => ext.panel().handleModeChange('watch')),
  };

  describe.each(Object.entries(stages))('while %s', (_stage, hold) => {
    it.each(Object.entries(ways))(
      'lets the microphone go when %s',
      async (_way, leave) => {
        await inLuyen();
        const carryOn = hold();
        await press();

        await leave();
        await ext.run(carryOn);
        await ext.wait(3000);

        expect(microphone.live).toBe(0);
        expect(microphone.recording).toBe(0);
      },
    );
  });

  it('lets it go when the panel closes before the microphone opens', async () => {
    await inLuyen();
    const handOver = slowMicrophone();
    await press();

    await ext.dispose();
    await act(async () => handOver());

    expect(microphone.opened).toBe(1);
    expect(microphone.live).toBe(0);
    // Something for `afterEach` to close.
    ext = await startExtension();
  });

  it('records on the next press after letting it go', async () => {
    await inLuyen();
    const handOver = slowMicrophone();
    await press();
    await ext.showTab(ELSEWHERE);
    await ext.run(handOver);
    await ext.wait(3000);

    await ext.showTab({ id: 1, url: 'https://www.youtube.com/watch?v=vidvidvid01' });
    await press();
    await ext.wait(1000);

    expect(microphone.recording).toBe(1);
    expect(microphone.live).toBe(1);
  });
});

describe('a take that fails before it records', () => {
  /** Every recorder `start` leads to `after`, instead of or as well as normal. */
  const onStart = (after: (recorder: MediaRecorder) => void) => {
    const start = MediaRecorder.prototype.start;
    return vi
      .spyOn(MediaRecorder.prototype, 'start')
      .mockImplementation(function (this: MediaRecorder) {
        start.call(this);
        after(this);
      });
  };
  const broken = (recorder: MediaRecorder) =>
    void act(async () => {
      recorder.dispatchEvent(new Event('error'));
    });
  const press = async () => {
    await ext.run(() => ext.panel().handleRecord());
    await ext.wait(5000);
  };
  const inLuyen = async () => {
    ext = await startExtension();
    await ext.run(() => ext.panel().handleModeChange('practice'));
    await ext.wait(2500);
  };
  const failures = {
    'the video never pauses': () => {
      vi.spyOn(ext.video, 'pause').mockImplementation(() => {});
      void ext.video.play();
    },
    'the recorder cannot be made': () => {
      vi.stubGlobal(
        'MediaRecorder',
        class {
          static isTypeSupported = () => true;
          constructor() {
            throw new Error('NotSupportedError');
          }
        },
      );
    },
    'the recorder refuses to start': () => {
      vi.spyOn(MediaRecorder.prototype, 'start').mockImplementation(() => {
        throw new Error('InvalidStateError');
      });
    },
    'the recorder never starts': () => {
      vi.spyOn(MediaRecorder.prototype, 'start').mockImplementation(() => {});
    },
    'the recorder errors': () => {
      onStart((recorder) => window.setTimeout(() => broken(recorder), 1));
    },
  };

  it.each(Object.entries(failures))(
    'lets the microphone go when %s',
    async (_way, breakIt) => {
      await inLuyen();
      breakIt();

      await press();

      expect(microphone.opened).toBe(1);
      expect(ext.panel().recorder.error).not.toBeNull();
      expect(microphone.live).toBe(0);
    },
  );

  it('keeps it for the take already held when the recorder errors', async () => {
    await inLuyen();
    await press();
    await ext.run(() => ext.panel().recorder.stop());
    await ext.wait(500);
    expect(ext.panel().activeTake).not.toBeNull();
    onStart((recorder) => window.setTimeout(() => broken(recorder), 100));

    await press();

    expect(ext.panel().recorder.error).toBe('start-failed');
    expect(microphone.live).toBe(1);
  });

  it('leaves a newer run its microphone when an old recorder errors', async () => {
    await inLuyen();
    let first: MediaRecorder | null = null;
    onStart((recorder) => {
      first ??= recorder;
    });
    await ext.run(() => ext.panel().handleRecord());
    await ext.wait(1000);
    // A riff change drops the run; the next one is recording.
    await ext.run(() => ext.panel().recorder.reset());
    await press();
    expect(microphone.recording).toBe(1);
    expect(microphone.live).toBe(1);

    broken(first!);
    await ext.wait(100);

    expect(microphone.live).toBe(1);
  });
});
