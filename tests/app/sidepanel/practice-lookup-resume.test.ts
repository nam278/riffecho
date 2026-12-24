// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://www.youtube.com/watch?v=vidvidvid01" }
/**
 * Closing a lookup (or Giải thích) card gives the video back only where the
 * lookup took it: a playing Xem video plays on from where it stopped. In
 * Luyện and Nghe chép the pass the lookup stopped is over, so nothing plays.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { anchor, startExtension, type Extension } from './support/panel-harness';

let ext: Extension;

afterEach(async () => {
  await ext.dispose();
});

async function lookUp(word: string) {
  await ext.run(() => ext.panel().lookup.submitRoot(word, anchor));
  await ext.wait(300);
}

async function closeLookup() {
  await ext.run(() => ext.panel().lookup.closeAll());
}

async function toMode(mode: 'watch' | 'practice' | 'dictation') {
  await ext.run(() => ext.panel().handleModeChange(mode));
  await ext.wait(300);
}

/** Drag across a sentence of the list, the way a learner selects it. */
async function selectSentence(text: string) {
  const row = document.createElement('p');
  row.setAttribute('data-lookup-scope', '');
  row.setAttribute('data-lookup-text', '');
  row.textContent = text;
  document.body.appendChild(row);
  vi.spyOn(Range.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 0, top: 0, right: 100, bottom: 10,
  } as DOMRect);
  await ext.run(() => {
    row.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 0, clientY: 0 }));
    const range = document.createRange();
    range.selectNodeContents(row);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    row.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: 90, clientY: 0, button: 0 }));
  });
  await ext.wait(100);
}

describe('closing a lookup card', () => {
  it('leaves a Luyện sample stopped instead of playing on without an end', async () => {
    ext = await startExtension();
    await toMode('practice');
    await ext.run(() => ext.panel().handlePlay());
    await ext.wait(500);
    await lookUp('climate');
    const stoppedAt = ext.clock.now();

    await closeLookup();
    await ext.wait(3000);

    expect(ext.clock.paused).toBe(true);
    expect(ext.clock.now()).toBeCloseTo(stoppedAt, 2);
  });

  it('leaves a Nghe chép replay stopped', async () => {
    ext = await startExtension();
    await toMode('dictation');
    await ext.wait(1500);
    await ext.run(() => ext.panel().dictation.updateDraft('climate talks resume today'));
    await ext.run(() => ext.panel().dictation.check());
    await ext.run(() => ext.panel().dictation.play());
    await ext.wait(300);
    await lookUp('today');
    expect(ext.clock.paused).toBe(true);

    await closeLookup();
    await ext.wait(2500);

    expect(ext.clock.paused).toBe(true);
  });

  it('never plays into a take started with the card open', async () => {
    ext = await startExtension();
    await toMode('practice');
    await ext.run(() => ext.panel().handlePlay());
    await ext.wait(300);
    await lookUp('climate');
    await ext.run(() => ext.panel().handleRecord());

    await closeLookup();
    await ext.wait(1500);

    expect(ext.clock.paused).toBe(true);
  });

  it('plays Xem on from where it stopped, even right after Phát', async () => {
    ext = await startExtension();
    await ext.run(() => ext.panel().session.seekToSegment('seg_1000'));
    // Sooner than the next poll, so the panel still thinks the video is paused.
    await ext.wait(200);
    expect(ext.clock.paused).toBe(false);
    await lookUp('climate');
    expect(ext.clock.paused).toBe(true);
    const stoppedAt = ext.clock.now();

    await closeLookup();
    await ext.wait(500);

    expect(ext.clock.paused).toBe(false);
    expect(ext.clock.now()).toBeCloseTo(stoppedAt + 0.5, 1);
  });

  it('leaves a Xem video the learner had paused', async () => {
    ext = await startExtension();
    await ext.wait(1200);
    await lookUp('climate');

    await closeLookup();
    await ext.wait(500);

    expect(ext.clock.paused).toBe(true);
  });

  it('keeps the video stopped when the card goes away with a mode switch', async () => {
    ext = await startExtension();
    await ext.run(() => ext.panel().session.seekToSegment('seg_1000'));
    await ext.wait(200);
    await lookUp('climate');

    await toMode('practice');
    await ext.wait(1500);

    expect(ext.clock.paused).toBe(true);
  });

  it('plays Xem on after Giải thích câu này hands over to a lookup', async () => {
    ext = await startExtension({ stored: { 'ai:key:gemini': 'key' } });
    await ext.run(() => ext.panel().session.seekToSegment('seg_1000'));
    await ext.wait(200);
    await selectSentence('Climate talks resume today');
    expect(ext.panel().sentenceExplain).not.toBeNull();
    expect(ext.clock.paused).toBe(true);

    await ext.run(() => ext.panel().lookupFromSentenceExplain());
    await ext.wait(200);
    expect(ext.clock.paused).toBe(true);

    await closeLookup();
    await ext.wait(300);
    expect(ext.clock.paused).toBe(false);
  });

  it('plays Xem on after the Giải thích offer is closed', async () => {
    ext = await startExtension({ stored: { 'ai:key:gemini': 'key' } });
    await ext.run(() => ext.panel().session.seekToSegment('seg_1000'));
    await ext.wait(200);
    await selectSentence('Climate talks resume today');

    await ext.run(() => ext.panel().closeSentenceExplain());
    await ext.wait(300);

    expect(ext.clock.paused).toBe(false);
  });
});
