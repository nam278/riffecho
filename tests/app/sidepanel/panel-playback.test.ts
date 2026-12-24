// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://www.youtube.com/watch?v=vidvidvid01" }
/** How a pass over one sentence ends. */
import { afterEach, describe, expect, it } from 'vitest';

import { startExtension, type Extension } from './support/panel-harness';

let ext: Extension;

afterEach(async () => {
  await ext.dispose();
});

describe('a pass over the last sentence', () => {
  it.each([9.7, 9.75, 9.85])(
    'stops before the media ends at %s s and goes back',
    async (duration) => {
      ext = await startExtension();
      let ended = 0;
      ext.video.addEventListener('ended', () => {
        ended += 1;
      });
      ext.clock.duration = duration;
      await ext.run(() => ext.panel().handleModeChange('practice'));
      await ext.wait(1500);
      await ext.run(() => ext.panel().handleSegmentSelect('seg_9000'));
      await ext.wait(3000);

      // Playing into the end would let autoplay load the next video.
      expect(ended).toBe(0);
      expect(ext.clock.paused).toBe(true);
      expect(ext.clock.now()).toBeCloseTo(9, 1);
    },
  );
});

describe('pausing on YouTube in the middle of a sample', () => {
  it('ends the pass, so the card is no longer on “playing”', async () => {
    ext = await startExtension();
    await ext.run(() => ext.panel().handleModeChange('practice'));
    await ext.wait(1500);
    await ext.run(() => ext.panel().handlePlay());
    await ext.wait(300);
    expect(ext.store.getState().loopPhase).toBe('playing');

    await ext.run(() => ext.video.pause());
    // An ad may be about to be marked: the pass waits a moment for it.
    await ext.wait(100);
    expect(ext.store.getState().loopPhase).toBe('playing');
    await ext.wait(300);

    expect(ext.store.getState().loopPhase).toBe('idle');

    // Play on YouTube now plays on, past the sentence.
    await ext.run(() => ext.video.play());
    await ext.wait(1500);
    expect(ext.clock.paused).toBe(false);
    expect(ext.clock.now()).toBeGreaterThan(2);
  });
});
