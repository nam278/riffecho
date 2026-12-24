// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://www.youtube.com/watch?v=vidvidvid01" }
/**
 * The session follows the panel's own window, and is set aside — not dropped —
 * while no video is in front of it (owner 2026-12-24, "Giữ bản ghi").
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { FakeRecognition, installMedia, microphone } from './support/media-fakes';
import {
  VIDEO_ID,
  YOUTUBE_TAB,
  anchor,
  startExtension,
  type Extension,
} from './support/panel-harness';

const ELSEWHERE = { id: 7, url: 'https://docs.example.com/' };
const SENTENCE = 'hello brave new world';

let ext: Extension;

beforeEach(() => {
  installMedia();
});

afterEach(async () => {
  await ext.dispose();
});

/** Luyện on the second sentence, recording, with words already heard. */
async function recordingSecondSentence() {
  ext = await startExtension();
  await ext.run(() => ext.panel().handleModeChange('practice'));
  await ext.wait(2500);
  await ext.run(() => ext.panel().handleSegmentSelect('seg_5000'));
  await ext.wait(1500);
  await ext.run(() => ext.panel().handleRecord());
  await ext.wait(700);
  await ext.run(() => FakeRecognition.current.say(SENTENCE));
  expect(microphone.recording).toBe(1);
}

async function checkedTake() {
  await recordingSecondSentence();
  await ext.run(() => ext.panel().recorder.stop());
  await ext.wait(300);
  await ext.run(() => ext.panel().handleCheck());
  expect(ext.panel().checkResult?.correct).toBe(4);
}

function sessionShown() {
  const panel = ext.panel();
  return {
    status: panel.view.status,
    segment: panel.view.activeSegmentId,
    take: panel.activeTake?.id ?? null,
    heard: panel.liveTranscript.text,
    correct: panel.checkResult?.correct ?? null,
  };
}

const KEPT = {
  status: 'ready',
  segment: 'seg_5000',
  take: 1,
  heard: SENTENCE,
  correct: 4,
};

describe('leaving a finished take', () => {
  it('shows it again after a visit to another tab', async () => {
    await checkedTake();

    await ext.showTab(ELSEWHERE);
    expect(ext.panel().view.status).toBe('no-youtube-tab');
    await ext.showTab(YOUTUBE_TAB);

    expect(sessionShown()).toEqual(KEPT);
  });

  it('shows it again after the tab went to the YouTube home page', async () => {
    await checkedTake();

    await ext.navigate('/');
    expect(ext.panel().view.status).toBe('no-video');
    await ext.navigate(`/watch?v=${VIDEO_ID}`);

    expect(sessionShown()).toEqual(KEPT);
  });

  it('does not reload the transcript it already has', async () => {
    await checkedTake();
    const fetches = ext.world.transcriptFetches;

    await ext.showTab(ELSEWHERE);
    await ext.showTab(YOUTUBE_TAB);

    expect(ext.world.transcriptFetches).toBe(fetches);
  });

  it('drops it when a different video becomes active', async () => {
    await checkedTake();

    await ext.showTab(ELSEWHERE);
    history.pushState(null, '', '/watch?v=otherother2');
    await ext.showTab(YOUTUBE_TAB);
    await ext.wait(1500);

    expect(ext.panel().view.videoId).toBe('otherother2');
    expect(sessionShown()).toMatchObject({ take: null, heard: '', correct: null });

    history.pushState(null, '', `/watch?v=${VIDEO_ID}`);
    await ext.wait(3000);
    expect(ext.panel().view.videoId).toBe(VIDEO_ID);
    expect(sessionShown()).toMatchObject({ take: null, heard: '', correct: null });
  });

  it('is left alone when another window takes the focus', async () => {
    await checkedTake();

    ext.world.windows[2] = ELSEWHERE;
    ext.world.focusedWindow = 2;
    await ext.wait(5000);

    expect(sessionShown()).toEqual(KEPT);
  });
});

describe('leaving in Nghe chép', () => {
  const plays = () =>
    ext.commands.filter((command) => command.type === 'PLAY_RIFF').length;

  it('plays nothing while away and keeps the draft', async () => {
    ext = await startExtension();
    await ext.run(() => ext.panel().handleModeChange('dictation'));
    await ext.wait(8000);
    await ext.run(() => ext.panel().dictation.updateDraft('hello brave'));
    const before = plays();

    // The miniplayer keeps a `<video>` on the home page.
    await ext.navigate('/');
    await ext.run(() => document.dispatchEvent(new Event('visibilitychange')));
    await ext.wait(3000);
    expect(plays()).toBe(before);

    await ext.navigate(`/watch?v=${VIDEO_ID}`);
    expect(ext.panel().dictation.draft).toBe('hello brave');
  });

  it('does not start a pass when the mode is chosen while away', async () => {
    ext = await startExtension();
    await ext.wait(2500);
    await ext.showTab(ELSEWHERE);

    await ext.run(() => ext.panel().handleModeChange('dictation'));
    await ext.wait(3000);

    expect(plays()).toBe(0);
  });
});

