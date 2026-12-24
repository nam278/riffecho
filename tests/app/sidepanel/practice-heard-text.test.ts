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
