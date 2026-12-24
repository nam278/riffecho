// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://www.youtube.com/watch?v=vidvidvid01" }
/**
 * Máy nghe on a Luyện take: it always settles after Dừng, and what it heard
 * stays usable for Kiểm tra.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { FakeRecognition, installMedia } from './support/media-fakes';
import { startExtension, type Extension } from './support/panel-harness';

let ext: Extension;

async function openPractice(options?: Parameters<typeof startExtension>[0]) {
  ext = await startExtension(options);
  await ext.run(() => ext.panel().handleModeChange('practice'));
  await ext.wait(2500);
}

async function startTake(heard?: string, isFinal = true) {
  await ext.run(() => ext.panel().handleRecord());
  await ext.wait(700);
  if (heard) await ext.run(() => FakeRecognition.current.say(heard, isFinal));
}

async function stopTake() {
  await ext.run(() => ext.panel().recorder.stop());
  await ext.wait(300);
}

beforeEach(() => {
  installMedia();
});

afterEach(async () => {
  await ext.dispose();
});

describe('Dừng while Máy nghe is between two engine sessions', () => {
  it('settles when pressed inside the restart gap after a silence', async () => {
    await openPractice();
    await startTake('climate talks resume');
    await ext.run(() => FakeRecognition.current.selfEnd());
    await ext.wait(50);

    await stopTake();

    expect(ext.panel().liveTranscript.status).toBe('done');
    expect(ext.panel().checkGate.canCheck).toBe(true);
  });

  it('settles on its own when the engine never reports the end', async () => {
    await openPractice();
    await startTake('climate talks resume');
    FakeRecognition.swallowsStop = true;

    await stopTake();
    await ext.wait(2000);

    expect(ext.panel().liveTranscript.status).toBe('done');
    expect(ext.panel().checkGate.canCheck).toBe(true);
  });
});

const SENTENCE = 'climate talks resume today';

describe('what Máy nghe heard', () => {
  it('keeps a partial result when the engine restarts itself', async () => {
    await openPractice();
    await startTake('climate talks', false);
    await ext.run(() => FakeRecognition.current.selfEnd());
    await ext.wait(1000);
    expect(FakeRecognition.current.running).toBe(true);
    await ext.run(() => FakeRecognition.current.say('resume today'));

    await stopTake();

    expect(ext.panel().liveTranscript.text).toBe(SENTENCE);
  });

  it('can be checked when the engine fails after a full sentence', async () => {
    await openPractice();
    await startTake(SENTENCE);
    await ext.run(() => FakeRecognition.current.fail('network'));

    await stopTake();

    expect(ext.panel().liveTranscript.text).toBe(SENTENCE);
    expect(ext.panel().checkGate.canCheck).toBe(true);
    await ext.run(() => ext.panel().handleCheck());
    expect(ext.panel().checkResult?.correct).toBe(4);
  });

  it('reports an error raised while stopping instead of an empty take', async () => {
    await openPractice();
    await startTake();
    FakeRecognition.beforeEnd = (engine) => engine.fail('network');

    await stopTake();

    expect(ext.panel().liveTranscript.status).toBe('error');
    expect(ext.panel().liveTranscript.error).toContain('lỗi mạng');
    expect(ext.panel().checkGate.reason).toBe('error');
  });

  it('hints at an error raised while stopping, with the words still checkable', async () => {
    await openPractice();
    await startTake(SENTENCE);
    FakeRecognition.beforeEnd = (engine) => engine.fail('network');

    await stopTake();

    expect(ext.panel().liveTranscript.status).toBe('done');
    expect(ext.panel().checkGate.canCheck).toBe(true);
    expect(ext.panel().checkGate.hint).toContain('lỗi mạng');
  });

  it('keeps a partial the engine never made final', async () => {
    await openPractice();
    await startTake('climate talks', false);

    await stopTake();

    expect(ext.panel().liveTranscript.text).toBe('climate talks');
    expect(ext.panel().checkGate.canCheck).toBe(true);
  });

  it('survives the panel being hidden and shown again', async () => {
    await openPractice({ inPageFrame: true });
    await startTake(SENTENCE);
    await stopTake();

    await ext.setHidden(true);
    await ext.wait(100);
    await ext.setHidden(false);
    await ext.wait(300);

    expect(ext.panel().activeTake).not.toBeNull();
    expect(ext.panel().liveTranscript.text).toBe(SENTENCE);
    expect(ext.panel().checkGate.canCheck).toBe(true);
  });

  it('stops listening, and keeps what it heard, when hidden during a take', async () => {
    await openPractice({ inPageFrame: true });
    await startTake(SENTENCE);

    await ext.setHidden(true);
    await ext.wait(300);

    expect(FakeRecognition.current.running).toBe(false);
    expect(ext.panel().liveTranscript.text).toBe(SENTENCE);
  });
});
