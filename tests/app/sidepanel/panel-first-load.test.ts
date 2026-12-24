// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://www.youtube.com/watch?v=vidvidvid01" }
/** A visit to another tab while a video is loading for the first time. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { installMedia } from './support/media-fakes';
import {
  YOUTUBE_TAB,
  startExtension,
  type Extension,
} from './support/panel-harness';

const ELSEWHERE = { id: 7, url: 'https://example.com/' };
const NEXT = 'nextvideo02';

let ext: Extension;

beforeEach(() => {
  installMedia();
});

afterEach(async () => {
  await ext.dispose();
});

describe('a tab flip during the first transcript load', () => {
  it('still saves what the learner does with the video', async () => {
    ext = await startExtension();
    await ext.run(() => ext.panel().handleModeChange('practice'));
    ext.world.transcriptDelayMs = 6000;
    await ext.navigate(`/watch?v=${NEXT}`);
    expect(ext.panel().view.status).toBe('loading');

    await ext.showTab(ELSEWHERE);
    await ext.showTab(YOUTUBE_TAB);
    await ext.wait(8000);
    expect(ext.panel().view.status).toBe('ready');

    await ext.run(() => ext.panel().handleRecord());
    await ext.wait(1000);
    await ext.run(() => ext.panel().recorder.stop());
    await ext.wait(1500);

    expect(ext.stored[`progress:${NEXT}`]).toMatchObject({
      riffState: { seg_1000: { attempts: 1 } },
    });
  });
});

describe('the quiet refresh of a cached video', () => {
  it('leaves the A mark and the chosen sentence alone', async () => {
    ext = await startExtension();
    await ext.run(() => ext.panel().handleModeChange('practice'));
    await ext.wait(1500);
    await ext.navigate(`/watch?v=${NEXT}`);
    await ext.wait(1500);
    ext.world.transcriptDelayMs = 6000;
    await ext.navigate(`/watch?v=vidvidvid01`);
    const fetches = ext.world.transcriptFetches;
    expect(ext.panel().view.status).toBe('ready');

    await ext.run(() => ext.panel().handleSegmentSelect('seg_5000'));
    await ext.wait(1500);
    await ext.run(() => ext.panel().session.setPointA());
    const mark = ext.panel().view.manualDraft.aMs;
    expect(mark).not.toBeNull();
    await ext.wait(8000);

    expect(ext.world.transcriptFetches).toBe(fetches);
    expect(ext.panel().view.manualDraft.aMs).toBe(mark);
    expect(ext.panel().view.activeSegmentId).toBe('seg_5000');
  });
});
