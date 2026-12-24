// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://www.youtube.com/watch?v=vidvidvid01" }
/** A new listening speed reaches the pass that is playing, in both modes. */
import { afterEach, describe, expect, it } from 'vitest';

import { startExtension, type Extension } from './support/panel-harness';

let ext: Extension;

afterEach(async () => {
  await ext.dispose();
});

async function toMode(mode: 'practice' | 'dictation') {
  await ext.run(() => ext.panel().handleModeChange(mode));
  await ext.wait(1500);
}

describe('the listening speed', () => {
  it.each([0.5, 1.5] as const)(
    'is offered at %s to a Nghe chép sentence as it plays',
    async (rate) => {
      ext = await startExtension();
      await toMode('dictation');
      await ext.run(() => ext.panel().dictation.play());
      await ext.wait(200);
      expect(ext.clock.paused).toBe(false);

      await ext.run(() => ext.panel().dictation.setRate(rate));
      await ext.wait(100);

      expect(ext.panel().dictation.rate).toBe(rate);
      expect(ext.clock.rate).toBe(rate);
    },
  );

  it('changes a Luyện sample as it plays, between steps to the nearest', async () => {
    ext = await startExtension();
    await toMode('practice');
    await ext.run(() => ext.panel().handlePlay());
    await ext.wait(200);
    expect(ext.clock.paused).toBe(false);

    await ext.run(() => ext.panel().session.setRate(1.4));
    await ext.wait(100);

    expect(ext.store.getState().rate).toBe(1.5);
    expect(ext.clock.rate).toBe(1.5);
  });
});
