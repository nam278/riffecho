// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://www.youtube.com/watch?v=vidvidvid01" }
/**
 * An ad suspends the running pass, which the content script replays when the
 * ad is over. Once the learner has moved on, that pass must not come back.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { startExtension, type Extension } from './support/panel-harness';

let ext: Extension;

afterEach(async () => {
  await ext.dispose();
});

/** A Luyện sample of the first sentence (1.0–1.7 s), cut off by an ad. */
async function adDuringSample() {
  ext = await startExtension();
  await ext.run(() => ext.panel().handleModeChange('practice'));
  await ext.wait(300);
  await ext.run(() => ext.panel().handlePlay());
  await ext.wait(400);
  ext.player.classList.add('ad-showing');
  await ext.wait(100);
}

/** YouTube goes back to the video, here far from the sentence. */
async function endAd() {
  await ext.run(() => {
    ext.video.currentTime = 20;
    ext.player.classList.remove('ad-showing');
  });
  await ext.wait(1800);
}

describe('a pass an ad suspended', () => {
  it('is replayed when YouTube paused a moment before it marked the ad', async () => {
    ext = await startExtension();
    await ext.run(() => ext.panel().handleModeChange('practice'));
    await ext.wait(300);
    await ext.run(() => ext.panel().handlePlay());
    await ext.wait(400);
    await ext.run(() => ext.video.pause());
    await ext.wait(100);
    ext.player.classList.add('ad-showing');
    await ext.wait(500);

    await endAd();

    expect(ext.clock.now()).toBeLessThan(1.8);
    expect(ext.clock.paused).toBe(true);
  });

  it('is replayed when the learner stayed', async () => {
    await adDuringSample();

    await endAd();

    expect(ext.clock.now()).toBeLessThan(1.8);
    expect(ext.clock.paused).toBe(true);
  });

  it('leaves Xem playing on after the learner switched to it', async () => {
    await adDuringSample();
    await ext.run(() => ext.panel().handleModeChange('watch'));
    await ext.wait(800);

    await endAd();

    expect(ext.clock.paused).toBe(false);
    expect(ext.clock.now()).toBeGreaterThan(21);
  });

  it('stays silent after Câu sau, pressed before the next poll', async () => {
    await adDuringSample();
    await ext.run(() => ext.panel().handleNext());
    expect(ext.panel().view.activeSegmentId).toBe('seg_5000');

    await endAd();

    expect(ext.clock.paused).toBe(true);
    expect(ext.clock.now()).toBeGreaterThanOrEqual(20);
  });

  it('stays gone when another row is picked during the ad', async () => {
    await adDuringSample();
    await ext.wait(1100);
    await ext.run(() => ext.panel().handleSegmentSelect('seg_9000'));

    await endAd();

    expect(ext.clock.paused).toBe(true);
    expect(ext.clock.now()).toBeGreaterThanOrEqual(20);
  });

  it('stays gone after switching to Xem and picking a row there', async () => {
    await adDuringSample();
    await ext.run(() => ext.panel().handleModeChange('watch'));
    await ext.run(() => ext.panel().handleSegmentSelect('seg_5000'));

    await endAd();

    expect(ext.clock.now()).toBeGreaterThan(20);
  });
});

describe('switching to Xem during an ad', () => {
  /** A Nghe chép pass of the first sentence, cut off by an ad. */
  async function adDuringDictation() {
    ext = await startExtension();
    await ext.run(() => ext.panel().handleModeChange('dictation'));
    await ext.wait(300);
    ext.player.classList.add('ad-showing');
    await ext.wait(100);
  }

  it.each([
    ['from Nghe chép, before the poll sees the ad', adDuringDictation, 0],
    ['from Nghe chép, after the poll saw it', adDuringDictation, 1500],
    ['from Luyện, before the poll sees the ad', adDuringSample, 0],
    ['from Luyện, after the poll saw it', adDuringSample, 1500],
  ])('plays on after the ad, %s', async (_name, arrange, waitMs) => {
    await arrange();
    await ext.wait(waitMs);
    await ext.run(() => ext.panel().handleModeChange('watch'));
    await ext.wait(800);

    await endAd();

    expect(ext.clock.paused).toBe(false);
    expect(ext.clock.now()).toBeGreaterThan(21);
  });
});

describe('leaving Luyện with no pass running', () => {
  it('does not pause a video the learner is playing', async () => {
    ext = await startExtension();
    await ext.run(() => ext.panel().handleModeChange('practice'));
    await ext.wait(300);
    await ext.run(() => ext.video.play());
    await ext.wait(1200);

    await ext.run(() => ext.panel().handleModeChange('watch'));
    await ext.wait(500);

    expect(ext.clock.paused).toBe(false);
  });
});

describe('the clock during an ad', () => {
  it('stays the video’s, not the ad’s', async () => {
    ext = await startExtension();
    await ext.run(() => {
      ext.video.currentTime = 9.2;
    });
    await ext.wait(5000);
    expect(ext.store.getState().currentTimeMs).toBe(9200);

    await ext.run(() => {
      ext.player.classList.add('ad-showing');
      ext.video.currentTime = 1.2;
      ext.clock.duration = 15;
    });
    await ext.wait(5000);

    expect(ext.store.getState().currentTimeMs).toBe(9200);
    expect(ext.store.getState().durationMs).toBe(100_000);

    await ext.run(() => ext.panel().handleModeChange('dictation'));
    await ext.wait(500);

    expect(ext.panel().dictation.currentSegment?.id).toBe('seg_9000');
  });
});
