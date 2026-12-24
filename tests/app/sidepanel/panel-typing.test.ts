// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://www.youtube.com/watch?v=vidvidvid01" }
/** A keystroke in Nghe chép concerns the card, not the queue above it. */
import { afterEach, describe, expect, it } from 'vitest';

import { startExtension, type Extension } from './support/panel-harness';

let ext: Extension;

afterEach(async () => {
  await ext.dispose();
});

/** What `panel-content.tsx` hands the memoised list in Nghe chép. */
function listProps() {
  const { dictation, view, handleSegmentSelect } = ext.panel();
  return [
    handleSegmentSelect,
    view.segments,
    view.progress,
    dictation.session?.currentSegmentId,
    dictation.checkedIds,
    dictation.revealedIds,
    dictation.skippedIds,
  ];
}

describe('typing in Nghe chép', () => {
  it('leaves everything the list draws from as it was', async () => {
    ext = await startExtension();
    await ext.run(() => ext.panel().handleModeChange('dictation'));
    await ext.wait(1500);
    const before = listProps();

    await ext.run(() => ext.panel().dictation.updateDraft('climate'));

    expect(ext.panel().dictation.draft).toBe('climate');
    listProps().forEach((value, index) => {
      expect(value, `prop ${index}`).toBe(before[index]);
    });
  });

  it('still opens the row picked after typing, keeping both drafts', async () => {
    ext = await startExtension();
    await ext.run(() => ext.panel().handleModeChange('dictation'));
    await ext.wait(1500);
    await ext.run(() => ext.panel().dictation.updateDraft('climate'));

    await ext.run(() => ext.panel().handleSegmentSelect('seg_5000'));
    await ext.wait(500);
    await ext.run(() => ext.panel().dictation.updateDraft('hello'));
    await ext.run(() => ext.panel().handleSegmentSelect('seg_1000'));
    await ext.wait(500);

    expect(ext.panel().dictation.draft).toBe('climate');
  });
});

describe('the last sentence of Nghe chép', () => {
  async function onTheLast() {
    ext = await startExtension();
    await ext.run(() => ext.panel().handleModeChange('dictation'));
    await ext.wait(1500);
    await ext.run(() => ext.panel().handleSegmentSelect('seg_9000'));
    await ext.wait(1500);
    expect(ext.panel().dictation.currentSegment?.id).toBe('seg_9000');
  }

  it('leads to the first unanswered one once it is answered', async () => {
    await onTheLast();
    await ext.run(() => ext.panel().dictation.updateDraft('third sentence'));
    await ext.run(() => ext.panel().dictation.check());

    expect(ext.panel().dictation.canNext).toBe(true);
    await ext.run(() => ext.panel().dictation.next());
    await ext.wait(300);

    expect(ext.panel().dictation.currentSegment?.id).toBe('seg_1000');
    expect(ext.clock.paused).toBe(false);
  });

  it('leads there on Bỏ qua too', async () => {
    await onTheLast();

    await ext.run(() => ext.panel().dictation.skip());

    expect(ext.panel().dictation.currentSegment?.id).toBe('seg_1000');
  });
});

describe('Dừng in Nghe chép', () => {
  it('silences the pass and does not start it again', async () => {
    ext = await startExtension();
    await ext.run(() => ext.panel().handleModeChange('dictation'));
    await ext.wait(300);
    expect(ext.clock.paused).toBe(false);

    await ext.run(() => ext.panel().dictation.stop());
    await ext.wait(3000);

    expect(ext.clock.paused).toBe(true);
    expect(ext.clock.now()).toBeLessThan(1.7);
  });
});