describe('leaving while the sentences load', () => {
  it('drops the reply and loads them again on return', async () => {
    ext = await startExtension();
    ext.world.transcriptDelayMs = 3000;
    ext.world.transcriptFails = true;
    await ext.navigate('/watch?v=otherother2');
    expect(ext.panel().view.status).toBe('loading');
    await ext.showTab(ELSEWHERE);
    await ext.wait(4000);

    ext.world.transcriptFails = false;
    ext.world.transcriptDelayMs = 0;
    await ext.showTab(YOUTUBE_TAB);
    await ext.wait(1500);

    expect(ext.panel().view.status).toBe('ready');
  });
});

describe('leaving Xem with a lookup open', () => {
  it('closes the card and leaves the video alone', async () => {
    ext = await startExtension();
    await ext.run(() => ext.panel().handleModeChange('watch'));
    await ext.wait(2500);
    await ext.run(() => ext.video.play());
    await ext.run(() =>
      ext.panel().lookup.submitRoot('brave', anchor, false),
    );
    await ext.wait(500);

    await ext.showTab(ELSEWHERE);
    await ext.wait(500);

    expect(ext.panel().lookup.cards).toHaveLength(0);
    expect(ext.commands.map((command) => command.type)).not.toContain('RESUME');
  });
});

describe('looking a word up while away', () => {
  it('leaves the video in the other tab playing', async () => {
    ext = await startExtension();
    await ext.run(() => ext.panel().handleModeChange('watch'));
    await ext.wait(2500);
    await ext.run(() => ext.video.play());
    await ext.showTab(ELSEWHERE);
    const sent = ext.commands.length;
    const before = ext.clock.now();

    await ext.run(() => ext.panel().lookup.submitRoot('brave', anchor, false));
    await ext.wait(2000);
    await ext.run(() => ext.panel().lookup.closeAll());
    await ext.wait(500);

    expect(ext.commands.slice(sent).map((command) => command.type)).toEqual([]);
    expect(ext.video.paused).toBe(false);
    expect(ext.clock.now()).toBeGreaterThan(before + 2);
  });
});

describe('leaving while the take records', () => {
  it('stops the microphone and keeps what was recorded', async () => {
    await recordingSecondSentence();

    await ext.showTab(ELSEWHERE);

    expect(microphone.recording).toBe(0);
    expect(FakeRecognition.current.running).toBe(false);

    await ext.showTab(YOUTUBE_TAB);
    expect(sessionShown()).toMatchObject({
      segment: 'seg_5000',
      take: 1,
      heard: SENTENCE,
    });
    expect(ext.panel().checkGate.canCheck).toBe(true);
    // One saved take is one attempt, saved with the video it was made on.
    expect(ext.panel().view.progress.riffState.seg_5000?.attempts).toBe(1);
  });

  it('stops the moment another tab of its window is activated', async () => {
    await recordingSecondSentence();

    // The next poll still reports the video.
    await ext.activate(ELSEWHERE.id);

    expect(microphone.recording).toBe(0);
  });

  it('records on when a tab of another window is activated', async () => {
    await recordingSecondSentence();

    await ext.activate(ELSEWHERE.id, 2);
    await ext.activate(YOUTUBE_TAB.id);

    expect(microphone.recording).toBe(1);
  });

  it('stops it too when the in-page panel is hidden', async () => {
    await recordingSecondSentence();

    await ext.setHidden(true);
    await ext.wait(500);

    expect(microphone.recording).toBe(0);
    expect(ext.panel().activeTake).not.toBeNull();
    expect(ext.panel().liveTranscript.text).toBe(SENTENCE);
  });
});

describe('the in-page panel, through the background', () => {
  it('keeps its own tab while another one is in front', async () => {
    ext = await startExtension({ inPageFrame: true, background: true });
    await ext.run(() => ext.panel().handleModeChange('practice'));
    await ext.wait(1200);
    await ext.run(() => ext.panel().handlePlay());
    await ext.wait(300);
    expect(ext.clock.paused).toBe(false);

    await ext.showTab(ELSEWHERE);
    await ext.wait(1500);

    // The pass stops with the hidden tab; the session is still that video's.
    expect(ext.clock.paused).toBe(true);
    expect(ext.panel().view.status).toBe('ready');
    expect(ext.panel().view.videoId).toBe(VIDEO_ID);
  });
});

describe('Thử lại after the microphone failed', () => {
  it('records once the microphone is back', async () => {
    await checkedTake();
    microphone.error = 'NotFoundError';
    await ext.run(() => ext.panel().handleRetry());
    await ext.wait(1500);
    expect(microphone.recording).toBe(0);

    microphone.error = null;
    await ext.run(() => ext.panel().handleRetry());
    await ext.wait(1500);

    expect(microphone.recording).toBe(1);
  });
});
