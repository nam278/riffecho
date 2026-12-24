// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://www.youtube.com/watch?v=vidvidvid01" }
/** A sentence that ends where the video ends. */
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
